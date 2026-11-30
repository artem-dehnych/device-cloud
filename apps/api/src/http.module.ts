import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiKeyGuard } from './auth/api-key.guard.js';
import { DevicesController } from './devices/devices.controller.js';
import { HealthController } from './health/health.controller.js';
import { TelemetryController } from './telemetry/telemetry.controller.js';

/**
 * Everything that speaks HTTP. It depends only on tokens (CONFIG, DEVICE_STORE,
 * TELEMETRY_READER, TELEMETRY_AGGREGATES, READINESS) that a global module
 * provides: InfrastructureModule in production, in-memory fakes in tests.
 */
@Module({
  controllers: [DevicesController, TelemetryController, HealthController],
  providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }],
})
export class HttpModule {}
