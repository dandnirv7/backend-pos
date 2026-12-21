import { hash } from '@node-rs/argon2';
import { serve } from '@hono/node-server';
import { eq } from 'drizzle-orm';
import { randomBytes, randomInt } from 'node:crypto';
import { once } from 'node:events';
import { v7 } from 'uuid';
import { expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { createDb } from '../../db/client.js';
import {
  auditLogs, categories, changeLog, devices, idempotencyKeys, orderItems, orders, outlets,
  outboxEvents, payments, pinAttempts, products, syncMutations, tables, users,
} from '../../db/schema.js';
import { hashDeviceToken } from '../auth/auth.service.js';
import { writeOrderEvent } from '../realtime/realtime.repository.js';
import { createRealtime, startDispatcher } from '../realtime/realtime.service.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
it.skipIf(!databaseUrl)('deduplicates concurrent push, dispatches only committed events, and audits an authorized void', async () => {
  const env = loadEnv({ DATABASE_URL: databaseUrl, STAFF_JWT_SECRET: randomBytes(32).toString('hex') });
  const connection = createDb(env.DATABASE_URL);
  const { db, sql } = connection;
  const [outletId, deviceId, cashierId, supervisorId, categoryId, productId, orderId, itemId] = Array.from({ length: 8 }, () => v7());
  const deviceToken = randomBytes(32).toString('hex');
  const pin = () => randomInt(10_000, 100_000).toString();
  const cashierPin = pin();
  const supervisorPin = pin();
  const wrongPin = supervisorPin === '10000' ? '10001' : '10000';
  const realtime = createRealtime();
  const app = createApp({ db, env, realtime });
  const dispatcher = startDispatcher(connection, realtime, 60_000);
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 });
  const abort = new AbortController();
  const deadline = setTimeout(() => abort.abort(), 10_000);

  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing HTTP listener address');
    const requestHttp = (path: string, init?: RequestInit) =>
      fetch(`http://127.0.0.1:${address.port}${path}`, { ...init, signal: abort.signal });
    expect(await dispatcher.ready).toBeDefined();
    const [cashierHash, supervisorHash] = await Promise.all([hash(cashierPin), hash(supervisorPin)]);
    await db.transaction(async (tx) => {
      await tx.insert(outlets).values({ id: outletId, name: 'Test outlet' });
      await tx.insert(devices).values({ id: deviceId, outletId, code: 'A', role: 'POS_HUB', tokenHash: hashDeviceToken(deviceToken) });
      await tx.insert(users).values([
        { id: cashierId, outletId, role: 'CASHIER', name: 'Cashier', pinHash: cashierHash },
        { id: supervisorId, outletId, role: 'SUPERVISOR', name: 'Supervisor', pinHash: supervisorHash },
      ]);
      await tx.insert(categories).values({ id: categoryId, outletId, name: 'Menu' });
      await tx.insert(products).values({ id: productId, outletId, categoryId, name: 'Kopi', basePrice: 25_000n });
    });
    const auth = { authorization: `Bearer ${deviceToken}` };
    const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
      requestHttp(path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json', ...headers },
        body: JSON.stringify(data) });

    const sse = await requestHttp('/v1/realtime/stream', { headers: auth });
    expect(sse.status).toBe(200);
    const reader = sse.body?.pipeThrough(new TextDecoderStream()).getReader();
    if (!reader) throw new Error('Missing SSE body');
    expect((await reader.read()).value).toContain('event: ready');
    const next = reader.read();
    await expect(db.transaction(async (tx) => {
      await writeOrderEvent(tx, { outletId, deviceId, orderId, topic: 'order.rolled_back', payload: {} });
      expect(await Promise.race([next.then(() => 'event'), new Promise((resolve) => setTimeout(() => resolve('quiet'), 75))]))
        .toBe('quiet');
      throw new Error('intentional rollback');
    })).rejects.toThrow('intentional rollback');
    expect(await db.select().from(outboxEvents).where(eq(outboxEvents.outletId, outletId))).toHaveLength(0);

    const mutationId = v7();
    const request = { deviceId, mutations: [{ mutationId, type: 'order.upsert', createdAt: new Date().toISOString(),
      payload: {
        order: { id: orderId, orderNumber: 'A-261221-0001', businessDate: '2026-12-21', queueNumber: 'A1',
          type: 'DINE_IN', status: 'OPEN', version: 1 },
        items: [{ id: itemId, productId, productName: 'Kopi', station: 'BARISTA', unitPrice: '25000', qty: 1, status: 'SENT' }],
      },
    }] };
    const push = (key: string, payload = request) => post('/v1/sync/push', payload, { 'x-idempotency-key': key });
    const key = v7();
    const results = await Promise.all([push(key), push(key)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const applied = { success: true, data: { results: [{ mutationId, status: 'APPLIED', error: null }] } };
    expect(await Promise.all(results.map((r) => r.json()))).toEqual([applied, applied]);
    expect(await (await push(v7())).json()).toMatchObject({ data: { results: [{ status: 'DUPLICATE' }] } });
    expect((await push(key, { ...request, mutations: [{ ...request.mutations[0], mutationId: v7() }] })).status).toBe(409);
    expect((await push('not-uuidv7')).status).toBe(400);
    expect((await next).value).toContain('event: order.upserted');
    const [saved] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(saved.grandTotal).toBe(28_875n);
    expect(await db.select().from(outboxEvents).where(eq(outboxEvents.outletId, outletId))).toHaveLength(1);
    const stale = { ...request, mutations: [{ ...request.mutations[0], mutationId: v7() }] };
    expect(await (await push(v7(), stale)).json()).toMatchObject({ data: { results: [{ status: 'DUPLICATE' }] } });

    const login = await post('/v1/auth/login', { userId: cashierId, pin: cashierPin });
    expect(login.status).toBe(200);
    const { data } = await login.json() as { data: { token: string } };
    const voidPath = `/v1/orders/${orderId}/items/${itemId}/void`;
    const attemptVoid = (headers: Record<string, string>) =>
      post(voidPath, { reason: 'Gelas pecah', stockAction: 'WASTE' }, { 'x-staff-token': data.token, ...headers });
    expect((await attemptVoid({})).status).toBe(403);
    expect((await attemptVoid({ 'x-supervisor-id': supervisorId, 'x-supervisor-pin': wrongPin })).status).toBe(401);
    expect((await attemptVoid({ 'x-supervisor-id': supervisorId, 'x-supervisor-pin': supervisorPin })).status).toBe(200);
    expect((await reader.read()).value).toContain('event: order.item_voided');
    const [audit] = await db.select().from(auditLogs).where(eq(auditLogs.outletId, outletId));
    expect(audit).toMatchObject({ userId: cashierId, approvedBy: supervisorId, entityId: itemId, data: { stockAction: 'WASTE' } });
    expect(await (await requestHttp('/doc')).json()).toMatchObject({ paths: { '/v1/sync/push': {}, '/v1/realtime/stream': {} } });
    expect((await requestHttp('/reference')).status).toBe(200);
  } finally {
    clearTimeout(deadline);
    abort.abort();
    server.close();
    if ('closeAllConnections' in server) server.closeAllConnections();
    await dispatcher.stop();
    await db.transaction(async (tx) => {
      await tx.delete(auditLogs).where(eq(auditLogs.outletId, outletId));
      await tx.delete(changeLog).where(eq(changeLog.outletId, outletId));
      await tx.delete(outboxEvents).where(eq(outboxEvents.outletId, outletId));
      await tx.delete(orderItems).where(eq(orderItems.orderId, orderId));
      await tx.delete(orders).where(eq(orders.outletId, outletId));
      await tx.delete(syncMutations).where(eq(syncMutations.deviceId, deviceId));
      await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.deviceId, deviceId));
      await tx.delete(pinAttempts).where(eq(pinAttempts.outletId, outletId));
      await tx.delete(products).where(eq(products.outletId, outletId));
      await tx.delete(categories).where(eq(categories.outletId, outletId));
      await tx.delete(users).where(eq(users.outletId, outletId));
      await tx.delete(devices).where(eq(devices.outletId, outletId));
      await tx.delete(outlets).where(eq(outlets.id, outletId));
    });
    await sql.end();
  }
}, 15_000);

it.skipIf(!databaseUrl)('serves tables, payments and daily sales through the same HTTP contracts', async () => {
  const env = loadEnv({ DATABASE_URL: databaseUrl, STAFF_JWT_SECRET: randomBytes(32).toString('hex') });
  const { db, sql } = createDb(env.DATABASE_URL);
  const [outletId, deviceId, supervisorId, orderId, paymentId, tableId] = Array.from({ length: 6 }, () => v7());
  const token = randomBytes(32).toString('hex');
  const pin = randomInt(10_000, 100_000).toString();
  const businessDate = '2026-12-21';
  const app = createApp({ db, env, realtime: createRealtime() });
  const auth = { authorization: `Bearer ${token}` };
  try {
    const pinHash = await hash(pin);
    await db.transaction(async (tx) => {
      await tx.insert(outlets).values({ id: outletId, name: 'Test outlet' });
      await tx.insert(devices).values({ id: deviceId, outletId, code: 'A', role: 'POS_HUB', tokenHash: hashDeviceToken(token) });
      await tx.insert(users).values({ id: supervisorId, outletId, role: 'SUPERVISOR', name: 'Supervisor', pinHash });
      await tx.insert(tables).values([{ id: tableId, outletId, name: 'Meja 01' }, { id: v7(), outletId, name: 'Inactive', active: false }]);
      await tx.insert(orders).values({
        id: orderId, outletId, deviceId, orderNumber: 'A-261221-0001', businessDate, type: 'DINE_IN',
        status: 'COMPLETED', paymentStatus: 'PAID', version: 1, serviceOnTakeaway: false,
        grandTotal: 28_875n, serviceCharge: 1_250n, pb1Amount: 2_625n, serviceRateBp: 500, pb1RateBp: 1_000,
      });
      await tx.insert(payments).values({ id: paymentId, orderId, state: 'SETTLED', method: 'CASH',
        amount: 28_875n, roundingAmount: -75n });
    });
    const login = await app.request('/v1/auth/login', { method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ userId: supervisorId, pin }) });
    expect(login.status).toBe(200);
    const { data } = await login.json() as { data: { token: string } };
    const staff = { ...auth, 'x-staff-token': data.token };
    const cases = [
      ['/v1/tables', auth, [{ id: tableId, name: 'Meja 01' }]],
      [`/v1/payments/orders/${orderId}`, staff, [{ id: paymentId, state: 'SETTLED', method: 'CASH', amount: '28875', roundingAmount: '-75' }]],
      [`/v1/reports/daily-sales?businessDate=${businessDate}`, staff, { count: '1', grandTotal: '28875', serviceCharge: '1250', pb1Amount: '2625' }],
    ] as const;
    for (const [path, headers, expected] of cases) {
      const response = await app.request(path, { headers });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, data: expected });
    }
  } finally {
    await db.transaction(async (tx) => {
      await tx.delete(payments).where(eq(payments.orderId, orderId));
      await tx.delete(orders).where(eq(orders.id, orderId));
      await tx.delete(tables).where(eq(tables.outletId, outletId));
      await tx.delete(pinAttempts).where(eq(pinAttempts.outletId, outletId));
      await tx.delete(users).where(eq(users.outletId, outletId));
      await tx.delete(devices).where(eq(devices.outletId, outletId));
      await tx.delete(outlets).where(eq(outlets.id, outletId));
    });
    await sql.end();
  }
}, 15_000);
