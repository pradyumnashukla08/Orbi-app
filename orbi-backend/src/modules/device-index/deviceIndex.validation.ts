import { z } from 'zod';

export const deviceFileCategorySchema = z.enum([
  'image',
  'video',
  'audio',
  'document',
  'archive',
  'other',
]);

const SAFE_DEVICE_URI_REGEX = /^(file|content|ph|assets-library|https?):\/\//i;

export const deviceFileEntrySchema = z.object({
  deviceFileId: z.string().trim().min(1).max(260),
  name: z.string().trim().min(1).max(240),
  uri: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .refine((value) => SAFE_DEVICE_URI_REGEX.test(value), {
      message: 'Unsupported device file URI scheme',
    }),
  folderPath: z.string().trim().max(260).default('Device'),
  category: deviceFileCategorySchema,
  mimeType: z.string().trim().min(1).max(120),
  size: z.number().min(0).default(0),
  modifiedAt: z.string().datetime().or(z.number().nonnegative()),
  source: z.enum(['media', 'folder']),
});

export const syncDeviceIndexSchema = z.object({
  files: z.array(deviceFileEntrySchema).max(500),
});

export const listDeviceIndexQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  category: deviceFileCategorySchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(60),
  offset: z.coerce.number().int().min(0).default(0),
});

export type DeviceFileEntryInput = z.infer<typeof deviceFileEntrySchema>;
export type SyncDeviceIndexBody = z.infer<typeof syncDeviceIndexSchema>;
export type ListDeviceIndexQuery = z.infer<typeof listDeviceIndexQuerySchema>;
