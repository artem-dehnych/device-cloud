import type { Device, Reading } from './api-client';

export interface DeviceRow {
  deviceId: string;
  name: string;
  firmwareVersion: string;
  temperatureC: number | null;
  batteryPct: number | null;
  /** ISO 8601; null when the device has no telemetry. */
  lastSeen: string | null;
  status: 'online' | 'stale' | 'no-data';
}

const ONLINE_FOR_MS = 30_000;

export function toDeviceRows(devices: Device[], latest: Record<string, Reading | null>, now: Date): DeviceRow[] {
  return devices
    .map(({ deviceId, name, firmwareVersion }) => {
      const reading = latest[deviceId] ?? null;
      return {
        deviceId,
        name,
        firmwareVersion,
        temperatureC: reading?.temperatureC ?? null,
        batteryPct: reading?.batteryPct ?? null,
        lastSeen: reading?.recordedAt ?? null,
        status: statusOf(reading, now),
      };
    })
    .sort((a, b) => a.deviceId.localeCompare(b.deviceId));
}

function statusOf(reading: Reading | null, now: Date): DeviceRow['status'] {
  if (!reading) {
    return 'no-data';
  }
  return now.getTime() - Date.parse(reading.recordedAt) < ONLINE_FOR_MS ? 'online' : 'stale';
}
