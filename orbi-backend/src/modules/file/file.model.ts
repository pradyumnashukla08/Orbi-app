import { Schema, model } from 'mongoose';
import type { IFile } from './file.interface.js';

const extractionSchema = new Schema(
  {
    text: { type: String, default: '' },
    caption: { type: String },
    ocrText: { type: String },
    transcript: { type: String },
    summary: { type: String },
    tags: { type: [String], default: [] },
  },
  { _id: false },
);

const fileSchema = new Schema<IFile>(
  {
    userId: { type: String, required: true, trim: true, index: true },
    clientId: { type: String, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    collection: { type: String, required: true, trim: true, maxlength: 80 },
    mimeType: { type: String, required: true },
    dataUrl: { type: String, select: false },
    filename: { type: String, required: true },
    urlPath: { type: String, required: true },
    sha256: { type: String },
    size: { type: Number, required: true, min: 1 },
    processingStatus: {
      type: String,
      enum: ['pending', 'processing', 'ready', 'failed'],
      default: 'pending',
      index: true,
    },
    processingError: { type: String, default: null },
    processedAt: { type: Date, default: null },
    extracted: { type: extractionSchema, default: () => ({ text: '', tags: [] }) },
    embedding: { type: [Number], select: false },
    embeddingModel: { type: String },
    embeddingDim: { type: Number },
    deletedAt: { type: Date, default: null },
  },
  // Existing records and the upload DTO use `collection` for the user's folder.
  { timestamps: true, versionKey: false, suppressReservedKeysWarning: true },
);

fileSchema.index({ userId: 1, createdAt: -1 });
fileSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } },
);
fileSchema.index({ userId: 1, processingStatus: 1, createdAt: 1 });
fileSchema.index(
  { title: 'text', 'extracted.text': 'text', 'extracted.summary': 'text', 'extracted.tags': 'text' },
  { name: 'file_text' },
);

// Third argument keeps the existing `images` collection so current data is preserved.
export const File = model<IFile>('File', fileSchema, 'images');
