import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Connection } from 'mongoose';
import { TelemetryRecord, TelemetryRecordSchema, TELEMETRY_COLLECTION } from './telemetry.schema.js';
import { TelemetryRepository } from './telemetry.repository.js';

const reading = (deviceId: string, temperatureC: number, batteryPct: number, recordedAt: string) => ({
  deviceId,
  temperatureC,
  batteryPct,
  firmwareVersion: '1.4.2',
  recordedAt,
});

describe('TelemetryRepository', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let repository: TelemetryRepository;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri(), { dbName: 'devicecloud' }).asPromise();
    const model = connection.model<TelemetryRecord>('TelemetryRecord', TelemetryRecordSchema, TELEMETRY_COLLECTION);
    repository = new TelemetryRepository(model, connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await connection.collection(TELEMETRY_COLLECTION).deleteMany({});
  });

  it('aggregates the readings of one device only', async () => {
    await repository.insert(reading('console-001', 40, 90, '2026-11-30T10:00:00.000Z'));
    await repository.insert(reading('console-001', 50, 70, '2026-11-30T10:00:04.000Z'));
    await repository.insert(reading('console-001', 45, 80, '2026-11-30T10:00:02.000Z'));
    await repository.insert(reading('console-002', 99, 1, '2026-11-30T11:00:00.000Z'));

    expect(await repository.aggregate('console-001')).toEqual({
      deviceId: 'console-001',
      count: 3,
      avgTemperatureC: 45,
      minBatteryPct: 70,
      lastRecordedAt: '2026-11-30T10:00:04.000Z',
    });
  });

  it('returns a zero aggregate for a device without telemetry', async () => {
    expect(await repository.aggregate('console-404')).toEqual({
      deviceId: 'console-404',
      count: 0,
      avgTemperatureC: 0,
      minBatteryPct: 0,
      lastRecordedAt: '',
    });
  });

  it('stores when the reading was received', async () => {
    const before = Date.now();
    await repository.insert(reading('console-001', 40, 90, '2026-11-30T10:00:00.000Z'));

    const stored = await connection.collection(TELEMETRY_COLLECTION).findOne({ deviceId: 'console-001' });
    expect(stored?.recordedAt).toEqual(new Date('2026-11-30T10:00:00.000Z'));
    expect((stored?.receivedAt as Date).getTime()).toBeGreaterThanOrEqual(before);
  });

  it('reports a live connection as connected', () => {
    expect(repository.isConnected()).toBe(true);
  });
});
