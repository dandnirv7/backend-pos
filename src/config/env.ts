import { z } from 'zod';

export const databaseUrlSchema = z.url({ protocol: /^postgres(ql)?$/ });
const basisPoints = z.coerce.number().int().min(0).max(10_000);
const envSchema = z.object({
  APP_NAME: z.string().trim().min(1).default('POS Backend'),
  DATABASE_URL: databaseUrlSchema,
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  PB1_RATE_BP: basisPoints.default(1000),
  SERVICE_RATE_BP: basisPoints.default(500),
  SERVICE_ON_TAKEAWAY: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  CASH_ROUNDING_UNIT: z.coerce.number().int().min(1).max(100_000).default(100),
  STAFF_JWT_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof envSchema>;
export const loadEnv = (input: NodeJS.ProcessEnv = process.env) => envSchema.parse(input);
