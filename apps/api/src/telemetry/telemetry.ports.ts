export interface Reading {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  /** ISO 8601. */
  recordedAt: string;
}

export interface Aggregate {
  deviceId: string;
  count: number;
  avgTemperatureC: number;
  minBatteryPct: number;
  /** ISO 8601; null when the device has no telemetry. */
  lastRecordedAt: string | null;
}

export interface TelemetryReader {
  /** Newest first. */
  latest(deviceId: string, limit: number): Promise<Reading[]>;
}

export interface TelemetryAggregates {
  /** Throws TelemetryUnavailableError when the telemetry service cannot answer. */
  aggregate(deviceId: string): Promise<Aggregate>;
}

export const TELEMETRY_READER = Symbol('TELEMETRY_READER');
export const TELEMETRY_AGGREGATES = Symbol('TELEMETRY_AGGREGATES');
