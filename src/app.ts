import { Scalar } from '@scalar/hono-api-reference';
import { bodyLimit } from 'hono/body-limit';
import type { Env } from './config/env.js';
import type { Db } from './db/client.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { authService } from './modules/auth/auth.service.js';
import { catalogRoutes } from './modules/catalog/catalog.routes.js';
import { catalogService } from './modules/catalog/catalog.service.js';
import { ordersRoutes } from './modules/orders/orders.routes.js';
import { ordersService } from './modules/orders/orders.service.js';
import { paymentRoutes } from './modules/payments/payments.routes.js';
import { paymentService } from './modules/payments/payments.service.js';
import { realtimeRoutes } from './modules/realtime/realtime.routes.js';
import type { Realtime } from './modules/realtime/realtime.service.js';
import { reportRoutes } from './modules/reports/reports.routes.js';
import { reportService } from './modules/reports/reports.service.js';
import { syncRoutes } from './modules/sync/sync.routes.js';
import { syncService } from './modules/sync/sync.service.js';
import { tableRoutes } from './modules/tables/tables.routes.js';
import { tableService } from './modules/tables/tables.service.js';
import { errorBody, handleError, router } from './shared/http.js';

export function createApp({ db, env, realtime }: { db: Db; env: Env; realtime: Realtime }) {
  const app = router();
  const auth = authService(db, env.STAFF_JWT_SECRET);
  const orders = ordersService(db, env);
  app.onError(handleError);
  app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Rute tidak ditemukan.'), 404));
  app.use('/v1/*', bodyLimit({
    maxSize: 2 * 1024 * 1024,
    onError: (c) => c.json(errorBody('PAYLOAD_TOO_LARGE', 'Ukuran permintaan maksimal 2 MiB.'), 413),
  }));
  app.openAPIRegistry.registerComponent('securitySchemes', 'DeviceToken', { type: 'http', scheme: 'bearer' });
  app.openAPIRegistry.registerComponent('securitySchemes', 'StaffToken', { type: 'apiKey', in: 'header', name: 'x-staff-token' });
  app.route('/v1/auth', authRoutes(auth));
  app.route('/v1/catalog', catalogRoutes(auth, catalogService(db)));
  app.route('/v1/orders', ordersRoutes(auth, orders));
  app.route('/v1/payments', paymentRoutes(auth, paymentService(db)));
  app.route('/v1/tables', tableRoutes(auth, tableService(db)));
  app.route('/v1/sync', syncRoutes(auth, syncService(db, orders)));
  app.route('/v1/reports', reportRoutes(auth, reportService(db)));
  app.route('/v1/realtime', realtimeRoutes(auth, realtime));
  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.doc('/doc', { openapi: '3.0.3', info: { title: env.APP_NAME, version: '0.1.0' } });
  app.get('/reference', Scalar({ url: '/doc', pageTitle: env.APP_NAME }));
  return app;
}
