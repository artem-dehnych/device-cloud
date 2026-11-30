export interface TelemetryMessage {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  /** ISO 8601 timestamp taken on the device. */
  recordedAt: string;
}

export type ParseResult =
  | { ok: true; value: TelemetryMessage }
  | { ok: false; reason: string };

const DEVICE_ID = /^[a-z0-9-]{1,64}$/;

const reject = (reason: string): ParseResult => ({ ok: false, reason });

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export function parseTelemetryMessage(raw: Buffer): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw.toString('utf8'));
  } catch {
    return reject('not valid JSON');
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return reject('not a JSON object');
  }

  const { deviceId, temperatureC, batteryPct, firmwareVersion, recordedAt } = data as Record<
    string,
    unknown
  >;

  if (typeof deviceId !== 'string' || !DEVICE_ID.test(deviceId)) {
    return reject('deviceId must match [a-z0-9-]{1,64}');
  }
  if (!inRange(temperatureC, -40, 125)) {
    return reject('temperatureC must be a number between -40 and 125');
  }
  if (!inRange(batteryPct, 0, 100)) {
    return reject('batteryPct must be a number between 0 and 100');
  }
  if (typeof firmwareVersion !== 'string' || firmwareVersion.length === 0) {
    return reject('firmwareVersion must be a non-empty string');
  }
  if (typeof recordedAt !== 'string' || Number.isNaN(Date.parse(recordedAt))) {
    return reject('recordedAt must be an ISO 8601 date');
  }

  return { ok: true, value: { deviceId, temperatureC, batteryPct, firmwareVersion, recordedAt } };
}
