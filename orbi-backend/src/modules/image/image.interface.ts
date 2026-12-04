import type { HydratedDocument } from 'mongoose';

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface IImage {
  userId: string;
  title: string;
  collection: string;
  mimeType: ImageMimeType;
  filename: string;
  urlPath: string;
  size: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ImageDocument = HydratedDocument<IImage>;

export interface CreateImageInput {
  title: string;
  collection: string;
  mimeType: ImageMimeType;
  dataUrl: string;
}

export interface ImageDto {
  id: string;
  title: string;
  collection: string;
  mimeType: ImageMimeType;
  url: string;
  size: number;
  createdAt: Date;
}
