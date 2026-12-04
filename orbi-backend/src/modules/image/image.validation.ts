import { z } from 'zod';

export const createImageSchema = z.object({
  title: z.string().trim().min(1).max(120),
  collection: z.string().trim().min(1).max(80),
  mimeType: z
    .string()
    .max(128)
    .regex(
      /^(?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+$/,
      'A valid media or document MIME type is required',
    ),
  dataUrl: z
    .string()
    .regex(
      /^data:(?:image|audio|video|application|text)\/[A-Za-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+$/,
      'A valid base64 media or document data URL is required',
    )
    .max(4 * Math.ceil(8 * 1024 * 1024 / 3) + 160),
});

export type CreateImageBody = z.infer<typeof createImageSchema>;
