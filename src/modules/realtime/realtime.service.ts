import { EventEmitter } from 'node:events';
import type { createDb } from '../../db/client.js';
import { markDispatched, outboxChannel, pendingEvents } from './realtime.repository.js';

type OutboxRow = Awaited<ReturnType<typeof pendingEvents>>[number];
type Subscriber = (event: OutboxRow) => void;

export function createRealtime() {
  const bus = new EventEmitter().setMaxListeners(0);
  return {
    subscribe(outletId: string, subscriber: Subscriber) {
      bus.on(outletId, subscriber);
      return () => { bus.off(outletId, subscriber); };
    },
    publish(event: OutboxRow) {
      bus.emit(event.outletId, event);
    },
  };
}

export type Realtime = ReturnType<typeof createRealtime>;

export function startDispatcher({ db, sql }: ReturnType<typeof createDb>, realtime: Realtime, intervalMs = 2_000) {
  let stopped = false;
  let running: Promise<void> | undefined;
  let requested = false;
  const kick = () => {
    if (stopped) return;
    requested = true;
    if (running) return;
    running = (async () => {
      while (requested && !stopped) {
        requested = false;
        const count = await db.transaction(async (tx) => {
          const rows = await pendingEvents(tx);
          for (const event of rows) {
            realtime.publish(event);
            await markDispatched(tx, event.id);
          }
          return rows.length;
        });
        requested ||= count === 50;
      }
    })().catch(() => { console.error('Failed to dispatch outbox; polling will retry.'); })
      .finally(() => { running = undefined; });
  };
  const subscription = sql.listen(outboxChannel, kick, kick).catch(() => {
    console.error('LISTEN unavailable; using outbox polling.');
    return undefined;
  });
  const timer = setInterval(kick, intervalMs);
  kick();
  return {
    ready: subscription,
    async stop() {
      stopped = true;
      clearInterval(timer);
      await running;
      await (await subscription)?.unlisten();
    },
  };
}
