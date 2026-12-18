import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { assistantRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import {
  askAssistant,
  uploadAssistantAudio,
  voiceAssistant,
} from './assistant.controller.js';

export const assistantRoutes = Router();

assistantRoutes.post('/ask', authenticate, assistantRateLimiter, askAssistant);
assistantRoutes.post(
  '/voice',
  authenticate,
  assistantRateLimiter,
  uploadAssistantAudio,
  voiceAssistant,
);
