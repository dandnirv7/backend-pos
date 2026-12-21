import { createRoute } from '@hono/zod-openapi';
import { requireDevice, requireDeviceRole } from '../../shared/auth-middleware.js';
import { body, dataBody, dataSchema, deviceSecurity, errors, json, router } from '../../shared/http.js';
import { pinLogin, staffSession } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export function authRoutes(service: AuthService) {
  const app = router();
  const login = createRoute({
    method: 'post', path: '/login', tags: ['Auth'], security: deviceSecurity,
    middleware: [requireDevice(service), requireDeviceRole('POS_HUB', 'POS')],
    request: { body: body(pinLogin) },
    responses: { ...errors, 200: json(dataSchema(staffSession), 'Sesi staf') },
  });
  return app.openapi(login, async (c) => {
    const { userId, pin } = c.req.valid('json');
    return c.json(dataBody(await service.login(c.get('device'), userId, pin)), 200);
  });
}
