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
