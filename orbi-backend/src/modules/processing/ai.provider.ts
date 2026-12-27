import { readFile } from 'node:fs/promises';
import { env } from '../../config/env.js';

export interface AiExtractInput {
  title: string;
  collection: string;
  mimeType: string;
  filePath?: string;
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
  summary?: string;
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

const readPlainTextContent = async (input: AiExtractInput): Promise<string | undefined> => {
  if (!input.mimeType.toLowerCase().startsWith('text/') || !input.filePath) {
    return undefined;
  }
  if (input.size > MAX_INLINE_EMBED_BYTES) return undefined;
  try {
    const raw = await readFile(input.filePath, 'utf8');
    const trimmed = raw.trim();
    return trimmed || undefined;
  } catch {
    return undefined;
  }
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

const buildLocalAnswer = (
  query: string,
  contextItems: AssistantMemoryContext[],
  collections?: CollectionSummary[],
): AssistantAnswer => {
  const trimmed = query.trim();
  const asksCollections = /\b(collections?|folders?|categories)\b/i.test(trimmed);

  if (asksCollections && collections && collections.length > 0) {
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

  if (contextItems.length === 0) {
    return {
      answer: `I couldn't find any saved memories matching "${trimmed}". Try saving a note, link, image, or voice memo first.`,
      intent: 'search',
      searchQuery: trimmed,
    };
  }

  const topTitles = contextItems
    .slice(0, 4)
    .map((item) => `"${item.title}" (${item.collection})`)
    .join(', ');

  return {
    answer: `I found ${contextItems.length} matching memor${contextItems.length === 1 ? 'y' : 'ies'}: ${topTitles}.`,
    intent: 'search',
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

const createGeminiProvider = (apiKey: string): AiProvider => {
  const request = async <T>(path: string, body: unknown): Promise<T> => {
    const response = await fetch(`${GEMINI_BASE_URL}/${path}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Gemini request failed (${response.status}): ${detail.slice(0, 300)}`);
    }

    return (await response.json()) as T;
  };

  const inlinePart = async (input: AiExtractInput) => {
    if (!input.filePath || input.size > MAX_INLINE_EMBED_BYTES) return null;
    try {
      const buffer = await readFile(input.filePath);
      return { inline_data: { mime_type: input.mimeType, data: buffer.toString('base64') } };
    } catch {
      return null;
    }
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
        const result = await request<GeminiResponse>(
          `models/${env.GEMINI_EXTRACT_MODEL}:generateContent`,
          {
            contents: [{ role: 'user', parts }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          },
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
        const result = await request<GeminiEmbeddingResponse>(
          `models/${env.GEMINI_EMBEDDING_MODEL}:embedContent`,
          {
            model: `models/${env.GEMINI_EMBEDDING_MODEL}`,
            content: { parts: [{ text: trimmed }] },
            outputDimensionality: env.GEMINI_EMBEDDING_DIM,
          },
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
        const result = await request<GeminiResponse>(
          `models/${env.GEMINI_EXTRACT_MODEL}:generateContent`,
          {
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
          },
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
                .map(
                  (item, index) =>
                    `${index + 1}. "${item.title}" [${item.collection}] (${item.mimeType}) — ${
                      item.summary || item.transcript || 'No summary'
                    }${item.tags.length > 0 ? ` #${item.tags.join(' #')}` : ''}`,
                )
                .join('\n')
            : 'No saved memories matched directly.';

        const prompt = [
          'You are Orbi, a warm, concise personal memory voice assistant.',
          'Answer the user request naturally in 1-3 short sentences suited to be read aloud.',
          'Ground answers in the collections and retrieved memories below when relevant. Never invent saved files or collections that are not listed.',
          'If the user asks about a specific collection (for example Work, Personal, Ideas, or a custom collection), summarize the items in that collection or state clearly if it currently has 0 items.',
          'Return ONLY minified JSON with keys: answer, intent, searchQuery.',
          'intent must be one of: "search", "capture", "answer".',
          'searchQuery must be the concise keyword phrase to search saved memories.',
          `User request: ${query}`,
          `User collections: ${collectionsText}`,
          'Retrieved memories:',
          contextText,
        ].join('\n');

        const result = await request<GeminiResponse>(
          `models/${env.GEMINI_EXTRACT_MODEL}:generateContent`,
          {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
          },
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
