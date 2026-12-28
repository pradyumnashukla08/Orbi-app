import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { filesDir } from '../../config/uploads.js';
import { ApiError } from '../../utils/ApiError.js';
import type {
  CreateFileInput,
  FileDocument,
  FileMimeType,
  UploadFieldsInput,
} from './file.interface.js';
import { File } from './file.model.js';

const MAX_BASE64_BYTES = 10 * 1024 * 1024;
const HEADER_BYTES = 12;
const MIME_PATTERN = /^(?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+$/;

const DATA_URL_PATTERN =
  /^data:((?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface CreateFileResult {
  file: FileDocument;
  deduped: boolean;
}

export interface UploadedFileInput {
  filename: string;
  mimetype: string;
  size: number;
}

const startsWith = (buffer: Buffer, signature: number[]): boolean =>
  buffer.length >= signature.length && signature.every((byte, index) => buffer[index] === byte);

const isSignatureValid = (buffer: Buffer, mimeType: FileMimeType): boolean => {
  switch (mimeType) {
    default:
      return true;
    case 'image/jpeg':
      return startsWith(buffer, [0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
      );
  }
};

const resolveMimeType = (declared: string | undefined, fallback: string): string => {
  if (declared && MIME_PATTERN.test(declared)) return declared;
  if (fallback && MIME_PATTERN.test(fallback)) return fallback;
  return 'application/octet-stream';
};

const decodeFileData = (input: CreateFileInput): { buffer: Buffer; mimeType: string } => {
  const match = DATA_URL_PATTERN.exec(input.dataUrl);

  if (!match) {
    throw ApiError.unprocessable('A valid file data URL is required');
  }

  const mimeType = match[1];
  const base64 = match[2]?.replace(/[\r\n]/g, '');

  if (!mimeType || !base64) {
    throw ApiError.unprocessable('A valid file data URL is required');
  }

  if (mimeType !== input.mimeType) {
    throw ApiError.unprocessable('File data does not match the declared MIME type');
  }

  const buffer = Buffer.from(base64, 'base64');

  if (buffer.length === 0) {
    throw ApiError.unprocessable('File data is empty');
  }

  if (buffer.length > MAX_BASE64_BYTES) {
    throw ApiError.unprocessable('File exceeds the 8 MB limit for inline uploads');
  }

  if (!isSignatureValid(buffer, input.mimeType)) {
    throw ApiError.unprocessable('File content is not a valid JPEG, PNG or WebP file');
  }

  return { buffer, mimeType: input.mimeType };
};

const hashFile = async (filePath: string): Promise<string> => {
  const hash = createHash('sha256');
  const stream = createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk as Buffer);
  }
  return hash.digest('hex');
};

const readHeader = async (filePath: string): Promise<Buffer> => {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEADER_BYTES, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

const findByClientId = async (
  userId: string,
  clientId: string | undefined,
): Promise<FileDocument | null> => {
  if (!clientId) return null;
  return File.findOne({ userId, clientId }).exec();
};

const findByHash = async (userId: string, sha256: string): Promise<FileDocument | null> =>
  File.findOne({ userId, sha256, deletedAt: null }).exec();

export const createFileFromDataUrl = async (
  userId: string,
  input: CreateFileInput,
): Promise<CreateFileResult> => {
  const { buffer, mimeType } = decodeFileData(input);

  const existingByClient = await findByClientId(userId, input.clientId);
  if (existingByClient) return { file: existingByClient, deduped: true };

  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const existingByHash = await findByHash(userId, sha256);
  if (existingByHash) return { file: existingByHash, deduped: true };

  const extension = MIME_EXTENSIONS[mimeType] ?? 'bin';
  const filename = `${randomUUID()}.${extension}`;
  const filePath = path.join(filesDir, filename);

  await mkdir(filesDir, { recursive: true });
  await writeFile(filePath, buffer);

  const plainText = mimeType.startsWith('text/') ? buffer.toString('utf8').trim() : '';
  const isUrl = /^https?:\/\/\S+$/i.test(plainText);
  const normalizedDataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;

  try {
    const file = await File.create({
      userId,
      clientId: input.clientId,
      title: input.title,
      collection: input.collection,
      mimeType,
      dataUrl: normalizedDataUrl,
      filename,
      urlPath: `/uploads/files/${filename}`,
      sha256,
      size: buffer.length,
      processingStatus: 'pending',
      ...(plainText
        ? {
            extracted: {
              text: plainText,
              summary: isUrl ? plainText : plainText.slice(0, 240),
              tags: [isUrl ? 'link' : 'note'],
            },
          }
        : {}),
    });

    return { file, deduped: false };
  } catch (error: unknown) {
    await unlink(filePath).catch(() => undefined);
    throw error;
  }
};

export const createFileFromUpload = async (
  userId: string,
  fields: UploadFieldsInput,
  upload: UploadedFileInput,
): Promise<CreateFileResult> => {
  const filePath = path.join(filesDir, upload.filename);
  const mimeType = resolveMimeType(upload.mimetype, fields.mimeType ?? '');

  const existingByClient = await findByClientId(userId, fields.clientId);
  if (existingByClient) {
    await unlink(filePath).catch(() => undefined);
    return { file: existingByClient, deduped: true };
  }

  if (mimeType.startsWith('image/')) {
    const header = await readHeader(filePath);
    if (!isSignatureValid(header, mimeType)) {
      await unlink(filePath).catch(() => undefined);
      throw ApiError.unprocessable('File content is not a valid image');
    }
  }

  const sha256 = await hashFile(filePath);
  const existingByHash = await findByHash(userId, sha256);
  if (existingByHash) {
    await unlink(filePath).catch(() => undefined);
    return { file: existingByHash, deduped: true };
  }

  let persistedDataUrl: string | undefined;
  if (upload.size > 0 && upload.size <= MAX_BASE64_BYTES) {
    try {
      const fileBuffer = await readFile(filePath);
      if (fileBuffer.length > 0 && fileBuffer.length <= MAX_BASE64_BYTES) {
        persistedDataUrl = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;
      }
    } catch {
      persistedDataUrl = undefined;
    }
  }

  try {
    const file = await File.create({
      userId,
      clientId: fields.clientId,
      title: fields.title,
      collection: fields.collection,
      mimeType,
      ...(persistedDataUrl ? { dataUrl: persistedDataUrl } : {}),
      filename: upload.filename,
      urlPath: `/uploads/files/${upload.filename}`,
      sha256,
      size: upload.size,
      processingStatus: 'pending',
    });

    return { file, deduped: false };
  } catch (error: unknown) {
    await unlink(filePath).catch(() => undefined);
    throw error;
  }
};

export const listFiles = async (
  userId: string,
  since?: string,
): Promise<FileDocument[]> => {
  const filter: Record<string, unknown> = { userId, deletedAt: null };
  if (since) {
    filter.createdAt = { $gt: new Date(since) };
  }

  return File.find(filter).sort({ createdAt: -1 }).limit(200).exec();
};

export const getFile = async (userId: string, id: string): Promise<FileDocument> => {
  const file = await File.findOne({ _id: id, userId, deletedAt: null }).exec();
  if (!file) throw ApiError.notFound('File not found');
  return file;
};

export const deleteFile = async (userId: string, id: string): Promise<void> => {
  const file = await File.findOneAndUpdate(
    { _id: id, userId, deletedAt: null },
    { $set: { deletedAt: new Date() } },
    { new: true },
  ).exec();

  if (!file) throw ApiError.notFound('File not found');
};
