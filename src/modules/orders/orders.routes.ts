import { createRoute, z } from '@hono/zod-openapi';
import { requireDevice, requireDeviceRole, requireRole, requireStaff, requireSupervisorPin } from '../../shared/auth-middleware.js';
import { body, dataBody, dataSchema, errors, json, router, staffSecurity, uuidV7 } from '../../shared/http.js';
import { supervisorHeaders } from '../auth/auth.schemas.js';
import type { AuthService } from '../auth/auth.service.js';
import { voidRequest, voidResponse } from './orders.schemas.js';
import type { OrdersService } from './orders.service.js';

export function ordersRoutes(auth: AuthService, service: OrdersService) {
  const app = router();
  const voidItem = createRoute({
    method: 'post', path: '/{id}/items/{itemId}/void', tags: ['Orders'], security: staffSecurity,
    middleware: [requireDevice(auth), requireDeviceRole('POS_HUB', 'POS'), requireStaff(auth),
      requireRole('CASHIER', 'SUPERVISOR', 'OWNER'), requireSupervisorPin(auth)],
    request: { params: z.object({ id: uuidV7, itemId: uuidV7 }), headers: supervisorHeaders, body: body(voidRequest) },
    responses: { ...errors, 200: json(dataSchema(voidResponse), 'Item di-void') },
  });
  return app.openapi(voidItem, async (c) => {
    const { id, itemId } = c.req.valid('param');
    const result = await service.voidItem(c.get('device'), c.get('staff').id, c.get('approvedBy'), id, itemId, c.req.valid('json'));
    return c.json(dataBody(result), 200);
  });
}
