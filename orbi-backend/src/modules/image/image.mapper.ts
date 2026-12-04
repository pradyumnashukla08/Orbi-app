import type { ImageDocument, ImageDto } from './image.interface.js';

export const toImageDto = (image: ImageDocument, publicBaseUrl: string): ImageDto => ({
  id: image._id.toString(),
  title: image.title,
  collection: image.collection,
  mimeType: image.mimeType,
  url: `${publicBaseUrl}${image.urlPath}`,
  size: image.size,
  createdAt: image.createdAt,
});
