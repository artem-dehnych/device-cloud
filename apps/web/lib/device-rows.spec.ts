import { describe, expect, it } from 'vitest';
import type { Device, Reading } from './api-client';
import { toDeviceRows } from './device-rows';

const NOW = new Date('2027-01-01T12:00:00.000Z');

const device = (deviceId: string): Device => ({
  deviceId,
  name: `Console ${deviceId}`,
  firmwareVersion: '1.4.2',
  registeredAt: '2026-12-01T00:00:00.000Z',
});

const reading = (deviceId: string, recordedAt: string): Reading => ({
  deviceId,
  temperatureC: 41.5,
  batteryPct: 87,
  firmwareVersion: '1.4.2',
  recordedAt,
});

describe('toDeviceRows', () => {
  it('marks a device online when its last reading is younger than 30 seconds', () => {
    const recordedAt = '2027-01-01T11:59:30.001Z';
    expect(toDeviceRows([device('a')], { a: reading('a', recordedAt) }, NOW)).toEqual([
      {
        deviceId: 'a',
        name: 'Console a',
        firmwareVersion: '1.4.2',
        temperatureC: 41.5,
        batteryPct: 87,
        lastSeen: recordedAt,
        status: 'online',
      },
    ]);
  });

  it('marks a device stale when its last reading is 30 seconds old', () => {
    const [row] = toDeviceRows([device('a')], { a: reading('a', '2027-01-01T11:59:30.000Z') }, NOW);
    expect(row.status).toBe('stale');
  });

  it.each([
    ['a null reading', { a: null }],
    ['no entry at all', {}],
  ])('marks a device with %s as no-data', (_name, latest) => {
    const [row] = toDeviceRows([device('a')], latest, NOW);
    expect(row).toMatchObject({ temperatureC: null, batteryPct: null, lastSeen: null, status: 'no-data' });
  });

  it('sorts by device id and leaves the input alone', () => {
    const devices = [device('b'), device('a')];
    expect(toDeviceRows(devices, {}, NOW).map((row) => row.deviceId)).toEqual(['a', 'b']);
    expect(devices.map((d) => d.deviceId)).toEqual(['b', 'a']);
  });
});
