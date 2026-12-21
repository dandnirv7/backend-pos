import { createMiddleware } from 'hono/factory';
import { supervisorHeaders } from '../modules/auth/auth.schemas.js';
import type { AuthService } from '../modules/auth/auth.service.js';
import { ApiError } from './http.js';
import type { AppBindings } from './http.js';

export const requireDevice = (auth: AuthService) => createMiddleware<AppBindings>(async (c, next) => {
  const token = /^Bearer ([A-Za-z0-9_-]{32,128})$/i.exec(c.req.header('Authorization') ?? '')?.[1];
  const device = token ? await auth.deviceFor(token) : undefined;
  if (!device) throw new ApiError(401, 'INVALID_DEVICE', 'Token perangkat tidak valid.');
  c.set('device', device);
  await next();
});

export const requireStaff = (auth: AuthService) => createMiddleware<AppBindings>(async (c, next) => {
  const token = c.req.header('x-staff-token');
  if (!token || token.length > 4096) throw new ApiError(401, 'INVALID_SESSION', 'Sesi staf diperlukan.');
  c.set('staff', await auth.staffFor(c.get('device'), token));
  await next();
});

export const requireRole = (...roles: AppBindings['Variables']['staff']['role'][]) =>
  createMiddleware<AppBindings>(async (c, next) => {
    if (!roles.includes(c.get('staff').role)) throw new ApiError(403, 'ROLE_REQUIRED', 'Peran tidak diizinkan.');
    await next();
  });

export const requireDeviceRole = (...roles: AppBindings['Variables']['device']['role'][]) =>
  createMiddleware<AppBindings>(async (c, next) => {
    if (!roles.includes(c.get('device').role)) throw new ApiError(403, 'DEVICE_ROLE_REQUIRED', 'Perangkat tidak diizinkan.');
    await next();
  });

export const requireSupervisorPin = (auth: AuthService) => createMiddleware<AppBindings>(async (c, next) => {
  const parsed = supervisorHeaders.safeParse({
    'x-supervisor-id': c.req.header('x-supervisor-id'),
    'x-supervisor-pin': c.req.header('x-supervisor-pin'),
  });
  if (!parsed.success) throw new ApiError(403, 'SUPERVISOR_REQUIRED', 'Persetujuan supervisor diperlukan.');
  const supervisor = await auth.supervisorFor(c.get('device'), parsed.data['x-supervisor-id'], parsed.data['x-supervisor-pin']);
  c.set('approvedBy', supervisor.id);
  await next();
});
