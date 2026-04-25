import { z, type ZodTypeAny } from 'zod';

/**
 * Parses and validates environment variables against a Zod schema.
 * Throws on missing or invalid values so the app fails loudly at startup.
 */
export function parseEnv<S extends ZodTypeAny>(
  schema: S,
  env: NodeJS.ProcessEnv = process.env,
): z.output<S> {
  const result = schema.safeParse(env);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(`Environment validation failed:\n${formatted}`);
  }

  return result.data;
}

export { z };
