import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/api-key.guard.js';

export interface Probe {
  name: string;
  isHealthy(): boolean;
}

export interface Readiness {
  probes: Probe[];
  /** Forces not-ready; exists only to demonstrate deployment rollback. */
  failReadiness: boolean;
}

export const READINESS = Symbol('READINESS');

@Public()
@Controller('health')
export class HealthController {
  constructor(@Inject(READINESS) private readonly readiness: Readiness) {}

  @Get('live')
  live(): { status: 'live' } {
    return { status: 'live' };
  }

  @Get('ready')
  ready(): { status: 'ready' } {
    const notReady = this.readiness.failReadiness
      ? ['FAIL_READINESS']
      : this.readiness.probes.filter((probe) => !probe.isHealthy()).map((probe) => probe.name);
    if (notReady.length > 0) {
      throw new ServiceUnavailableException({ status: 'not ready', notReady });
    }
    return { status: 'ready' };
  }
}
