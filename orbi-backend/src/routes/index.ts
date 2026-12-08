import { Router } from 'express';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { healthRoutes } from '../modules/health/health.routes.js';
import { fileRoutes } from '../modules/file/file.routes.js';
import { searchRoutes } from '../modules/search/search.routes.js';

export const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
// `/files` is the new canonical route; `/images` stays as an alias for existing clients.
router.use('/files', fileRoutes);
router.use('/images', fileRoutes);
router.use('/search', searchRoutes);
