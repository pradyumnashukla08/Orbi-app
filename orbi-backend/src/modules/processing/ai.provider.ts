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

export interface AiProvider {
  readonly name: string;
  readonly canEmbed: boolean;
  extract(input: AiExtractInput): Promise<AiExtraction>;
  embed(text: string): Promise<number[] | null>;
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

const buildLocalExtraction = (input: AiExtractInput): AiExtraction => {
  const category = mimeCategory(input.mimeType);
  const tags = cleanTags([
    'auto',
    category,
    input.mimeType,
    ...input.collection.split(/\s+/),
    ...input.title.split(/\s+/).slice(0, 4),
  ]);
  const text = [input.title, input.collection, input.mimeType, tags.join(' ')]
    .filter(Boolean)
    .join(' ');

  return {
    text,
    summary: `${input.title} saved in ${input.collection}.`,
    tags,
  };
};

const localProvider: AiProvider = {
  name: 'local',
  canEmbed: false,
  extract: async (input) => buildLocalExtraction(input),
  embed: async () => null,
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

const parseExtraction = (raw: string, input: AiExtractInput): AiExtraction => {
  const fallback = buildLocalExtraction(input);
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
  const summary = asText(record.summary);
  const tags = cleanTags(record.tags);

  const text = [input.title, input.collection, caption, ocrText, transcript, summary, tags.join(' ')]
    .filter(Boolean)
    .join(' ');

  return {
    text,
    caption,
    ocrText,
    transcript,
    summary: summary ?? fallback.summary,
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
      try {
        const binary = await inlinePart(input);
        const prompt = [
          'You are an extraction engine for a personal knowledge app.',
          'Analyze the attached media (if any) and the provided metadata.',
          'Return ONLY minified JSON with keys: caption, ocrText, transcript, summary, tags.',
          'tags must be an array of 3-8 short lowercase keywords.',
          'Use empty strings for values that do not apply.',
          `Title: ${input.title}`,
          `Collection: ${input.collection}`,
          `MIME type: ${input.mimeType}`,
        ].join('\n');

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
        if (!raw) return buildLocalExtraction(input);
        return parseExtraction(raw, input);
      } catch (error: unknown) {
        console.warn('[ai] Gemini extraction failed, using local fallback:', error);
        return buildLocalExtraction(input);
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
