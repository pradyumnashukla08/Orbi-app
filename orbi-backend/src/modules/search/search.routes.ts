import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { searchRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import { search } from './search.controller.js';

export const searchRoutes = Router();

searchRoutes.get('/', authenticate, searchRateLimiter, search);
