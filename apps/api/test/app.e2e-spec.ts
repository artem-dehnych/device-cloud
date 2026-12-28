import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HttpModule } from '../src/http.module.js';
import { CONFIG } from '../src/config.js';
import type { Config } from '../src/config.js';
import { DEVICE_STORE, DuplicateDeviceError } from '../src/devices/device-store.js';
import type { DeviceStore } from '../src/devices/device-store.js';
import type { Device } from '../src/devices/device.js';
import { READINESS } from '../src/health/health.controller.js';
import { RATE_LIMITER, RateLimiter } from '../src/rate-limit/rate-limiter.js';
import { TELEMETRY_AGGREGATES, TELEMETRY_READER } from '../src/telemetry/telemetry.ports.js';
import type { Reading, TelemetryAggregates, TelemetryReader } from '../src/telemetry/telemetry.ports.js';
import { TelemetryUnavailableError } from '../src/telemetry/telemetry-grpc.client.js';

const KEY = 'test-key';
const config: Config = { mongodbUri: 'unused', apiKey: KEY, telemetryGrpcUrl: 'unused', port: 0, failReadiness: false };

class InMemoryDevices implements DeviceStore {
  readonly devices = new Map<string, Device>();
  async create(input: Omit<Device, 'registeredAt'>): Promise<Device> {
    if (this.devices.has(input.deviceId)) {
      throw new DuplicateDeviceError(input.deviceId);
    }
    const device = { ...input, registeredAt: '2026-11-30T09:00:00.000Z' };
    this.devices.set(device.deviceId, device);
    return device;
  }
  async findAll(): Promise<Device[]> {
    return [...this.devices.values()];
  }
  async findById(deviceId: string): Promise<Device | null> {
    return this.devices.get(deviceId) ?? null;
  }
}

const reading = (second: number): Reading => ({
  deviceId: 'console-001',
  temperatureC: 40 + second,
  batteryPct: 90,
  firmwareVersion: '1.4.2',
  recordedAt: `2026-11-30T10:00:0${second}.000Z`,
});

describe('api (HTTP)', () => {
  let app: INestApplication;
  let devices: InMemoryDevices;
  let limits: number[];
  let aggregates: TelemetryAggregates;
  let readings: Reading[];
  let now: number;

  const registration = { deviceId: 'console-001', name: 'Living room console', firmwareVersion: '1.4.2' };
  const http = () => request(app.getHttpServer());
  const authed = (method: 'get' | 'post', path: string) => http()[method](path).set('x-api-key', KEY);

  beforeEach(async () => {
    devices = new InMemoryDevices();
    limits = [];
    now = 1_000_000;
    readings = [reading(3), reading(2)];
    aggregates = {
      aggregate: async (deviceId) => ({ deviceId, count: 3, avgTemperatureC: 45, minBatteryPct: 70, lastRecordedAt: '2026-11-30T10:00:04.000Z' }),
    };
    const reader: TelemetryReader = {
      latest: async (_deviceId, limit) => {
        limits.push(limit);
        return readings.slice(0, limit);
      },
    };
    const providers = [
      { provide: CONFIG, useValue: config },
      { provide: DEVICE_STORE, useValue: devices },
      { provide: TELEMETRY_READER, useValue: reader },
      { provide: TELEMETRY_AGGREGATES, useValue: { aggregate: (id: string) => aggregates.aggregate(id) } },
      { provide: READINESS, useValue: { failReadiness: false, probes: [] } },
    ];
    // Stands in for InfrastructureModule: same tokens, no MongoDB and no gRPC.
    const fakeInfrastructure = {
      module: class FakeInfrastructureModule {},
      global: true,
      providers,
      exports: providers.map((provider) => provider.provide),
    };
    const moduleRef = await Test.createTestingModule({ imports: [fakeInfrastructure, HttpModule] })
      .overrideProvider(RATE_LIMITER)
      .useValue(new RateLimiter(() => now))
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  describe('authentication', () => {
    it('rejects a request without an API key', async () => {
      await http().get('/devices').expect(401);
    });

    it('rejects a request with a wrong API key', async () => {
      await http().get('/devices').set('x-api-key', 'wrong').expect(401);
    });

    it('rejects a key that only shares a prefix with the real one', async () => {
      await http().get('/devices').set('x-api-key', KEY + 'x').expect(401);
    });

    it('serves health endpoints without a key', async () => {
      await http().get('/health/live').expect(200);
      await http().get('/health/ready').expect(200);
    });
  });

  describe('devices', () => {
    it('registers a device', async () => {
      const response = await authed('post', '/devices').send(registration).expect(201);
      expect(response.body).toEqual({ ...registration, registeredAt: '2026-11-30T09:00:00.000Z' });
    });

    it('answers 409 when the device id is taken', async () => {
      await authed('post', '/devices').send(registration).expect(201);
      const response = await authed('post', '/devices').send(registration).expect(409);
      expect(response.body.message).toBe('device console-001 already exists');
    });

    it('answers 400 with the reasons for an invalid registration', async () => {
      const response = await authed('post', '/devices').send({ ...registration, deviceId: 'Bad Id' }).expect(400);
      expect(response.body.message).toEqual(['deviceId must match [a-z0-9-]{1,64}']);
      expect(devices.devices.size).toBe(0);
    });

    it('lists devices', async () => {
      await authed('post', '/devices').send(registration);
      const response = await authed('get', '/devices').expect(200);
      expect(response.body.map((d: Device) => d.deviceId)).toEqual(['console-001']);
    });

    it('returns one device, and 404 for an unknown one', async () => {
      await authed('post', '/devices').send(registration);
      await authed('get', '/devices/console-001').expect(200);
      const response = await authed('get', '/devices/console-404').expect(404);
      expect(response.body.message).toBe('device console-404 not found');
    });
  });

  describe('telemetry', () => {
    beforeEach(() => authed('post', '/devices').send(registration));

    it('returns the newest readings, 50 at most by default', async () => {
      const response = await authed('get', '/devices/console-001/telemetry').expect(200);
      expect(response.body).toEqual([reading(3), reading(2)]);
      expect(limits).toEqual([50]);
    });

    it('honours an explicit limit', async () => {
      await authed('get', '/devices/console-001/telemetry?limit=200').expect(200);
      expect(limits).toEqual([200]);
    });

    it.each(['201', '0', 'abc'])('answers 400 for limit=%s', async (limit) => {
      const response = await authed('get', `/devices/console-001/telemetry?limit=${limit}`).expect(400);
      expect(response.body.message).toBe('limit must be an integer between 1 and 200');
      expect(limits).toEqual([]);
    });

    it('answers 404 for telemetry of an unknown device', async () => {
      await authed('get', '/devices/console-404/telemetry').expect(404);
    });

    it('returns the newest reading alone', async () => {
      const response = await authed('get', '/devices/console-001/telemetry/latest').expect(200);
      expect(response.body).toEqual(reading(3));
      expect(limits).toEqual([1]);
    });

    it('answers 404 for the latest reading of an unknown device', async () => {
      const response = await authed('get', '/devices/console-404/telemetry/latest').expect(404);
      expect(response.body.message).toBe('device console-404 not found');
      expect(limits).toEqual([]);
    });

    it('answers 404 "no telemetry yet" for a device without readings', async () => {
      readings = [];
      const response = await authed('get', '/devices/console-001/telemetry/latest').expect(404);
      expect(response.body).toEqual({ message: 'no telemetry yet' });
    });

    it('rejects a request for the latest reading without an API key', async () => {
      await http().get('/devices/console-001/telemetry/latest').expect(401);
      expect(limits).toEqual([]);
    });

    it('returns the aggregate computed by the telemetry service', async () => {
      const response = await authed('get', '/devices/console-001/aggregate').expect(200);
      expect(response.body).toEqual({ deviceId: 'console-001', count: 3, avgTemperatureC: 45, minBatteryPct: 70, lastRecordedAt: '2026-11-30T10:00:04.000Z' });
    });

    it('answers 404 for the aggregate of an unknown device without calling the telemetry service', async () => {
      let called = false;
      aggregates = { aggregate: async () => { called = true; throw new Error('should not be called'); } };
      await authed('get', '/devices/console-404/aggregate').expect(404);
      expect(called).toBe(false);
    });

    it('answers 503 when the telemetry service is unavailable', async () => {
      aggregates = { aggregate: async () => { throw new TelemetryUnavailableError('down'); } };
      const response = await authed('get', '/devices/console-001/aggregate').expect(503);
      expect(response.body).toEqual({ message: 'telemetry service unavailable' });
    });
  });

  describe('rate limit', () => {
    const useUp = async (count: number) => {
      for (let i = 0; i < count; i += 1) {
        await authed('get', '/devices').expect(200);
      }
    };

    it('answers 429 with Retry-After on the 61st request in a minute', async () => {
      await useUp(60);
      now += 15_500;
      const response = await authed('get', '/devices').expect(429);
      expect(response.body).toEqual({ message: 'rate limit exceeded' });
      expect(response.headers['retry-after']).toBe('45');
    });

    it('counts every route that needs the key', async () => {
      await authed('post', '/devices').send(registration).expect(201);
      await useUp(59);
      await authed('get', '/devices/console-001').expect(429);
    });

    it('serves the key again once the window rolls over', async () => {
      await useUp(60);
      await authed('get', '/devices').expect(429);
      now += 60_000;
      await useUp(60);
      await authed('get', '/devices').expect(429);
    });

    it('never limits the health endpoints', async () => {
      await useUp(60);
      for (let i = 0; i < 5; i += 1) {
        await http().get('/health/live').set('x-api-key', KEY).expect(200);
        await http().get('/health/ready').set('x-api-key', KEY).expect(200);
        await http().get('/health/live').expect(200);
      }
    });

    it('does not count health requests against the key', async () => {
      for (let i = 0; i < 10; i += 1) {
        await http().get('/health/live').set('x-api-key', KEY).expect(200);
      }
      await useUp(60);
    });

    it('still answers 401 without a valid key, and does not count it', async () => {
      for (let i = 0; i < 70; i += 1) {
        await http().get('/devices').set('x-api-key', 'wrong').expect(401);
      }
      await http().get('/devices').expect(401);
      await useUp(60);
      await http().get('/devices').set('x-api-key', 'wrong').expect(401);
      await http().get('/devices').expect(401);
    });
  });
});
