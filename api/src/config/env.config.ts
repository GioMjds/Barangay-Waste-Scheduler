import z from 'zod';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  CORS_ORIGIN: z.url(),
  JWT_SECRET: z.string().min(32),
  DATABASE_URL: z.url(),
  E2E_DATABASE_URL: z.url(),
  DATABASE_URL_POOLED: z.url(),
  NEON_BRANCH: z.string().min(1),
  NEON_BRANCH_ID: z.string().min(1),
  NEON_REALTIME_URL: z.url(),
  NEON_REALTIME_SECRET: z.string().min(1),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_ENDPOINT_URL_S3: z.url(),
  AWS_REGION: z.string().min(1),
  NEON_FUNCTION_HOST_SUFFIX: z.string().min(1),
  VAPID_SUBJECT: z.url(),
  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }

  return result.data;
}
