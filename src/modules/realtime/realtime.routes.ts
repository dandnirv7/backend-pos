import { createRoute, z } from '@hono/zod-openapi';
import { streamSSE } from 'hono/streaming';
import type { AuthService } from '../auth/auth.service.js';
import { requireDevice } from '../../shared/auth-middleware.js';
import { deviceSecurity, errors, router } from '../../shared/http.js';
import type { Realtime } from './realtime.service.js';

export function realtimeRoutes(auth: AuthService, realtime: Realtime) {
  const app = router();
  const stream = createRoute({
    method: 'get', path: '/stream', tags: ['Realtime'], security: deviceSecurity,
    middleware: [requireDevice(auth)],
    responses: { ...errors, 200: { description: 'Notifikasi SSE per outlet (bukan replay log)',
      content: { 'text/event-stream': { schema: z.string() } } } },
  });
  return app.openapi(stream, (c) => streamSSE(c, async (client) => {
    let pending = 0;
    let writes = Promise.resolve();
    const send = (frame: Parameters<typeof client.writeSSE>[0]) => {
      if (client.aborted) return;
      if (pending >= 50) { client.abort(); return; }
      pending++;
      writes = writes.then(() => client.writeSSE(frame)).catch(() => { client.abort(); })
        .finally(() => { pending--; });
    };
    const remove = realtime.subscribe(c.get('device').outletId, (event) => {
      send({ id: event.id.toString(), event: event.topic, data: JSON.stringify(event.payload) });
    });
    await new Promise<void>((resolve) => {
      const heartbeat = setInterval(() => send({ event: 'heartbeat', data: '' }), 15_000);
      const close = () => { clearInterval(heartbeat); remove(); resolve(); };
      client.onAbort(close);
      if (client.aborted) close();
      else send({ event: 'ready', data: '{}' });
    });
  }));
}
