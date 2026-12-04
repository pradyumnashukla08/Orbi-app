import { Schema, model } from 'mongoose';
import type { IImage, ImageMimeType } from './image.interface.js';

const IMAGE_MIME_TYPES: ImageMimeType[] = ['image/jpeg', 'image/png', 'image/webp'];

const imageSchema = new Schema<IImage>(
  {
    userId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    collection: { type: String, required: true, trim: true, maxlength: 80 },
    mimeType: { type: String, required: true, enum: IMAGE_MIME_TYPES },
    filename: { type: String, required: true },
    urlPath: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
  },
  { timestamps: true, versionKey: false },
);

imageSchema.index({ userId: 1, createdAt: -1 });

export const Image = model<IImage>('Image', imageSchema);
