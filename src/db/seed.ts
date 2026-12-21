import { hash } from '@node-rs/argon2';
import { z } from 'zod';
import { loadEnv } from '../config/env.js';
import { pinSchema } from '../modules/auth/auth.schemas.js';
import { hashDeviceToken } from '../modules/auth/auth.service.js';
import { createDb } from './client.js';
import { categories, devices, outlets, outletSettings, products, tables, users } from './schema.js';

const env = loadEnv();
const config = z.object({
  SEED_DEVICE_TOKEN: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
  SEED_CASHIER_PIN: pinSchema,
  SEED_SUPERVISOR_PIN: pinSchema,
}).refine((value) => value.SEED_CASHIER_PIN !== value.SEED_SUPERVISOR_PIN, { message: 'Use different staff PINs' }).parse(process.env);
const id = (suffix: number) => `019b0275-0000-7000-8000-${suffix.toString().padStart(12, '0')}`;
const outletId = id(1);
const deviceId = id(2);
const cashierId = id(3);
const supervisorId = id(4);
const categoryId = id(5);
const [cashierHash, supervisorHash] = await Promise.all([hash(config.SEED_CASHIER_PIN), hash(config.SEED_SUPERVISOR_PIN)]);
const { db, sql } = createDb(env.DATABASE_URL);
try {
  await db.transaction(async (tx) => {
    await tx.insert(outlets).values({ id: outletId, name: env.APP_NAME }).onConflictDoNothing();
    await tx.insert(outletSettings).values({ outletId }).onConflictDoNothing();
    await tx.insert(devices).values({
      id: deviceId, outletId, code: 'A', role: 'POS_HUB', tokenHash: hashDeviceToken(config.SEED_DEVICE_TOKEN),
    }).onConflictDoNothing();
    await tx.insert(users).values([
      { id: cashierId, outletId, name: 'Kasir Demo', role: 'CASHIER', pinHash: cashierHash },
      { id: supervisorId, outletId, name: 'Supervisor Demo', role: 'SUPERVISOR', pinHash: supervisorHash },
    ]).onConflictDoNothing();
    await tx.insert(categories).values({ id: categoryId, outletId, name: 'Minuman' }).onConflictDoNothing();
    await tx.insert(products).values([
      { id: id(6), outletId, categoryId, name: 'Kopi Susu', basePrice: 25000n },
      { id: id(7), outletId, categoryId, name: 'Teh', basePrice: 15000n },
    ]).onConflictDoNothing();
    await tx.insert(tables).values({ id: id(8), outletId, name: 'Meja 01' }).onConflictDoNothing();
  });
  console.log('Seed selesai (data yang sudah ada tidak ditimpa).', { outletId, deviceId, cashierId, supervisorId, productId: id(6) });
} finally {
  await sql.end();
}
