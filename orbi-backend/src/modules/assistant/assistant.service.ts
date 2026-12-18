import { ApiError } from '../../utils/ApiError.js';
import type { DeviceFileDocument } from '../device-index/deviceIndex.model.js';
import { searchDeviceFiles, toDeviceFileDto } from '../device-index/deviceIndex.service.js';
import type { FileDocument } from '../file/file.interface.js';
import { toFileDto } from '../file/file.mapper.js';
import { File } from '../file/file.model.js';
import { getAiProvider, type AssistantMemoryContext } from '../processing/ai.provider.js';
import { searchFiles } from '../search/search.service.js';

const toMemoryContext = (file: FileDocument): AssistantMemoryContext => ({
  title: file.title,
  collection: file.collection,
  mimeType: file.mimeType,
  summary: file.extracted?.summary,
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
  'for',
  'about',
  'please',
  'orbi',
  'what',
  'did',
  'i',
  'save',
  'saved',
  'all',
  'recent',
  'summarize',
  'tell',
  'notes',
  'memories',
]);

const extractSearchTerms = (query: string): string => {
  const words = query
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  return words.length > 0 ? words.slice(0, 5).join(' ') : query.trim().slice(0, 200);
};

export const runAssistantForQuery = async (
  userId: string,
  rawQuery: string,
  baseUrl: string,
) => {
  const transcript = rawQuery.trim();
  const provider = getAiProvider();
  const extractedQuery = extractSearchTerms(transcript);

  const [searchResult, matchedDeviceDocs] = await Promise.all([
    searchFiles(userId, extractedQuery.slice(0, 200)),
    searchDeviceFiles(userId, extractedQuery.slice(0, 200), 8),
  ]);
  let contextDocs = searchResult.files;

  if (contextDocs.length === 0) {
    contextDocs = await File.find({ userId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(6)
      .exec();
  }

  const aiResult = await provider.answerQuery(transcript, [
    ...contextDocs.map(toMemoryContext),
    ...matchedDeviceDocs.map(toDeviceMemoryContext),
  ]);

  let finalDocs = searchResult.files;
  let finalDeviceDocs = matchedDeviceDocs;
  if (
    finalDocs.length === 0 &&
    finalDeviceDocs.length === 0 &&
    aiResult.searchQuery &&
    aiResult.searchQuery.toLowerCase() !== extractedQuery.toLowerCase()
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
    mode: searchResult.mode,
    files: finalDocs.map((file) => toFileDto(file, baseUrl)),
    deviceFiles: finalDeviceDocs.map(toDeviceFileDto),
  };
};

export const runAssistantForAudio = async (
  userId: string,
  audioBuffer: Buffer,
  mimeType: string,
  baseUrl: string,
) => {
  const provider = getAiProvider();
  const transcript = await provider.transcribeAudio(audioBuffer, mimeType);

  if (!transcript) {
    throw ApiError.unprocessable(
      'Could not transcribe voice audio. Ensure GOOGLE_GENAI_API_KEY is configured or use typed/browser speech input.',
    );
  }

  return runAssistantForQuery(userId, transcript, baseUrl);
};
