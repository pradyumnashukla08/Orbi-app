import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { ImageDocument, ImageDto } from './image.interface.js';

export const contentToken = (id: string): string =>
  jwt.sign({ sub: id, aud: 'upload-content' }, env.HASH_SECRET, { expiresIn: '10m' });

export const toImageDto = (image: ImageDocument, publicBaseUrl: string): ImageDto => ({
  id: image._id.toString(),
  title: image.title,
  collection: image.collection,
  mimeType: image.mimeType,
  url: `${publicBaseUrl}/api/v1/images/${image._id}/content?ticket=${contentToken(image._id.toString())}`,
  size: image.size,
  createdAt: image.createdAt,
});
