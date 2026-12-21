import { createRoute } from '@hono/zod-openapi';
import { requireDevice, requireDeviceRole } from '../../shared/auth-middleware.js';
import { body, dataBody, dataSchema, deviceSecurity, errors, json, router } from '../../shared/http.js';
import { idempotencyHeaders } from '../../shared/idempotency.js';
import type { AuthService } from '../auth/auth.service.js';
import { syncPush, syncResult } from './sync.schemas.js';
import type { SyncService } from './sync.service.js';

export function syncRoutes(auth: AuthService, service: SyncService) {
  const app = router();
  const push = createRoute({
    method: 'post', path: '/push', tags: ['Sync'], security: deviceSecurity,
    middleware: [requireDevice(auth), requireDeviceRole('POS_HUB', 'POS')],
    request: { headers: idempotencyHeaders, body: body(syncPush) },
    responses: { ...errors, 200: json(dataSchema(syncResult), 'Hasil per mutasi') },
  });
  return app.openapi(push, async (c) => {
    const key = c.req.valid('header')['x-idempotency-key'];
    return c.json(dataBody(await service.push(c.get('device'), key, c.req.valid('json'))), 200);
  });
}
