import type { Db } from '../../db/client.js';
import { activeTables } from './tables.repository.js';

export const tableService = (db: Db) => ({
  listActiveTables: (outletId: string) => activeTables(db, outletId),
});

export type TableService = ReturnType<typeof tableService>;
