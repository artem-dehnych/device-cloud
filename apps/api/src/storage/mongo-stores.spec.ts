import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Connection } from 'mongoose';
import { DuplicateDeviceError } from '../devices/device-store.js';
import { MongoDeviceStore } from '../devices/mongo-device-store.js';
import { MongoTelemetryReader } from '../telemetry/mongo-telemetry-reader.js';

describe('MongoDB stores', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let devices: MongoDeviceStore;
  let telemetry: MongoTelemetryReader;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri(), { dbName: 'devicecloud' }).asPromise();
    devices = new MongoDeviceStore(connection);
    telemetry = new MongoTelemetryReader(connection);
    await devices.ensureIndexes();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await connection.collection('devices').deleteMany({});
    await connection.collection('telemetry').deleteMany({});
  });

  const registration = { deviceId: 'console-001', name: 'Living room', firmwareVersion: '1.4.2' };

  it('stores a device with its registration time and nothing else', async () => {
    const before = Date.now();
    const device = await devices.create(registration);

    expect(device).toEqual({ ...registration, registeredAt: expect.any(String) });
    expect(Date.parse(device.registeredAt)).toBeGreaterThanOrEqual(before);
    expect(await devices.findById('console-001')).toEqual(device);
  });

  it('refuses a second device with the same id', async () => {
    await devices.create(registration);
    await expect(devices.create({ ...registration, name: 'Other' })).rejects.toBeInstanceOf(DuplicateDeviceError);
    expect(await devices.findAll()).toHaveLength(1);
  });

  it('returns null for an unknown device', async () => {
    expect(await devices.findById('console-404')).toBeNull();
  });

  it('lists devices ordered by id', async () => {
    await devices.create({ ...registration, deviceId: 'console-002' });
    await devices.create(registration);
    expect((await devices.findAll()).map((d) => d.deviceId)).toEqual(['console-001', 'console-002']);
  });

  it('reads the newest telemetry of one device first, up to the limit', async () => {
    const at = (seconds: number) => new Date(Date.UTC(2026, 10, 30, 10, 0, seconds));
    const row = (deviceId: string, seconds: number) => ({
      deviceId,
      temperatureC: 40 + seconds,
      batteryPct: 90,
      firmwareVersion: '1.4.2',
      recordedAt: at(seconds),
      receivedAt: at(seconds),
    });
    await connection.collection('telemetry').insertMany([row('console-001', 1), row('console-001', 3), row('console-001', 2), row('console-002', 9)]);

    expect(await telemetry.latest('console-001', 2)).toEqual([
      { deviceId: 'console-001', temperatureC: 43, batteryPct: 90, firmwareVersion: '1.4.2', recordedAt: '2026-11-30T10:00:03.000Z' },
      { deviceId: 'console-001', temperatureC: 42, batteryPct: 90, firmwareVersion: '1.4.2', recordedAt: '2026-11-30T10:00:02.000Z' },
    ]);
  });
});
