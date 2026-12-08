import type { HydratedDocument } from 'mongoose';

export type FileMimeType = string;

export type FileProcessingStatus = 'pending' | 'processing' | 'ready' | 'failed';

export interface FileExtraction {
  text: string;
  caption?: string;
  ocrText?: string;
  transcript?: string;
  summary?: string;
  tags: string[];
}

export interface IFile {
  userId: string;
  clientId?: string;
  title: string;
  collection: string;
  mimeType: FileMimeType;
  dataUrl?: string;
  filename: string;
  urlPath: string;
  sha256?: string;
  size: number;
  processingStatus: FileProcessingStatus;
  processingError?: string | null;
  processedAt?: Date | null;
  extracted?: FileExtraction;
  embedding?: number[];
  embeddingModel?: string;
  embeddingDim?: number;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type FileDocument = HydratedDocument<IFile>;

export interface CreateFileInput {
  title: string;
  collection: string;
  mimeType: FileMimeType;
  dataUrl: string;
  clientId?: string;
}

export interface UploadFieldsInput {
  title: string;
  collection: string;
  clientId?: string;
  mimeType?: FileMimeType;
}

export interface FileDto {
  id: string;
  clientId: string | null;
  title: string;
  collection: string;
  mimeType: FileMimeType;
  url: string;
  size: number;
  processingStatus: FileProcessingStatus;
  summary: string | null;
  tags: string[];
  createdAt: Date;
}
