import type { Db } from '../../db/client.js';
import { paidDailyTotals } from './reports.repository.js';

export const reportService = (db: Db) => ({
  dailySales: (outletId: string, businessDate: string) => paidDailyTotals(db, outletId, businessDate),
});

export type ReportService = ReturnType<typeof reportService>;
