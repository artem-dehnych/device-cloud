/** One telemetry message, in the format the telemetry service consumes. */
export interface Reading {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  /** ISO 8601. */
  recordedAt: string;
}

const FIRMWARE_VERSION = '1.4.2';
const MIN_TEMPERATURE = 30;
const MAX_TEMPERATURE = 70;
const START_TEMPERATURE = 45;
const MAX_BATTERY_DRAIN = 0.2;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * The next reading of a simulated console: temperature drifts by up to one
 * degree per step, the battery slowly drains. `random` returns [0, 1).
 */
export function nextReading(
  previous: Reading | null,
  deviceId: string,
  now: Date,
  random: () => number = Math.random,
): Reading {
  const temperatureC = previous
    ? clamp(round1(previous.temperatureC + (random() * 2 - 1)), MIN_TEMPERATURE, MAX_TEMPERATURE)
    : START_TEMPERATURE;
  const batteryPct = previous ? Math.max(0, round1(previous.batteryPct - random() * MAX_BATTERY_DRAIN)) : 100;

  return { deviceId, temperatureC, batteryPct, firmwareVersion: FIRMWARE_VERSION, recordedAt: now.toISOString() };
}
