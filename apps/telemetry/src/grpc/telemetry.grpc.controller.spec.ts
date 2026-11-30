import { TelemetryGrpcController } from './telemetry.grpc.controller.js';
import type { TelemetryRepository } from '../storage/telemetry.repository.js';

describe('TelemetryGrpcController', () => {
  it('answers GetDeviceAggregate with the aggregate of the requested device', async () => {
    const aggregate = {
      deviceId: 'console-001',
      count: 3,
      avgTemperatureC: 45,
      minBatteryPct: 70,
      lastRecordedAt: '2026-11-30T10:00:04.000Z',
    };
    const asked: string[] = [];
    const repository = {
      aggregate: async (deviceId: string) => {
        asked.push(deviceId);
        return aggregate;
      },
    } as unknown as TelemetryRepository;

    const reply = await new TelemetryGrpcController(repository).getDeviceAggregate({ deviceId: 'console-001' });

    expect(asked).toEqual(['console-001']);
    expect(reply).toEqual(aggregate);
  });
});
