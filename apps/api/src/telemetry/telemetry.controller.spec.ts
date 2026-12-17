import { NotFoundException } from '@nestjs/common';
import type { DeviceStore } from '../devices/device-store.js';
import type { Device } from '../devices/device.js';
import { TelemetryController } from './telemetry.controller.js';
import type { Reading, TelemetryAggregates, TelemetryReader } from './telemetry.ports.js';

const device: Device = { deviceId: 'console-001', name: 'Living room', firmwareVersion: '1.4.2', registeredAt: '2026-11-30T09:00:00.000Z' };

const reading = (second: number): Reading => ({
  deviceId: 'console-001',
  temperatureC: 40 + second,
  batteryPct: 90,
  firmwareVersion: '1.4.2',
  recordedAt: `2026-11-30T10:00:0${second}.000Z`,
});

describe('TelemetryController.latestReading', () => {
  const devices: DeviceStore = {
    create: async () => device,
    findAll: async () => [device],
    findById: async (id) => (id === device.deviceId ? device : null),
  };
  const aggregates: TelemetryAggregates = { aggregate: async () => { throw new Error('not used'); } };

  const controllerWith = (readings: Reading[], asked: Array<[string, number]> = []) => {
    const reader: TelemetryReader = {
      latest: async (deviceId, limit) => {
        asked.push([deviceId, limit]);
        return readings.slice(0, limit);
      },
    };
    return new TelemetryController(devices, reader, aggregates);
  };

  it('returns the newest reading, asking the reader for one', async () => {
    const asked: Array<[string, number]> = [];
    const controller = controllerWith([reading(3), reading(2)], asked);

    expect(await controller.latestReading('console-001')).toEqual(reading(3));
    expect(asked).toEqual([['console-001', 1]]);
  });

  it('answers 404 for an unknown device without reading telemetry', async () => {
    const asked: Array<[string, number]> = [];
    const controller = controllerWith([reading(3)], asked);

    await expect(controller.latestReading('console-404')).rejects.toBeInstanceOf(NotFoundException);
    expect(asked).toEqual([]);
  });

  it('answers 404 "no telemetry yet" for a device without readings', async () => {
    const error = await controllerWith([]).latestReading('console-001').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toEqual({ message: 'no telemetry yet' });
  });
});
