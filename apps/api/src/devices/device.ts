export interface Device {
  deviceId: string;
  name: string;
  firmwareVersion: string;
  /** ISO 8601. */
  registeredAt: string;
}

export type RegisterDevice = Omit<Device, 'registeredAt'>;

export type ParseResult = { ok: true; value: RegisterDevice } | { ok: false; errors: string[] };

const DEVICE_ID = /^[a-z0-9-]{1,64}$/;
const FIELDS = ['deviceId', 'name', 'firmwareVersion'];

export function parseRegisterDevice(body: unknown): ParseResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, errors: ['body must be a JSON object'] };
  }
  const { deviceId, name, firmwareVersion } = body as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof deviceId !== 'string' || !DEVICE_ID.test(deviceId)) {
    errors.push('deviceId must match [a-z0-9-]{1,64}');
  }
  if (typeof name !== 'string' || name.length < 1 || name.length > 100) {
    errors.push('name must be a string of 1-100 characters');
  }
  if (typeof firmwareVersion !== 'string' || firmwareVersion.length === 0) {
    errors.push('firmwareVersion must be a non-empty string');
  }
  for (const field of Object.keys(body)) {
    if (!FIELDS.includes(field)) {
      errors.push(`unknown field: ${field}`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { deviceId: deviceId as string, name: name as string, firmwareVersion: firmwareVersion as string },
  };
}
