import { IngestService, TelemetryWriter } from './ingest.service.js';

const valid = {
  deviceId: 'console-001',
  temperatureC: 41.5,
  batteryPct: 87,
  firmwareVersion: '1.4.2',
  recordedAt: '2026-11-30T10:00:00.000Z',
};
const buffer = (value: unknown) => Buffer.from(JSON.stringify(value));

describe('IngestService', () => {
  it('stores a valid message and asks for it to be acknowledged', async () => {
    const stored: unknown[] = [];
    const writer: TelemetryWriter = { insert: async (m) => void stored.push(m) };

    const outcome = await new IngestService(writer).handle(buffer(valid));

    expect(outcome).toEqual({ action: 'ack' });
    expect(stored).toEqual([valid]);
  });

  it('rejects an invalid message without storing or redelivering it', async () => {
    const stored: unknown[] = [];
    const writer: TelemetryWriter = { insert: async (m) => void stored.push(m) };

    const outcome = await new IngestService(writer).handle(buffer({ ...valid, batteryPct: 101 }));

    expect(outcome).toEqual({
      action: 'reject',
      reason: 'batteryPct must be a number between 0 and 100',
    });
    expect(stored).toEqual([]);
  });

  it('asks for redelivery when storage fails, instead of throwing', async () => {
    const writer: TelemetryWriter = {
      insert: async () => {
        throw new Error('mongo is down');
      },
    };

    const outcome = await new IngestService(writer).handle(buffer(valid));

    expect(outcome).toEqual({ action: 'requeue', reason: 'mongo is down' });
  });
});
