import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export const uploadsRoot = path.resolve(process.env.UPLOADS_DIR || path.join(configDir, '..', '..', 'uploads'));
// Keep the legacy `images` directory name so previously stored uploads remain readable.
export const filesDir = path.join(uploadsRoot, 'images');

mkdirSync(filesDir, { recursive: true });
