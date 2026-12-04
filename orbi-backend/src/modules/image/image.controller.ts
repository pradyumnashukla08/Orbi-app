import jwt from 'jsonwebtoken';
import { isObjectIdOrHexString } from 'mongoose';
import { env } from '../../config/env.js';
import { imagesDir } from '../../config/uploads.js';
import { Image } from './image.model.js';
import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { toImageDto } from './image.mapper.js';
import { createImage as createImageService, listImages as listImagesService } from './image.service.js';
import type { CreateImageBody } from './image.validation.js';

const getPublicBaseUrl = (req: Request): string => {
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : '';
};

export const createImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const image = await createImageService(req.auth.userId, req.body as CreateImageBody);

  return ApiResponse.created(
    res,
    toImageDto(image, getPublicBaseUrl(req)),
    'Image saved successfully.',
  );
});

export const listImages = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const images = await listImagesService(req.auth.userId);
  const baseUrl = getPublicBaseUrl(req);

  return ApiResponse.ok(
    res,
    { images: images.map((image) => toImageDto(image, baseUrl)), total: images.length },
    'Images fetched successfully.',
  );
});

const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/json': 'json',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/webm': 'webm',
  'audio/wav': 'wav',
};

const safeAttachmentName = (title: string, mimeType: string): string => {
  const cleaned = title.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'file';
  const ext = ATTACHMENT_EXTENSIONS[mimeType];
  if (ext && !cleaned.toLowerCase().endsWith(`.${ext}`)) {
    return `${cleaned}.${ext}`;
  }
  return cleaned;
};

export const getContent = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (typeof id !== 'string' || !isObjectIdOrHexString(id)) throw ApiError.notFound();
  try {
    const ticket = jwt.verify(String(req.query.ticket ?? ''), env.HASH_SECRET, { audience: 'upload-content', algorithms: ['HS256'] });
    if (typeof ticket === 'string' || ticket.sub !== id) throw new Error();
  } catch {
    throw ApiError.unauthorized();
  }
  const image = await Image.findById(id).select('+dataUrl');
  if (!image) throw ApiError.notFound();
  res.set('Cache-Control', 'private, no-store');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  const preview = ['image/jpeg', 'image/png', 'image/webp'].includes(image.mimeType);
  res.type(preview ? image.mimeType : 'application/octet-stream');
  if (!preview) {
    res.set('Content-Disposition', `attachment; filename="${safeAttachmentName(image.title, image.mimeType)}"`);
  }
  if (image.filename) return res.sendFile(image.filename, { root: imagesDir, cacheControl: false });
  if (!image.dataUrl) throw ApiError.notFound();
  return res.send(Buffer.from(image.dataUrl.slice(image.dataUrl.indexOf(',') + 1), 'base64'));
});
