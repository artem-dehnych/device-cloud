import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiKeyGuard } from './auth/api-key.guard.js';
import { DevicesController } from './devices/devices.controller.js';
import { HealthController } from './health/health.controller.js';
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js';
import { RATE_LIMITER, RateLimiter } from './rate-limit/rate-limiter.js';
import { TelemetryController } from './telemetry/telemetry.controller.js';

/**
 * Everything that speaks HTTP. It depends only on tokens (CONFIG, DEVICE_STORE,
 * TELEMETRY_READER, TELEMETRY_AGGREGATES, READINESS) that a global module
 * provides: InfrastructureModule in production, in-memory fakes in tests.
 */
@Module({
  controllers: [DevicesController, TelemetryController, HealthController],
  providers: [
    { provide: RATE_LIMITER, useFactory: () => new RateLimiter() },
    // Guards run in this order: a request without a valid key is rejected
    // before it can count against the rate limit.
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class HttpModule {}
