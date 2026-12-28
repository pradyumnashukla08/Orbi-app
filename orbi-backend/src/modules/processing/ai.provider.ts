import { readFile } from 'node:fs/promises';
import { env } from '../../config/env.js';

export interface AiExtractInput {
  title: string;
  collection: string;
  mimeType: string;
  filePath?: string;
  dataUrl?: string;
  size: number;
}

export interface AiExtraction {
  text: string;
  caption?: string;
  ocrText?: string;
  transcript?: string;
  summary?: string;
  tags: string[];
}

export interface AssistantMemoryContext {
  title: string;
  collection: string;
  mimeType: string;
  text?: string;
  summary?: string;
  caption?: string;
  ocrText?: string;
  transcript?: string;
  tags: string[];
  createdAt: string;
}

export interface CollectionSummary {
  name: string;
  count: number;
}

export interface AssistantAnswer {
  answer: string;
  intent: 'search' | 'capture' | 'answer';
  searchQuery: string;
}

export interface AiProvider {
  readonly name: string;
  readonly canEmbed: boolean;
  extract(input: AiExtractInput): Promise<AiExtraction>;
  embed(text: string): Promise<number[] | null>;
  transcribeAudio(audioBuffer: Buffer, mimeType: string): Promise<string | null>;
  answerQuery(
    query: string,
    contextItems: AssistantMemoryContext[],
    collections?: CollectionSummary[],
  ): Promise<AssistantAnswer>;
}

const MAX_INLINE_EMBED_BYTES = 18 * 1024 * 1024;
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

const cleanTags = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const tag = entry.trim().toLowerCase().slice(0, 40);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= 8) break;
  }
  return tags;
};

const mimeCategory = (mimeType: string): string => mimeType.split('/')[0] || 'file';

const URL_LINE_RE = /^https?:\/\/\S+$/i;

const decodeDataUrlBuffer = (dataUrl?: string): Buffer | undefined => {
  if (!dataUrl) return undefined;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return undefined;
  try {
    const buf = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
    return buf.length > 0 ? buf : undefined;
  } catch {
    return undefined;
  }
};

const readPlainTextContent = async (input: AiExtractInput): Promise<string | undefined> => {
  if (!input.mimeType.toLowerCase().startsWith('text/')) {
    return undefined;
  }
  if (input.size > MAX_INLINE_EMBED_BYTES) return undefined;
  if (input.filePath) {
    try {
      const raw = await readFile(input.filePath, 'utf8');
      const trimmed = raw.trim();
      if (trimmed) return trimmed;
    } catch {
      // Fall through to persisted dataUrl fallback
    }
  }
  const buf = decodeDataUrlBuffer(input.dataUrl);
  if (!buf) return undefined;
  const trimmed = buf.toString('utf8').trim();
  return trimmed || undefined;
};

const buildLocalExtraction = (input: AiExtractInput, plainText?: string): AiExtraction => {
  const trimmedText = plainText?.trim() ?? '';
  const isUrl = URL_LINE_RE.test(trimmedText);
  const category = isUrl ? 'link' : mimeCategory(input.mimeType);
  const tags = cleanTags([
    'auto',
    category,
    ...(isUrl ? ['link'] : []),
    input.mimeType,
    ...input.collection.split(/\s+/),
    ...input.title.split(/\s+/).slice(0, 4),
  ]);
  const text = [input.title, input.collection, trimmedText, input.mimeType, tags.join(' ')]
    .filter(Boolean)
    .join(' ');

  const summary = isUrl
    ? trimmedText
    : trimmedText
      ? trimmedText.slice(0, 240)
      : `${input.title} saved in ${input.collection}.`;

  return {
    text,
    summary,
    tags,
  };
};

const pickSnippet = (item: AssistantMemoryContext): string => {
  const candidate =
    item.summary?.trim() ||
    item.transcript?.trim() ||
    item.ocrText?.trim() ||
    item.caption?.trim() ||
    item.text?.trim() ||
    '';
  if (!candidate) return '';
  return candidate.length > 140 ? `${candidate.slice(0, 137).trimEnd()}...` : candidate;
};

const LOCAL_QUERY_STOP = new Set([
  'what', 'which', 'where', 'when', 'who', 'why', 'how', 'did', 'do', 'does',
  'is', 'are', 'was', 'were', 'can', 'could', 'would', 'should', 'tell', 'me',
  'my', 'the', 'a', 'an', 'i', 'save', 'saved', 'find', 'show', 'give', 'get',
  'in', 'on', 'at', 'for', 'to', 'from', 'of', 'about', 'with', 'all', 'any',
  'some', 'recent', 'memories', 'memory', 'items', 'item', 'orbi', 'please',
]);

const buildLocalAnswer = (
  query: string,
  contextItems: AssistantMemoryContext[],
  collections?: CollectionSummary[],
): AssistantAnswer => {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  if (/^(hi|hello|hey|who are you|what can you do)\b/.test(lower)) {
    const totalCols = collections?.length ?? 0;
    return {
      answer: `I'm Orbi, your personal memory assistant across ${totalCols} collections. Ask me about anything you saved—notes, links, images, voice memos, or specific collections.`,
      intent: 'answer',
      searchQuery: trimmed,
    };
  }

  const asksCollections = /\b(collections?|folders?|categories)\b/i.test(trimmed);

  if (asksCollections && collections && collections.length > 0 && contextItems.length === 0) {
    const summaryList = collections
      .slice(0, 8)
      .map((c) => `${c.name} (${c.count})`)
      .join(', ');
    return {
      answer: `Your collections are: ${summaryList}.`,
      intent: 'answer',
      searchQuery: trimmed,
    };
  }

  if (/^how many\b/i.test(lower) && collections) {
    const matchedCol = collections.find((c) =>
      new RegExp(`(?:^|[^a-z0-9])${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, 'i').test(trimmed),
    );
    if (matchedCol) {
      return {
        answer: `You have ${matchedCol.count} saved item${matchedCol.count === 1 ? '' : 's'} in ${matchedCol.name}.`,
        intent: 'answer',
        searchQuery: trimmed,
      };
    }
    const totalSaved = collections.reduce((sum, c) => sum + c.count, 0);
    return {
      answer: `You have ${totalSaved} saved item${totalSaved === 1 ? '' : 's'} across ${collections.length} collections.`,
      intent: 'answer',
      searchQuery: trimmed,
    };
  }

  if (contextItems.length === 0) {
    return {
      answer: `I couldn't find any saved memories matching "${trimmed}". Try saving a note, link, image, or voice memo first.`,
      intent: 'search',
      searchQuery: trimmed,
    };
  }

  const queryTokens = lower
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !LOCAL_QUERY_STOP.has(token));

  const ranked = [...contextItems].sort((a, b) => {
    const aText = `${a.title} ${a.collection} ${a.summary ?? ''} ${a.text ?? ''} ${a.ocrText ?? ''} ${a.transcript ?? ''} ${a.tags.join(' ')}`.toLowerCase();
    const bText = `${b.title} ${b.collection} ${b.summary ?? ''} ${b.text ?? ''} ${b.ocrText ?? ''} ${b.transcript ?? ''} ${b.tags.join(' ')}`.toLowerCase();
    const aScore = queryTokens.reduce((acc, tok) => acc + (aText.includes(tok) ? 1 : 0), 0);
    const bScore = queryTokens.reduce((acc, tok) => acc + (bText.includes(tok) ? 1 : 0), 0);
    return bScore - aScore;
  });

  const best = ranked[0];
  const bestBody =
    best?.ocrText?.trim() ||
    best?.transcript?.trim() ||
    best?.text?.trim() ||
    best?.summary?.trim() ||
    '';

  if (
    ranked.length >= 1 &&
    best &&
    queryTokens.length > 0 &&
    bestBody &&
    bestBody.toLowerCase() !== best.title.toLowerCase() &&
    !/^(summarize|list|show|what did i save)\b/i.test(lower)
  ) {
    const sentences = bestBody
      .split(/(?<=[.!?])\s+|\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const matchedSentence =
      sentences.find((s) => queryTokens.some((tok) => s.toLowerCase().includes(tok))) ??
      sentences[0] ??
      bestBody;
    const excerpt =
      matchedSentence.length > 220
        ? `${matchedSentence.slice(0, 217).trimEnd()}...`
        : matchedSentence;
    return {
      answer: `From "${best.title}" (${best.collection}): ${excerpt}`,
      intent: 'answer',
      searchQuery: trimmed,
    };
  }

  const highlights = ranked.slice(0, 3).map((item) => {
    const snippet = pickSnippet(item);
    return snippet && snippet.toLowerCase() !== item.title.toLowerCase()
      ? `"${item.title}" [${item.collection}]: ${snippet}`
      : `"${item.title}" [${item.collection}]`;
  });

  const prefix =
    asksCollections && collections && collections.length > 0
      ? `Collections: ${collections.slice(0, 6).map((c) => `${c.name} (${c.count})`).join(', ')}. `
      : '';

  return {
    answer: `${prefix}Found ${contextItems.length} saved memor${contextItems.length === 1 ? 'y' : 'ies'}: ${highlights.join(' • ')}`,
    intent: 'answer',
    searchQuery: trimmed,
  };
};

const parseAssistantAnswer = (raw: string, fallback: AssistantAnswer): AssistantAnswer => {
  try {
    const parsed = JSON.parse(stripCodeFence(raw)) as Record<string, unknown>;
    const answer = typeof parsed.answer === 'string' && parsed.answer.trim() ? parsed.answer.trim() : fallback.answer;
    const rawIntent = parsed.intent;
    const intent =
      rawIntent === 'search' || rawIntent === 'capture' || rawIntent === 'answer'
        ? rawIntent
        : fallback.intent;
    const searchQuery =
      typeof parsed.searchQuery === 'string' && parsed.searchQuery.trim()
        ? parsed.searchQuery.trim().slice(0, 200)
        : fallback.searchQuery;
    return { answer, intent, searchQuery };
  } catch {
    const text = raw.trim();
    return text ? { ...fallback, answer: text.slice(0, 1200) } : fallback;
  }
};

const localProvider: AiProvider = {
  name: 'local',
  canEmbed: false,
  extract: async (input) => {
    const plainText = await readPlainTextContent(input);
    return buildLocalExtraction(input, plainText);
  },
  embed: async () => null,
  transcribeAudio: async () => null,
  answerQuery: async (query, contextItems, collections) =>
    buildLocalAnswer(query, contextItems, collections),
};

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
  }[];
};

type GeminiEmbeddingResponse = {
  embedding?: { values?: number[] };
};

const stripCodeFence = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed
    .replace(/^```[a-zA-Z]*\s*/, '')
    .replace(/```$/, '')
    .trim();
};

const parseExtraction = (
  raw: string,
  input: AiExtractInput,
  plainText?: string,
): AiExtraction => {
  const fallback = buildLocalExtraction(input, plainText);
  const trimmedText = plainText?.trim() ?? '';
  const isUrl = URL_LINE_RE.test(trimmedText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(raw));
  } catch {
    return { ...fallback, ocrText: raw.trim().slice(0, 5000) };
  }

  if (!parsed || typeof parsed !== 'object') return fallback;

  const record = parsed as Record<string, unknown>;
  const asText = (value: unknown): string | undefined =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined;

  const caption = asText(record.caption);
  const ocrText = asText(record.ocrText);
  const transcript = asText(record.transcript);
  const aiSummary = asText(record.summary);
  const tags = cleanTags([
    ...(Array.isArray(record.tags) ? record.tags : []),
    ...(isUrl ? ['link'] : []),
  ]);

  const summary = isUrl ? trimmedText : aiSummary ?? fallback.summary;
  const text = [
    input.title,
    input.collection,
    trimmedText,
    caption,
    ocrText,
    transcript,
    summary,
    tags.join(' '),
  ]
    .filter(Boolean)
    .join(' ');

  return {
    text,
    caption,
    ocrText,
    transcript,
    summary,
    tags: tags.length > 0 ? tags : fallback.tags,
  };
};

const FALLBACK_EXTRACT_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.0-flash'];
const FALLBACK_EMBED_MODELS = ['gemini-embedding-001', 'gemini-embedding-2', 'text-embedding-004'];

type GeminiModelInfo = {
  name?: string;
  supportedGenerationMethods?: string[];
};

let lastAiError: string | null = null;
let cachedDiscoveredModels:
  | { fetchedAt: number; generateModels: string[]; embedModels: string[] }
  | undefined;

const createGeminiProvider = (apiKey: string): AiProvider => {
  const request = async <T>(path: string, body: unknown): Promise<T> => {
    const response = await fetch(`${GEMINI_BASE_URL}/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const errMsg = `Gemini request failed (${response.status}): ${detail.slice(0, 300)}`;
      lastAiError = errMsg;
      throw new Error(errMsg);
    }

    lastAiError = null;
    return (await response.json()) as T;
  };

  const discoverModels = async (): Promise<{
    generateModels: string[];
    embedModels: string[];
  }> => {
    if (cachedDiscoveredModels && Date.now() - cachedDiscoveredModels.fetchedAt < 3600_000) {
      return cachedDiscoveredModels;
    }

    try {
      const response = await fetch(`${GEMINI_BASE_URL}/models`, {
        headers: { 'x-goog-api-key': apiKey },
      });
      if (!response.ok) {
        return { generateModels: [], embedModels: [] };
      }
      const payload = (await response.json()) as { models?: GeminiModelInfo[] };
      const models = Array.isArray(payload.models) ? payload.models : [];

      const generateModels = models
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && m.name)
        .map((m) => (m.name ?? '').replace(/^models\//, ''))
        .filter((n) => n && /gemini/i.test(n) && !/embedding|tts|image-gen/i.test(n))
        .sort((a, b) => {
          const aFlash = /flash/i.test(a) ? 0 : 1;
          const bFlash = /flash/i.test(b) ? 0 : 1;
          return aFlash - bFlash;
        });

      const embedModels = models
        .filter((m) => m.supportedGenerationMethods?.includes('embedContent') && m.name)
        .map((m) => (m.name ?? '').replace(/^models\//, ''))
        .filter(Boolean);

      cachedDiscoveredModels = {
        fetchedAt: Date.now(),
        generateModels,
        embedModels,
      };
      return cachedDiscoveredModels;
    } catch {
      return { generateModels: [], embedModels: [] };
    }
  };

  const requestWithModelFallback = async <T>(
    primaryModel: string,
    fallbacks: string[],
    endpoint: 'generateContent' | 'embedContent',
    buildBody: (model: string) => unknown,
  ): Promise<T> => {
    const initialCandidates = [primaryModel, ...fallbacks.filter((m) => m !== primaryModel)];
    let lastError: unknown;
    for (const model of initialCandidates) {
      try {
        return await request<T>(`models/${model}:${endpoint}`, buildBody(model));
      } catch (error: unknown) {
        lastError = error;
        const msg = error instanceof Error ? error.message : '';
        if (!/\((?:400|404)\)/.test(msg)) {
          throw error;
        }
      }
    }

    const discovered = await discoverModels();
    const extraCandidates = (
      endpoint === 'generateContent' ? discovered.generateModels : discovered.embedModels
    ).filter((m) => !initialCandidates.includes(m));

    for (const model of extraCandidates.slice(0, 3)) {
      try {
        return await request<T>(`models/${model}:${endpoint}`, buildBody(model));
      } catch (error: unknown) {
        lastError = error;
      }
    }

    throw lastError;
  };

  const inlinePart = async (input: AiExtractInput) => {
    if (input.size > MAX_INLINE_EMBED_BYTES) return null;
    if (input.filePath) {
      try {
        const buffer = await readFile(input.filePath);
        if (buffer.length > 0) {
          return { inline_data: { mime_type: input.mimeType, data: buffer.toString('base64') } };
        }
      } catch {
        // Fall through to persisted dataUrl fallback
      }
    }
    const buf = decodeDataUrlBuffer(input.dataUrl);
    if (!buf || buf.length > MAX_INLINE_EMBED_BYTES) return null;
    return { inline_data: { mime_type: input.mimeType, data: buf.toString('base64') } };
  };

  return {
    name: 'gemini',
    canEmbed: true,

    extract: async (input) => {
      const plainText = await readPlainTextContent(input);
      try {
        const binary = plainText ? null : await inlinePart(input);
        const promptLines = [
          'You are an extraction engine for a personal knowledge app.',
          'Analyze the attached media (if any) and the provided metadata.',
          'Return ONLY minified JSON with keys: caption, ocrText, transcript, summary, tags.',
          'tags must be an array of 3-8 short lowercase keywords.',
          'Use empty strings for values that do not apply.',
          `Title: ${input.title}`,
          `Collection: ${input.collection}`,
          `MIME type: ${input.mimeType}`,
        ];
        if (plainText) {
          promptLines.push(`Text content:\n${plainText.slice(0, 6000)}`);
        }
        const prompt = promptLines.join('\n');

        const parts = binary ? [{ text: prompt }, binary] : [{ text: prompt }];
        const result = await requestWithModelFallback<GeminiResponse>(
          env.GEMINI_EXTRACT_MODEL,
          FALLBACK_EXTRACT_MODELS,
          'generateContent',
          () => ({
            contents: [{ role: 'user', parts }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
        );

        const raw = result.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? '')
          .join('\n');
        if (!raw) return buildLocalExtraction(input, plainText);
        return parseExtraction(raw, input, plainText);
      } catch (error: unknown) {
        console.warn('[ai] Gemini extraction failed, using local fallback:', error);
        return buildLocalExtraction(input, plainText);
      }
    },

    embed: async (text) => {
      const trimmed = text.trim().slice(0, 8000);
      if (!trimmed) return null;
      try {
        const result = await requestWithModelFallback<GeminiEmbeddingResponse>(
          env.GEMINI_EMBEDDING_MODEL,
          FALLBACK_EMBED_MODELS,
          'embedContent',
          (model) => ({
            model: `models/${model}`,
            content: { parts: [{ text: trimmed }] },
            outputDimensionality: env.GEMINI_EMBEDDING_DIM,
          }),
        );
        const values = result.embedding?.values;
        return Array.isArray(values) && values.length > 0 ? values : null;
      } catch (error: unknown) {
        console.warn('[ai] Gemini embedding failed:', error);
        return null;
      }
    },

    transcribeAudio: async (audioBuffer, mimeType) => {
      if (!audioBuffer.length || audioBuffer.length > MAX_INLINE_EMBED_BYTES) return null;
      try {
        const result = await requestWithModelFallback<GeminiResponse>(
          env.GEMINI_EXTRACT_MODEL,
          FALLBACK_EXTRACT_MODELS,
          'generateContent',
          () => ({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: 'Transcribe the spoken audio accurately into plain text. Return ONLY the spoken transcript with no extra commentary or markdown.',
                  },
                  {
                    inline_data: {
                      mime_type: mimeType || 'audio/mp4',
                      data: audioBuffer.toString('base64'),
                    },
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0 },
          }),
        );
        const transcript = result.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? '')
          .join(' ')
          .trim();
        return transcript || null;
      } catch (error: unknown) {
        console.warn('[ai] Gemini audio transcription failed:', error);
        return null;
      }
    },

    answerQuery: async (query, contextItems, collections) => {
      const fallback = buildLocalAnswer(query, contextItems, collections);
      try {
        const collectionsText =
          collections && collections.length > 0
            ? collections.map((c) => `${c.name} (${c.count})`).join(', ')
            : 'None yet';

        const contextText =
          contextItems.length > 0
            ? contextItems
                .slice(0, 16)
                .map((item, index) => {
                  const bodyParts = [
                    item.summary ? `Summary: ${item.summary}` : '',
                    item.transcript ? `Transcript: ${item.transcript.slice(0, 400)}` : '',
                    item.ocrText ? `OCR text: ${item.ocrText.slice(0, 400)}` : '',
                    item.caption ? `Visual: ${item.caption.slice(0, 300)}` : '',
                    item.text && item.text !== item.summary
                      ? `Content: ${item.text.slice(0, 500)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' | ');
                  return `${index + 1}. "${item.title}" [${item.collection}] (${item.mimeType}) — ${
                    bodyParts || 'No extracted text'
                  }${item.tags.length > 0 ? ` #${item.tags.join(' #')}` : ''}`;
                })
                .join('\n')
            : 'No saved memories matched directly.';

        const prompt = [
          'You are Orbi, a warm, precise personal memory assistant.',
          'Answer the user question directly and accurately in 1-4 concise sentences using ONLY the collections and retrieved memories below.',
          'Quote exact facts, URLs, names, dates, and key details from the memory content, OCR text, or transcripts when relevant.',
          'If the user asks about a collection (Work, Personal, Ideas, or a custom collection), summarize the items in that collection or clearly state if it currently has 0 items.',
          'If the answer is not present in the retrieved memories, say honestly what was not found without inventing anything.',
          'Return ONLY minified JSON with keys: answer, intent, searchQuery.',
          'intent must be one of: "search", "capture", "answer".',
          'searchQuery must be the concise keyword phrase to search saved memories.',
          `User request: ${query}`,
          `User collections: ${collectionsText}`,
          'Retrieved memories:',
          contextText,
        ].join('\n');

        const result = await requestWithModelFallback<GeminiResponse>(
          env.GEMINI_EXTRACT_MODEL,
          FALLBACK_EXTRACT_MODELS,
          'generateContent',
          () => ({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
        );
        const raw = result.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? '')
          .join('\n');
        return raw ? parseAssistantAnswer(raw, fallback) : fallback;
      } catch (error: unknown) {
        console.warn('[ai] Gemini assistant answer failed, using local fallback:', error);
        return fallback;
      }
    },
  };
};

let cachedProvider: AiProvider | undefined;

export const getAiProvider = (): AiProvider => {
  if (cachedProvider) return cachedProvider;

  if (env.AI_PROVIDER === 'gemini' && env.GOOGLE_GENAI_API_KEY) {
    cachedProvider = createGeminiProvider(env.GOOGLE_GENAI_API_KEY);
    return cachedProvider;
  }

  if (env.AI_PROVIDER === 'gemini') {
    console.warn('[ai] GOOGLE_GENAI_API_KEY is not set; using the local fallback provider.');
  }

  cachedProvider = localProvider;
  return cachedProvider;
};

export const getAiHealth = () => {
  const provider = getAiProvider();
  return {
    provider: provider.name,
    keyConfigured: Boolean(env.GOOGLE_GENAI_API_KEY),
    extractModel: env.GEMINI_EXTRACT_MODEL,
    lastError: lastAiError,
  };
};
