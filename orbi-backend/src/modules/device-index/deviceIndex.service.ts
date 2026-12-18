import type { DeviceFileDocument } from './deviceIndex.model.js';
import { DeviceFile } from './deviceIndex.model.js';
import type { DeviceFileEntryInput, ListDeviceIndexQuery } from './deviceIndex.validation.js';

export interface DeviceFileDto {
  id: string;
  deviceFileId: string;
  name: string;
  uri: string;
  folderPath: string;
  category: DeviceFileDocument['category'];
  mimeType: string;
  size: number;
  modifiedAt: Date;
  source: DeviceFileDocument['source'];
}

export const toDeviceFileDto = (doc: DeviceFileDocument): DeviceFileDto => ({
  id: doc._id.toString(),
  deviceFileId: doc.deviceFileId,
  name: doc.name,
  uri: doc.uri,
  folderPath: doc.folderPath,
  category: doc.category,
  mimeType: doc.mimeType,
  size: doc.size,
  modifiedAt: doc.modifiedAt,
  source: doc.source,
});

export const syncDeviceFiles = async (
  userId: string,
  entries: DeviceFileEntryInput[],
): Promise<{ upserted: number }> => {
  if (entries.length === 0) {
    return { upserted: 0 };
  }

  const operations = entries.map((entry) => {
    const modifiedDate =
      typeof entry.modifiedAt === 'number'
        ? new Date(entry.modifiedAt)
        : new Date(entry.modifiedAt);
    const safeDate = Number.isNaN(modifiedDate.getTime()) ? new Date() : modifiedDate;

    return {
      updateOne: {
        filter: { userId, deviceFileId: entry.deviceFileId },
        update: {
          $set: {
            name: entry.name,
            uri: entry.uri,
            folderPath: entry.folderPath || 'Device',
            category: entry.category,
            mimeType: entry.mimeType,
            size: entry.size,
            modifiedAt: safeDate,
            source: entry.source,
          },
          $setOnInsert: {
            userId,
            deviceFileId: entry.deviceFileId,
          },
        },
        upsert: true,
      },
    };
  });

  await DeviceFile.bulkWrite(operations, { ordered: false });
  return { upserted: entries.length };
};

export const listDeviceFiles = async (
  userId: string,
  query: ListDeviceIndexQuery,
): Promise<{ files: DeviceFileDocument[]; total: number }> => {
  const filter: Record<string, unknown> = { userId };
  if (query.category) {
    filter.category = query.category;
  }

  const q = query.q?.trim();
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    filter.$or = [
      { name: pattern },
      { folderPath: pattern },
      { mimeType: pattern },
      { category: pattern },
    ];
  }

  const [files, total] = await Promise.all([
    DeviceFile.find(filter)
      .sort({ modifiedAt: -1 })
      .skip(query.offset)
      .limit(query.limit)
      .exec(),
    DeviceFile.countDocuments(filter),
  ]);

  return { files, total };
};

export const searchDeviceFiles = async (
  userId: string,
  queryText: string,
  limit = 10,
): Promise<DeviceFileDocument[]> => {
  const trimmed = queryText.trim();
  if (!trimmed) return [];

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped, 'i');

  return DeviceFile.find({
    userId,
    $or: [
      { name: pattern },
      { folderPath: pattern },
      { mimeType: pattern },
      { category: pattern },
    ],
  })
    .sort({ modifiedAt: -1 })
    .limit(limit)
    .exec();
};

export const deleteDeviceFile = async (
  userId: string,
  deviceFileId: string,
): Promise<boolean> => {
  const result = await DeviceFile.deleteOne({ userId, deviceFileId });
  return result.deletedCount > 0;
};
