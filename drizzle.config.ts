import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';
import { databaseUrlSchema } from './src/config/env.js';

if (existsSync('.env')) process.loadEnvFile();
const url = databaseUrlSchema.optional().parse(process.env.DATABASE_URL);
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  ...(url ? { dbCredentials: { url } } : {}),
});
