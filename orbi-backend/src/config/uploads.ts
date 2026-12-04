import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export const uploadsRoot = path.resolve(configDir, '..', '..', 'uploads');
export const imagesDir = path.join(uploadsRoot, 'images');

mkdirSync(imagesDir, { recursive: true });
