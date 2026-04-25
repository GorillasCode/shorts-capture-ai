import { parseEnv, z } from '@shorts-capture/config';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().default(3001),
  API_HOST: z.string().default('0.0.0.0'),

  MONGO_URI: z.string().url(),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_BASE_PATH: z.string().default('./storage'),
  // Public URL the API is reachable at — used to construct file URLs in local mode
  API_PUBLIC_URL: z.string().default('http://localhost:3001'),

  /** Comma-separated browser origins for CORS when NODE_ENV=production (e.g. http://localhost:5173). */
  CORS_ORIGIN: z.string().optional(),

  /**
   * When true, POST /auth/dev-login is allowed even if NODE_ENV=production.
   * Use only for trusted local / demo environments (e.g. docker-compose).
   */
  DEV_LOGIN_ENABLED: z.coerce.boolean().default(false),

  // S3 — only required when STORAGE_DRIVER=s3
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  // Dev auth token — accepted as a Bearer token in development
  DEV_AUTH_TOKEN: z.string().default('dev-secret-token-change-me'),
});

/** Runtime output after defaults — all fields required where Zod applies defaults */
export type AppConfig = z.output<typeof envSchema>;

// Parse once at module load — crashes the process on invalid config
export const config = parseEnv(envSchema);
