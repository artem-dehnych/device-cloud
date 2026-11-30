import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController, READINESS, Readiness } from './health.controller.js';

const appWith = async (readiness: Readiness): Promise<INestApplication> => {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: READINESS, useValue: readiness }],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
};

const healthy: Readiness = {
  failReadiness: false,
  probes: [
    { name: 'mongodb', isHealthy: () => true },
    { name: 'rabbitmq', isHealthy: () => true },
  ],
};

describe('HealthController', () => {
  let app: INestApplication;
  afterEach(() => app.close());

  it('is ready when every dependency is connected', async () => {
    app = await appWith(healthy);
    await request(app.getHttpServer()).get('/health/ready').expect(200, { status: 'ready' });
  });

  it('is not ready when a dependency is disconnected, and names it', async () => {
    app = await appWith({
      failReadiness: false,
      probes: [
        { name: 'mongodb', isHealthy: () => true },
        { name: 'rabbitmq', isHealthy: () => false },
      ],
    });
    const response = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(response.body.notReady).toEqual(['rabbitmq']);
  });

  it('is not ready when FAIL_READINESS is set, even with healthy dependencies', async () => {
    app = await appWith({ ...healthy, failReadiness: true });
    const response = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(response.body.notReady).toEqual(['FAIL_READINESS']);
  });

  it('stays live while not ready', async () => {
    app = await appWith({ ...healthy, failReadiness: true });
    await request(app.getHttpServer()).get('/health/live').expect(200, { status: 'live' });
  });
});
