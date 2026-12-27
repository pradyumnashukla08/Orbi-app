import { z } from 'zod';

export const askAssistantSchema = z.object({
  query: z.string().trim().min(1, 'Please ask a question or say a command').max(400),
  collections: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
});

export type AskAssistantBody = z.infer<typeof askAssistantSchema>;
