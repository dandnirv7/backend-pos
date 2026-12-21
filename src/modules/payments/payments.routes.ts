import { createRoute, z } from '@hono/zod-openapi';
import { createSelectSchema } from 'drizzle-zod';
import { payments } from '../../db/schema.js';
import { requireDevice, requireDeviceRole, requireRole, requireStaff } from '../../shared/auth-middleware.js';
import { dataBody, dataSchema, errors, json, router, staffSecurity, uuidV7 } from '../../shared/http.js';
import type { AuthService } from '../auth/auth.service.js';
import type { PaymentService } from './payments.service.js';

export function paymentRoutes(auth: AuthService, service: PaymentService) {
  const app = router();
  const payment = createSelectSchema(payments, { amount: z.string(), roundingAmount: z.string() })
    .pick({ id: true, method: true, state: true, amount: true, roundingAmount: true });
  return app.openapi(createRoute({
    method: 'get', path: '/orders/{orderId}', tags: ['Payments'], security: staffSecurity,
    middleware: [requireDevice(auth), requireDeviceRole('POS_HUB', 'POS'), requireStaff(auth), requireRole('CASHIER', 'SUPERVISOR', 'OWNER')],
    request: { params: z.object({ orderId: uuidV7 }) },
    responses: { ...errors, 200: json(dataSchema(z.array(payment)), 'Ringkasan pembayaran pesanan') },
  }), async (c) => c.json(dataBody(
    await service.listOrderPayments(c.get('device').outletId, c.req.valid('param').orderId),
  ), 200));
}
