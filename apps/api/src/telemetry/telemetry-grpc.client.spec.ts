import { NEVER, of, throwError } from 'rxjs';
import { TelemetryGrpcClient, TelemetryUnavailableError } from './telemetry-grpc.client.js';

const reply = {
  deviceId: 'console-001',
  count: 3,
  avgTemperatureC: 45,
  minBatteryPct: 70,
  lastRecordedAt: '2026-11-30T10:00:04.000Z',
};

describe('TelemetryGrpcClient', () => {
  it('returns the aggregate the telemetry service replied with', async () => {
    const asked: unknown[] = [];
    const client = new TelemetryGrpcClient({
      getDeviceAggregate: (request) => {
        asked.push(request);
        return of(reply);
      },
    });

    expect(await client.aggregate('console-001')).toEqual(reply);
    expect(asked).toEqual([{ deviceId: 'console-001' }]);
  });

  it('fills in zero values that proto3 leaves out of the reply', async () => {
    const client = new TelemetryGrpcClient({ getDeviceAggregate: () => of({ deviceId: 'console-404' }) });

    expect(await client.aggregate('console-404')).toEqual({
      deviceId: 'console-404',
      count: 0,
      avgTemperatureC: 0,
      minBatteryPct: 0,
      lastRecordedAt: null,
    });
  });

  it('reports the service as unavailable when the call fails', async () => {
    const client = new TelemetryGrpcClient({
      getDeviceAggregate: () => throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14 })),
    });

    await expect(client.aggregate('console-001')).rejects.toBeInstanceOf(TelemetryUnavailableError);
  });

  it('reports the service as unavailable when it does not answer within the deadline', async () => {
    const client = new TelemetryGrpcClient({ getDeviceAggregate: () => NEVER }, 20);
    const started = Date.now();

    await expect(client.aggregate('console-001')).rejects.toBeInstanceOf(TelemetryUnavailableError);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('waits 2 seconds by default', () => {
    expect(new TelemetryGrpcClient({ getDeviceAggregate: () => NEVER }).deadlineMs).toBe(2000);
  });
});
