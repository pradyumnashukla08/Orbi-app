import { Schema, model } from 'mongoose';
import type { IImage } from './image.interface.js';


const imageSchema = new Schema<IImage>(
  {
    userId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    collection: { type: String, required: true, trim: true, maxlength: 80 },
    mimeType: { type: String, required: true },
    dataUrl: { type: String, select: false },
    filename: { type: String, required: true },
    urlPath: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
  },
  // Existing records and the upload DTO use `collection` for the user's folder.
  { timestamps: true, versionKey: false, suppressReservedKeysWarning: true },
);

imageSchema.index({ userId: 1, createdAt: -1 });

export const Image = model<IImage>('Image', imageSchema);
