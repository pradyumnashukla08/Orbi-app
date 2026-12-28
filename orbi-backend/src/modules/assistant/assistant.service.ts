import { ApiError } from '../../utils/ApiError.js';
import type { DeviceFileDocument } from '../device-index/deviceIndex.model.js';
import { searchDeviceFiles, toDeviceFileDto } from '../device-index/deviceIndex.service.js';
import type { FileDocument } from '../file/file.interface.js';
import { toFileDto } from '../file/file.mapper.js';
import { File } from '../file/file.model.js';
import { getAiProvider, type AssistantMemoryContext, type CollectionSummary } from '../processing/ai.provider.js';
import { searchFiles } from '../search/search.service.js';

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toMemoryContext = (file: FileDocument): AssistantMemoryContext => ({
  title: file.title,
  collection: file.collection,
  mimeType: file.mimeType,
  text: file.extracted?.text,
  summary: file.extracted?.summary,
  caption: file.extracted?.caption,
  ocrText: file.extracted?.ocrText,
  transcript: file.extracted?.transcript,
  tags: file.extracted?.tags ?? [],
  createdAt: file.createdAt.toISOString(),
});

const toDeviceMemoryContext = (doc: DeviceFileDocument): AssistantMemoryContext => ({
  title: doc.name,
  collection: `Phone • ${doc.folderPath}`,
  mimeType: doc.mimeType,
  summary: `${doc.category} file on phone (${doc.size} bytes)`,
  tags: [doc.category, doc.source],
  createdAt: doc.modifiedAt.toISOString(),
});

const STOP_WORDS = new Set([
  'find',
  'search',
  'show',
  'me',
  'my',
  'the',
  'a',
  'an',
  'for',
  'about',
  'please',
  'orbi',
  'what',
  'which',
  'where',
  'did',
  'do',
  'does',
  'i',
  'save',
  'saved',
  'all',
  'any',
  'anything',
  'something',
  'everything',
  'recent',
  'recently',
  'summarize',
  'summary',
  'tell',
  'list',
  'give',
  'in',
  'on',
  'at',
  'to',
  'from',
  'into',
  'inside',
  'under',
  'of',
  'with',
  'is',
  'are',
  'was',
  'were',
  'have',
  'has',
  'there',
  'folder',
  'folders',
  'collection',
  'collections',
  'category',
  'categories',
  'item',
  'items',
  'memory',
  'memories',
  'note',
  'notes',
  'file',
  'files',
]);

const extractSearchTerms = (query: string, extraStopWords: Set<string> = new Set()): string => {
  const words = query
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word) && !extraStopWords.has(word));
  return words.join(' ');
};

const getUserCollectionSummaries = async (
  userId: string,
  clientCollections?: string[],
): Promise<CollectionSummary[]> => {
  const rows = await File.aggregate<{ _id: string; count: number }>([
    { $match: { userId, deletedAt: null } },
    { $group: { _id: '$collection', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]).exec();

  const byLower = new Map<string, CollectionSummary>();
  for (const row of rows) {
    const name = typeof row._id === 'string' ? row._id.trim() : '';
    if (!name) continue;
    byLower.set(name.toLowerCase(), { name, count: row.count });
  }

  for (const rawName of clientCollections ?? []) {
    const name = rawName.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!byLower.has(key)) {
      byLower.set(key, { name, count: 0 });
    }
  }

  return Array.from(byLower.values());
};

const detectTargetCollection = (
  transcript: string,
  collections: CollectionSummary[],
): string | undefined => {
  const sorted = [...collections].sort((a, b) => b.name.length - a.name.length);
  for (const col of sorted) {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(col.name)}(?:$|[^a-z0-9])`, 'i');
    if (pattern.test(transcript)) {
      return col.name;
    }
  }

  // Handle singular mention for plural collection names (e.g. "summarize my idea" -> "Ideas")
  for (const col of sorted) {
    if (!col.name.toLowerCase().endsWith('s') || col.name.length < 4) continue;
    const singular = col.name.slice(0, -1);
    const pattern = new RegExp(
      `(?:in|from|my|summarize|about)\\s+(?:the\\s+)?${escapeRegex(singular)}(?:$|[^a-z0-9])`,
      'i',
    );
    if (pattern.test(transcript)) {
      return col.name;
    }
  }

  return undefined;
};

const filterCollectionByMediaKeyword = (
  docs: FileDocument[],
  topicQuery: string,
): FileDocument[] | null => {
  const lower = topicQuery.trim().toLowerCase();
  if (!lower) return null;
  if (/^(links?|urls?|bookmarks?)$/.test(lower)) {
    return docs.filter(
      (doc) =>
        doc.mimeType.toLowerCase().startsWith('text/') &&
        ((doc.extracted?.tags ?? []).some((tag) => tag.toLowerCase() === 'link') ||
          /^https?:\/\/\S+$/i.test(doc.extracted?.summary?.trim() ?? '')),
    );
  }
  if (/^(images?|photos?|screenshots?|pictures?)$/.test(lower)) {
    return docs.filter((doc) => doc.mimeType.toLowerCase().startsWith('image/'));
  }
  if (/^(voice|audio|recordings?|memos?)$/.test(lower)) {
    return docs.filter((doc) => doc.mimeType.toLowerCase().startsWith('audio/'));
  }
  return null;
};

const dedupeFiles = (groups: FileDocument[][]): FileDocument[] => {
  const seen = new Set<string>();
  const merged: FileDocument[] = [];
  for (const group of groups) {
    for (const file of group) {
      const id = file._id.toString();
      if (seen.has(id)) continue;
      seen.add(id);
      merged.push(file);
    }
  }
  return merged;
};

export const runAssistantForQuery = async (
  userId: string,
  rawQuery: string,
  baseUrl: string,
  clientCollections?: string[],
) => {
  const transcript = rawQuery.trim();
  const provider = getAiProvider();
  const collectionsSummary = await getUserCollectionSummaries(userId, clientCollections);
  const targetCollection = detectTargetCollection(transcript, collectionsSummary);

  let mode: 'vector' | 'text' = 'text';
  let contextDocs: FileDocument[];
  let finalDocs: FileDocument[];
  let matchedDeviceDocs: DeviceFileDocument[] = [];

  if (targetCollection) {
    const colRegex = new RegExp(`^${escapeRegex(targetCollection)}$`, 'i');
    const colStopWords = new Set(
      targetCollection
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    );
    const topicQuery = extractSearchTerms(transcript, colStopWords);

    const collectionDocs = await File.find({
      userId,
      deletedAt: null,
      collection: colRegex,
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .exec();

    if (topicQuery) {
      const mediaTypeFiltered = filterCollectionByMediaKeyword(collectionDocs, topicQuery);
      if (mediaTypeFiltered !== null) {
        finalDocs = mediaTypeFiltered;
        contextDocs = dedupeFiles([mediaTypeFiltered, collectionDocs]).slice(0, 20);
      } else {
        const [scopedSearch, deviceScoped] = await Promise.all([
          searchFiles(userId, topicQuery.slice(0, 200), { collection: targetCollection }),
          searchDeviceFiles(userId, topicQuery.slice(0, 200), 6),
        ]);
        mode = scopedSearch.mode;
        matchedDeviceDocs = deviceScoped;
        finalDocs = scopedSearch.files.length > 0 ? scopedSearch.files : collectionDocs;
        contextDocs = dedupeFiles([scopedSearch.files, collectionDocs]).slice(0, 20);
      }
    } else {
      finalDocs = collectionDocs;
      contextDocs = collectionDocs;
    }
  } else {
    const extractedQuery = extractSearchTerms(transcript);

    if (!extractedQuery) {
      const recentDocs = await File.find({ userId, deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(15)
        .exec();
      contextDocs = recentDocs;
      finalDocs = recentDocs;
    } else {
      const [searchResult, deviceHits] = await Promise.all([
        searchFiles(userId, extractedQuery.slice(0, 200)),
        searchDeviceFiles(userId, extractedQuery.slice(0, 200), 8),
      ]);

      mode = searchResult.mode;
      finalDocs = searchResult.files;
      matchedDeviceDocs = deviceHits;
      contextDocs = searchResult.files;

      if (contextDocs.length === 0) {
        contextDocs = await File.find({ userId, deletedAt: null })
          .sort({ createdAt: -1 })
          .limit(12)
          .exec();
      }
    }
  }

  const aiResult = await provider.answerQuery(
    transcript,
    [
      ...contextDocs.map(toMemoryContext),
      ...matchedDeviceDocs.map(toDeviceMemoryContext),
    ],
    collectionsSummary,
  );

  let finalDeviceDocs = matchedDeviceDocs;
  if (
    !targetCollection &&
    finalDocs.length === 0 &&
    finalDeviceDocs.length === 0 &&
    aiResult.searchQuery &&
    aiResult.searchQuery.toLowerCase() !== transcript.toLowerCase()
  ) {
    const [refined, refinedDevice] = await Promise.all([
      searchFiles(userId, aiResult.searchQuery.slice(0, 200)),
      searchDeviceFiles(userId, aiResult.searchQuery.slice(0, 200), 8),
    ]);
    finalDocs = refined.files;
    finalDeviceDocs = refinedDevice;
  }

  return {
    transcript,
    answer: aiResult.answer,
    intent: aiResult.intent,
    searchQuery: aiResult.searchQuery,
    mode,
    collections: collectionsSummary,
    files: finalDocs.map((file) => toFileDto(file, baseUrl)),
    deviceFiles: finalDeviceDocs.map(toDeviceFileDto),
  };
};

export const runAssistantForAudio = async (
  userId: string,
  audioBuffer: Buffer,
  mimeType: string,
  baseUrl: string,
  clientCollections?: string[],
) => {
  const provider = getAiProvider();
  const transcript = await provider.transcribeAudio(audioBuffer, mimeType);

  if (!transcript) {
    throw ApiError.unprocessable(
      'Could not transcribe voice audio. Ensure GOOGLE_GENAI_API_KEY is configured or use typed/browser speech input.',
    );
  }

  return runAssistantForQuery(userId, transcript, baseUrl, clientCollections);
};
