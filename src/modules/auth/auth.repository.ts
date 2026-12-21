import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { devices, pinAttempts, users } from '../../db/schema.js';

export async function findDevice(db: Db, tokenHash: string) {
  const [row] = await db.select({
    id: devices.id, outletId: devices.outletId, code: devices.code, role: devices.role, active: devices.active,
  }).from(devices).where(and(eq(devices.tokenHash, tokenHash), eq(devices.active, true))).limit(1);
  return row;
}

export async function findStaff(db: Db, outletId: string, id: string) {
  const [row] = await db.select().from(users)
    .where(and(eq(users.outletId, outletId), eq(users.id, id), eq(users.active, true))).limit(1);
  return row;
}

export async function reservePinAttempt(db: Db, outletId: string, userId: string) {
  const reset = sql`now() + interval '5 minutes'`;
  const expired = sql`${pinAttempts.resetsAt} <= now()`;
  const [row] = await db.insert(pinAttempts).values({ outletId, userId, count: 1, resetsAt: reset })
    .onConflictDoUpdate({
      target: [pinAttempts.outletId, pinAttempts.userId],
      set: {
        count: sql`case when ${expired} then 1 else ${pinAttempts.count} + 1 end`,
        resetsAt: sql`case when ${expired} then ${reset} else ${pinAttempts.resetsAt} end`,
      },
      setWhere: sql`${expired} or ${pinAttempts.count} < 8`,
    }).returning({ count: pinAttempts.count });
  return !!row;
}
