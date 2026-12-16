import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const clientIdSchema = z.preprocess(
  emptyToUndefined,
  z.string().trim().min(1).max(64).optional(),
);

const mediaMimeSchema = z
  .string()
  .trim()
  .max(128)
  .regex(
    /^(?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+$/,
    'A valid media or document MIME type is required',
  );

const optionalMediaMimeSchema = z.preprocess(emptyToUndefined, mediaMimeSchema.optional());

export const createFileSchema = z.object({
  title: z.string().trim().min(1).max(120),
  collection: z.string().trim().min(1).max(80),
  clientId: clientIdSchema,
  mimeType: mediaMimeSchema,
  dataUrl: z
    .string()
    .regex(
      /^data:(?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+$/,
      'A valid base64 media or document data URL is required',
    )
    .max(4 * Math.ceil((8 * 1024 * 1024) / 3) + 160),
});

export const uploadFieldsSchema = z.object({
  title: z.string().trim().min(1).max(120),
  collection: z.string().trim().min(1).max(80),
  clientId: clientIdSchema,
  mimeType: optionalMediaMimeSchema,
});

export const listFilesQuerySchema = z.object({
  since: z.string().datetime({ offset: true }).optional(),
});

export type CreateFileBody = z.infer<typeof createFileSchema>;
export type UploadFieldsBody = z.infer<typeof uploadFieldsSchema>;
export type ListFilesQuery = z.infer<typeof listFilesQuerySchema>;
