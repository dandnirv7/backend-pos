import { createRoute, z } from '@hono/zod-openapi';
import { requireDevice, requireDeviceRole, requireRole, requireStaff } from '../../shared/auth-middleware.js';
import { dataBody, dataSchema, errors, json, router, staffSecurity } from '../../shared/http.js';
import type { AuthService } from '../auth/auth.service.js';
import type { ReportService } from './reports.service.js';

export function reportRoutes(auth: AuthService, service: ReportService) {
  const app = router();
  const summary = z.object({ count: z.string(), grandTotal: z.string(), serviceCharge: z.string(), pb1Amount: z.string() });
  return app.openapi(createRoute({
    method: 'get', path: '/daily-sales', tags: ['Reports'], security: staffSecurity,
    middleware: [requireDevice(auth), requireDeviceRole('POS_HUB', 'POS'), requireStaff(auth), requireRole('SUPERVISOR', 'OWNER')],
    request: { query: z.object({ businessDate: z.iso.date() }) },
    responses: { ...errors, 200: json(dataSchema(summary), 'Order lunas dan selesai per hari bisnis') },
  }), async (c) => c.json(dataBody(
    await service.dailySales(c.get('device').outletId, c.req.valid('query').businessDate),
  ), 200));
}
