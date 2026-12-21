import { z } from '@hono/zod-openapi';
import { staffRole } from '../../db/schema.js';
import { uuidParam } from '../../shared/http.js';

export const pinSchema = z.string().regex(/^\d{4,8}$/);
export const pinLogin = z.object({ userId: uuidParam, pin: pinSchema });
export const staffSession = z.object({ token: z.string(), expiresIn: z.number().int(), role: z.enum(staffRole.enumValues) });
export const supervisorHeaders = z.object({ 'x-supervisor-id': uuidParam, 'x-supervisor-pin': pinSchema });
