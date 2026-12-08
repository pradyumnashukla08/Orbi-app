import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { FileDocument, FileDto } from './file.interface.js';

export const contentToken = (id: string): string =>
  jwt.sign({ sub: id, aud: 'upload-content' }, env.HASH_SECRET, { expiresIn: '10m' });

export const toFileDto = (file: FileDocument, publicBaseUrl: string): FileDto => ({
  id: file._id.toString(),
  clientId: file.clientId ?? null,
  title: file.title,
  collection: file.collection,
  mimeType: file.mimeType,
  url: `${publicBaseUrl}/api/v1/files/${file._id}/content?ticket=${contentToken(file._id.toString())}`,
  size: file.size,
  processingStatus: file.processingStatus,
  summary: file.extracted?.summary ?? null,
  tags: file.extracted?.tags ?? [],
  createdAt: file.createdAt,
});
