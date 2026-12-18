import { z } from 'zod';

export const askAssistantSchema = z.object({
  query: z.string().trim().min(1, 'Please ask a question or say a command').max(400),
});

export type AskAssistantBody = z.infer<typeof askAssistantSchema>;
