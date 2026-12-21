import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { devices, users } from '../db/schema.js';

export type AppBindings = {
  Variables: {
    device: Omit<typeof devices.$inferSelect, 'tokenHash'>;
    staff: Omit<typeof users.$inferSelect, 'pinHash'>;
    approvedBy: string;
  };
};

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 429;
export class ApiError extends Error {
  constructor(readonly status: ErrorStatus, readonly code: string, message: string) {
    super(message);
  }
}

export const errorSchema = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string() }),
});
export const errorBody = (code: string, message: string) => ({ success: false as const, error: { code, message } });
export const dataSchema = <T extends z.ZodType>(schema: T) => z.object({ success: z.literal(true), data: schema });
export const dataBody = <T>(data: T) => ({ success: true as const, data });
export const json = <T extends z.ZodType>(schema: T, description: string) =>
  ({ description, content: { 'application/json': { schema } } });
export const body = <T extends z.ZodType>(schema: T) =>
  ({ required: true as const, content: { 'application/json': { schema } } });
export const errors = {
  400: json(errorSchema, 'Invalid input'),
  401: json(errorSchema, 'Authentication required'),
  403: json(errorSchema, 'Not permitted'),
  404: json(errorSchema, 'Not found'),
  409: json(errorSchema, 'Conflict'),
  422: json(errorSchema, 'Invalid operation'),
  429: json(errorSchema, 'Too many attempts'),
};
export const deviceSecurity = [{ DeviceToken: [] }];
export const staffSecurity = [{ DeviceToken: [], StaffToken: [] }];

export const router = () => new OpenAPIHono<AppBindings>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json(errorBody('INVALID_INPUT', 'Periksa format permintaan.'), 400);
  },
});
export const handleError = (err: Error, c: Context<AppBindings>) => {
  if (err instanceof ApiError) return c.json(errorBody(err.code, err.message), err.status);
  if ('status' in err && err.status === 400) {
    return c.json(errorBody('INVALID_INPUT', 'Periksa format permintaan.'), 400);
  }
  console.error('Request failed:', err.name);
  return c.json(errorBody('INTERNAL_ERROR', 'Terjadi kesalahan internal.'), 500);
};

export const uuidV7 = z.uuidv7().openapi({ description: 'UUID versi 7', example: '019b0275-0000-7000-8000-000000000001' })
  .transform((value) => value.toLowerCase());
export const uuidParam = z.uuid().transform((value) => value.toLowerCase());
export const rupiah = z.string().regex(/^(0|[1-9][0-9]{0,11})$/).openapi({ example: '25000' });
