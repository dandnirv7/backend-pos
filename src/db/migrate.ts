import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { databaseUrlSchema } from '../config/env.js';
import { createDb } from './client.js';

const { db, sql } = createDb(databaseUrlSchema.parse(process.env.DATABASE_URL));
try {
  await migrate(db, { migrationsFolder: 'src/db/migrations' });
} finally {
  await sql.end();
}
