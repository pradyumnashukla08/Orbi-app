import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { runAssistantForAudio, runAssistantForQuery } from './assistant.service.js';
import { askAssistantSchema } from './assistant.validation.js';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

const audioUploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES, files: 1 },
});

const getPublicBaseUrl = (req: Request): string => {
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : '';
};

export const uploadAssistantAudio: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  audioUploader.single('audio')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        next(ApiError.unprocessable('Audio clip exceeds the 15 MB limit'));
        return;
      }
      next(ApiError.badRequest(error.message));
      return;
    }

    next(error);
  });
};

export const askAssistant = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const parsed = askAssistantSchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    throw ApiError.unprocessable('Validation failed', details);
  }

  const result = await runAssistantForQuery(
    req.auth.userId,
    parsed.data.query,
    getPublicBaseUrl(req),
    parsed.data.collections,
  );

  return ApiResponse.ok(res, result, 'Assistant response ready.');
});

export const voiceAssistant = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const uploadedFile = req.file;
  if (!uploadedFile || !uploadedFile.buffer.length) {
    throw ApiError.badRequest('Audio recording is required');
  }

  const rawMime = (uploadedFile.mimetype || 'audio/mp4').split(';')[0] ?? 'audio/mp4';
  const mimeType = rawMime.trim().toLowerCase();
  if (!mimeType.startsWith('audio/') && mimeType !== 'video/webm') {
    throw ApiError.unprocessable('Unsupported audio file type');
  }
  let clientCollections: string[] | undefined;
  const rawCollections = (req.body as { collections?: unknown } | undefined)?.collections;
  if (typeof rawCollections === 'string') {
    try {
      const parsed = JSON.parse(rawCollections) as unknown;
      if (Array.isArray(parsed)) {
        clientCollections = parsed.filter((v): v is string => typeof v === 'string');
      }
    } catch {
      // Ignore malformed optional collections metadata
    }
  } else if (Array.isArray(rawCollections)) {
    clientCollections = rawCollections.filter((v): v is string => typeof v === 'string');
  }

  const result = await runAssistantForAudio(
    req.auth.userId,
    uploadedFile.buffer,
    mimeType,
    getPublicBaseUrl(req),
    clientCollections,
  );

  return ApiResponse.ok(res, result, 'Voice request processed.');
});
