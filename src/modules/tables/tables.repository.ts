import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { tables } from '../../db/schema.js';

export const activeTables = (db: Db, outletId: string) => db.select({ id: tables.id, name: tables.name })
  .from(tables).where(and(eq(tables.outletId, outletId), eq(tables.active, true))).orderBy(asc(tables.name)).limit(500);
