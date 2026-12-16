import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { filesDir } from '../../config/uploads.js';
import { ApiError } from '../../utils/ApiError.js';
import { createFileSchema, uploadFieldsSchema } from './file.validation.js';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, filesDir),
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname || '');
    const extension = /^\.[A-Za-z0-9]{1,8}$/.test(rawExt) ? rawExt.toLowerCase() : '';
    cb(null, `${randomUUID()}${extension}`);
  },
});

const uploader = multer({
  storage,
  limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1 },
});

export const uploadFile: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  uploader.single('file')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        next(ApiError.unprocessable('File exceeds the upload size limit'));
        return;
      }
      next(ApiError.badRequest(error.message));
      return;
    }

    next(error);
  });
};

export const validateFileCreate = (req: Request, _res: Response, next: NextFunction): void => {
  const schema = req.file ? uploadFieldsSchema : createFileSchema;
  const result = schema.safeParse(req.body);

  if (!result.success) {
    if (req.file) {
      void unlink(path.join(filesDir, req.file.filename)).catch(() => undefined);
    }

    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));

    console.error('[files] validation failed', {
      requestId: req.id,
      mode: req.file ? 'multipart' : 'json',
      bodyKeys: Object.keys((req.body ?? {}) as Record<string, unknown>),
      hasFile: Boolean(req.file),
      details,
    });

    next(ApiError.unprocessable('Validation failed', details));
    return;
  }

  req.body = result.data;
  next();
};
