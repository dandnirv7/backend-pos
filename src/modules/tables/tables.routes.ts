import { createRoute, z } from '@hono/zod-openapi';
import { createSelectSchema } from 'drizzle-zod';
import type { Db } from '../../db/client.js';
import { tables } from '../../db/schema.js';
import { requireDevice } from '../../shared/auth-middleware.js';
import { dataBody, dataSchema, deviceSecurity, errors, json, router } from '../../shared/http.js';
import type { AuthService } from '../auth/auth.service.js';
import { activeTables } from './tables.repository.js';

export function tableRoutes(auth: AuthService, db: Db) {
  const app = router();
  const table = createSelectSchema(tables).pick({ id: true, name: true });
  return app.openapi(createRoute({
    method: 'get', path: '/', tags: ['Tables'], security: deviceSecurity, middleware: [requireDevice(auth)],
    responses: { ...errors, 200: json(dataSchema(z.array(table)), 'Meja aktif') },
  }), async (c) => c.json(dataBody(await activeTables(db, c.get('device').outletId)), 200));
}
