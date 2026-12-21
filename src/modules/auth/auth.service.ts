import { createHash } from 'node:crypto';
import { verify } from '@node-rs/argon2';
import { sign, verify as verifyJwt } from 'hono/jwt';
import type { Db } from '../../db/client.js';
import type { AppBindings } from '../../shared/http.js';
import { ApiError } from '../../shared/http.js';
import { findDevice, findStaff, reservePinAttempt } from './auth.repository.js';

type Device = AppBindings['Variables']['device'];
type Staff = AppBindings['Variables']['staff'];
const invalidPin = () => new ApiError(401, 'INVALID_PIN', 'ID staf atau PIN tidak valid.');
const invalidStaff = () => new ApiError(401, 'INVALID_SESSION', 'Sesi staf tidak valid.');
export const hashDeviceToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function authService(db: Db, secret: string) {
  async function checkPin(device: Device, id: string, pin: string, allowed?: Staff['role'][]) {
    const staff = await findStaff(db, device.outletId, id);
    if (!staff || (allowed && !allowed.includes(staff.role))) throw invalidPin();
    if (!await reservePinAttempt(db, device.outletId, id)) {
      throw new ApiError(429, 'PIN_RATE_LIMIT', 'Terlalu banyak percobaan PIN. Coba lagi dalam 5 menit.');
    }
    if (!await verify(staff.pinHash, pin)) throw invalidPin();
    const { pinHash: _pinHash, ...publicStaff } = staff;
    return publicStaff;
  }
  return {
    deviceFor: (token: string) => findDevice(db, hashDeviceToken(token)),
    async login(device: Device, id: string, pin: string) {
      const staff = await checkPin(device, id, pin);
      const expiresIn = 8 * 3600;
      const iat = Math.floor(Date.now() / 1000);
      const token = await sign({ sub: staff.id, deviceId: device.id, iat, exp: iat + expiresIn }, secret, 'HS256');
      return { token, expiresIn, role: staff.role };
    },
    async staffFor(device: Device, token: string) {
      const payload = await verifyJwt(token, secret, 'HS256').catch(() => { throw invalidStaff(); });
      if (!payload.exp || typeof payload.sub !== 'string' || payload.deviceId !== device.id) throw invalidStaff();
      const staff = await findStaff(db, device.outletId, payload.sub);
      if (!staff) throw invalidStaff();
      const { pinHash: _pinHash, ...publicStaff } = staff;
      return publicStaff;
    },
    supervisorFor: (device: Device, id: string, pin: string) =>
      checkPin(device, id, pin, ['SUPERVISOR', 'OWNER']),
  };
}

export type AuthService = ReturnType<typeof authService>;
