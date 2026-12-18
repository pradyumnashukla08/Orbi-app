import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  deleteDeviceFile,
  listDeviceFiles,
  syncDeviceFiles,
  toDeviceFileDto,
} from './deviceIndex.service.js';
import {
  listDeviceIndexQuerySchema,
  syncDeviceIndexSchema,
} from './deviceIndex.validation.js';

export const syncIndex = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const parsed = syncDeviceIndexSchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    throw ApiError.unprocessable('Validation failed', details);
  }

  const result = await syncDeviceFiles(req.auth.userId, parsed.data.files);
  return ApiResponse.ok(res, result, 'Device file index synced.');
});

export const listIndex = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const parsed = listDeviceIndexQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'query',
      message: issue.message,
    }));
    throw ApiError.unprocessable('Validation failed', details);
  }

  const result = await listDeviceFiles(req.auth.userId, parsed.data);
  return ApiResponse.ok(
    res,
    {
      files: result.files.map(toDeviceFileDto),
      total: result.total,
    },
    'Device files retrieved.',
  );
});

export const removeIndexEntry = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const deviceFileId = decodeURIComponent(String(req.params.deviceFileId ?? '')).trim();
  if (!deviceFileId || deviceFileId.length > 260) {
    throw ApiError.badRequest('Invalid deviceFileId');
  }

  await deleteDeviceFile(req.auth.userId, deviceFileId);
  return ApiResponse.noContent(res);
});
