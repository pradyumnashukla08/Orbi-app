import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { imagesDir } from '../../config/uploads.js';
import { ApiError } from '../../utils/ApiError.js';
import type { CreateImageInput, ImageDocument, ImageMimeType } from './image.interface.js';
import { Image } from './image.model.js';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const DATA_URL_PATTERN = /^data:((?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/;

const MIME_EXTENSIONS: Record<ImageMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const startsWith = (buffer: Buffer, signature: number[]): boolean =>
  buffer.length >= signature.length && signature.every((byte, index) => buffer[index] === byte);

const isSignatureValid = (buffer: Buffer, mimeType: ImageMimeType): boolean => {
  switch (mimeType) {
    default:
      return true; // Other media are served only as binary attachments.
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

const decodeImageData = (input: CreateImageInput): Buffer => {
  const match = DATA_URL_PATTERN.exec(input.dataUrl);

  if (!match) {
    throw ApiError.unprocessable('A valid image data URL is required');
  }

  const mimeType = match[1];
  const base64 = match[2]?.replace(/[\r\n]/g, '');

  if (!mimeType || !base64) {
    throw ApiError.unprocessable('A valid image data URL is required');
  }

  if (mimeType !== input.mimeType) {
    throw ApiError.unprocessable('Image data does not match the declared MIME type');
  }

  const buffer = Buffer.from(base64, 'base64');

  if (buffer.length === 0) {
    throw ApiError.unprocessable('Image data is empty');
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw ApiError.unprocessable('Image exceeds the 8 MB limit');
  }

  if (!isSignatureValid(buffer, input.mimeType)) {
    throw ApiError.unprocessable('Image content is not a valid JPEG, PNG or WebP file');
  }

  return buffer;
};

export const createImage = async (
  userId: string,
  input: CreateImageInput,
): Promise<ImageDocument> => {
  const buffer = decodeImageData(input);
  const filename = `${randomUUID()}.${(Object.hasOwn(MIME_EXTENSIONS, input.mimeType) ? MIME_EXTENSIONS[input.mimeType] : 'bin')}`;
  const filePath = path.join(imagesDir, filename);

  await mkdir(imagesDir, { recursive: true });
  await writeFile(filePath, buffer);

  try {
    return await Image.create({
      userId,
      title: input.title,
      collection: input.collection,
      mimeType: input.mimeType,
      filename,
      urlPath: `/uploads/images/${filename}`,
      size: buffer.length,
    });
  } catch (error: unknown) {
    await unlink(filePath).catch(() => undefined);
    throw error;
  }
};

export const listImages = async (userId: string): Promise<ImageDocument[]> =>
  Image.find({ userId }).sort({ createdAt: -1 }).limit(200).exec();
