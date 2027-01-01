import { nextReading } from './reading.js';
import type { Reading } from './reading.js';

const now = new Date('2026-11-30T10:00:00.000Z');

const walk = (steps: number, random: () => number): Reading[] => {
  const readings: Reading[] = [];
  let previous: Reading | null = null;
  for (let step = 0; step < steps; step += 1) {
    previous = nextReading(previous, 'console-001', now, random);
    readings.push(previous);
  }
  return readings;
};

describe('nextReading', () => {
  it('starts a device at a plausible state', () => {
    expect(nextReading(null, 'console-001', now, () => 0.5)).toEqual({
      deviceId: 'console-001',
      temperatureC: 45,
      batteryPct: 100,
      firmwareVersion: '1.4.2',
      recordedAt: '2026-11-30T10:00:00.000Z',
    });
  });

  it('stamps the reading with the given time', () => {
    const later = new Date('2026-11-30T10:00:02.000Z');
    expect(nextReading(null, 'console-002', later).recordedAt).toBe('2026-11-30T10:00:02.000Z');
  });

  it.each([
    ['always heating', () => 0.999],
    ['always cooling', () => 0],
  ])('keeps temperature within 30-70 when %s', (_name, random) => {
    for (const reading of walk(500, random)) {
      expect(reading.temperatureC).toBeGreaterThanOrEqual(30);
      expect(reading.temperatureC).toBeLessThanOrEqual(70);
    }
  });

  it('drains the battery to empty and never below', () => {
    const readings = walk(2000, () => 0.999);
    expect(readings.at(-1)?.batteryPct).toBe(0);
    for (const reading of readings) {
      expect(reading.batteryPct).toBeGreaterThanOrEqual(0);
    }
  });

  it('never lets the battery rise', () => {
    const readings = walk(300, Math.random);
    for (let i = 1; i < readings.length; i += 1) {
      expect(readings[i].batteryPct).toBeLessThanOrEqual(readings[i - 1].batteryPct);
    }
  });

  it('moves the temperature by at most one degree per step', () => {
    const readings = walk(300, Math.random);
    for (let i = 1; i < readings.length; i += 1) {
      // 52.3 - 51.3 is slightly more than 1 in floating point.
      expect(Math.abs(readings[i].temperatureC - readings[i - 1].temperatureC)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});
