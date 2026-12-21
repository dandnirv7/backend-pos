import { createRoute, z } from '@hono/zod-openapi';
import { requireDevice, requireDeviceRole, requireRole, requireStaff } from '../../shared/auth-middleware.js';
import { body, dataBody, dataSchema, deviceSecurity, errors, json, router, staffSecurity, uuidV7 } from '../../shared/http.js';
import type { AuthService } from '../auth/auth.service.js';
import { category, createCategory, createProduct, patchProduct, product } from './catalog.schemas.js';
import type { CatalogService } from './catalog.service.js';

export function catalogRoutes(auth: AuthService, service: CatalogService) {
  const app = router();
  const read = { tags: ['Catalog'], security: deviceSecurity, middleware: [requireDevice(auth)] };
  const write = { tags: ['Catalog'], security: staffSecurity, middleware: [
    requireDevice(auth), requireDeviceRole('POS_HUB', 'POS'), requireStaff(auth), requireRole('OWNER', 'SUPERVISOR'),
  ] };
  app.openapi(createRoute({
    ...read, method: 'get', path: '/categories', responses: { ...errors, 200: json(dataSchema(z.array(category)), 'Kategori') },
  }), async (c) => c.json(dataBody(await service.categories(c.get('device').outletId)), 200));
  app.openapi(createRoute({
    ...read, method: 'get', path: '/products', responses: { ...errors, 200: json(dataSchema(z.array(product)), 'Produk') },
  }), async (c) => c.json(dataBody(await service.products(c.get('device').outletId)), 200));
  app.openapi(createRoute({
    ...write, method: 'post', path: '/categories', request: { body: body(createCategory) },
    responses: { ...errors, 201: json(dataSchema(category), 'Kategori dibuat') },
  }), async (c) => c.json(dataBody(await service.addCategory(c.get('device').outletId, c.req.valid('json').name)), 201));
  app.openapi(createRoute({
    ...write, method: 'post', path: '/products', request: { body: body(createProduct) },
    responses: { ...errors, 201: json(dataSchema(product), 'Produk dibuat') },
  }), async (c) => c.json(dataBody(await service.addProduct(c.get('device').outletId, c.req.valid('json'))), 201));
  app.openapi(createRoute({
    ...write, method: 'patch', path: '/products/{id}', request: { params: z.object({ id: uuidV7 }), body: body(patchProduct) },
    responses: { ...errors, 200: json(dataSchema(product), 'Produk diperbarui; active=false menonaktifkan produk') },
  }), async (c) => c.json(dataBody(await service.updateProduct(c.get('device').outletId,
    c.req.valid('param').id, c.req.valid('json'))), 200));
  return app;
}
