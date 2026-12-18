import mongoose, { Schema, type HydratedDocument } from 'mongoose';

export type DeviceFileCategory = 'image' | 'video' | 'audio' | 'document' | 'archive' | 'other';
export type DeviceFileSource = 'media' | 'folder';

export interface IDeviceFile {
  userId: string;
  deviceFileId: string;
  name: string;
  uri: string;
  folderPath: string;
  category: DeviceFileCategory;
  mimeType: string;
  size: number;
  modifiedAt: Date;
  source: DeviceFileSource;
  createdAt: Date;
  updatedAt: Date;
}

export type DeviceFileDocument = HydratedDocument<IDeviceFile>;

const deviceFileSchema = new Schema<IDeviceFile>(
  {
    userId: { type: String, required: true, index: true },
    deviceFileId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 240 },
    uri: { type: String, required: true, maxlength: 1024 },
    folderPath: { type: String, required: true, trim: true, default: 'Device', maxlength: 260 },
    category: {
      type: String,
      enum: ['image', 'video', 'audio', 'document', 'archive', 'other'],
      required: true,
      index: true,
    },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    size: { type: Number, required: true, min: 0, default: 0 },
    modifiedAt: { type: Date, required: true, index: true },
    source: { type: String, enum: ['media', 'folder'], required: true, index: true },
  },
  { timestamps: true },
);

deviceFileSchema.index({ userId: 1, deviceFileId: 1 }, { unique: true });
deviceFileSchema.index({ userId: 1, category: 1, modifiedAt: -1 });
deviceFileSchema.index(
  { name: 'text', folderPath: 'text', mimeType: 'text', category: 'text' },
  { name: 'device_file_text_idx' },
);

export const DeviceFile = mongoose.model<IDeviceFile>('DeviceFile', deviceFileSchema);
