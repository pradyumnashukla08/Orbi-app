import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalEmail = z.preprocess(
  emptyToUndefined,
  z.string().trim().pipe(z.email('Must be a valid email address')).optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    CORS_ORIGIN: z.string().default('*'),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    HASH_SECRET: z.string().min(32, 'HASH_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(604800),
    OTP_EXPIRES_IN_MINUTES: z.coerce.number().int().positive().default(10),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(8).max(15).default(10),
    RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    SMTP_HOST: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.enum(['true', 'false']).default('false'),
    SMTP_USER: optionalEmail,
    SMTP_PASS: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .transform((value) => value.replace(/\s/g, ''))
        .optional(),
    ),
    MAIL_FROM: optionalEmail,
    MAIL_FROM_NAME: z.preprocess(emptyToUndefined, z.string().trim().default('ORBI')),
    GOOGLE_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024),
    AI_PROVIDER: z.enum(['gemini', 'local']).default('gemini'),
    GOOGLE_GENAI_API_KEY: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    GEMINI_EXTRACT_MODEL: z.string().trim().default('gemini-3.5-flash-lite'),
    GEMINI_EMBEDDING_MODEL: z.string().trim().default('gemini-embedding-2'),
    GEMINI_EMBEDDING_DIM: z.coerce.number().int().positive().default(1536),
    ATLAS_VECTOR_INDEX: z.string().trim().default('file_vector_index'),
    VECTOR_SEARCH_ENABLED: z.enum(['true', 'false']).default('true'),
    PROCESSING_WORKER_ENABLED: z.enum(['true', 'false']).default('true'),
    PROCESSING_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
    PROCESSING_BATCH_SIZE: z.coerce.number().int().positive().max(50).default(5),
    QUEUE_NAME: z.string().trim().default('orbi-extract'),
    QUEUE_CONCURRENCY: z.coerce.number().int().positive().max(50).default(5),
    QUEUE_RETRY_MAX: z.coerce.number().int().min(0).max(10).default(3),
    REDIS_URL: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    REDIS_ENABLED: z.enum(['true', 'false']).default('true'),
    SEARCH_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    UPLOAD_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
    WORKER_ENABLED: z.enum(['true', 'false']).default('true'),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASS)) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_USER'],
        message: 'SMTP_USER and SMTP_PASS must be set together',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('[env] Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

export const allowedOrigins =
  env.CORS_ORIGIN === '*'
    ? true
    : env.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
