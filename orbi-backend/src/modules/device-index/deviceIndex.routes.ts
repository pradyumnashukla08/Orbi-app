import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { deviceSyncRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import {
  listIndex,
  removeIndexEntry,
  syncIndex,
} from './deviceIndex.controller.js';

export const deviceIndexRoutes = Router();

deviceIndexRoutes.get('/', authenticate, listIndex);
deviceIndexRoutes.post('/sync', authenticate, deviceSyncRateLimiter, syncIndex);
deviceIndexRoutes.delete('/:deviceFileId', authenticate, removeIndexEntry);
