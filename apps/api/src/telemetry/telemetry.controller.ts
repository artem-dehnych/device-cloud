import { BadRequestException, Controller, Get, Inject, NotFoundException, Param, Query, ServiceUnavailableException } from '@nestjs/common';
import { DEVICE_STORE } from '../devices/device-store.js';
import type { DeviceStore } from '../devices/device-store.js';
import { MAX_LIMIT, parseLimit } from './parse-limit.js';
import { TelemetryUnavailableError } from './telemetry-grpc.client.js';
import { TELEMETRY_AGGREGATES, TELEMETRY_READER } from './telemetry.ports.js';
import type { Aggregate, Reading, TelemetryAggregates, TelemetryReader } from './telemetry.ports.js';

@Controller('devices/:id')
export class TelemetryController {
  constructor(
    @Inject(DEVICE_STORE) private readonly devices: DeviceStore,
    @Inject(TELEMETRY_READER) private readonly reader: TelemetryReader,
    @Inject(TELEMETRY_AGGREGATES) private readonly aggregates: TelemetryAggregates,
  ) {}

  @Get('telemetry')
  async telemetry(@Param('id') id: string, @Query('limit') rawLimit?: string): Promise<Reading[]> {
    const limit = parseLimit(rawLimit);
    if (limit === null) {
      throw new BadRequestException(`limit must be an integer between 1 and ${MAX_LIMIT}`);
    }
    await this.requireDevice(id);
    return this.reader.latest(id, limit);
  }

  @Get('telemetry/latest')
  async latestReading(@Param('id') id: string): Promise<Reading> {
    await this.requireDevice(id);
    const [newest] = await this.reader.latest(id, 1);
    if (!newest) {
      throw new NotFoundException({ message: 'no telemetry yet' });
    }
    return newest;
  }

  @Get('aggregate')
  async aggregate(@Param('id') id: string): Promise<Aggregate> {
    await this.requireDevice(id);
    try {
      return await this.aggregates.aggregate(id);
    } catch (error) {
      if (error instanceof TelemetryUnavailableError) {
        throw new ServiceUnavailableException({ message: 'telemetry service unavailable' });
      }
      throw error;
    }
  }

  private async requireDevice(id: string): Promise<void> {
    if (!(await this.devices.findById(id))) {
      throw new NotFoundException(`device ${id} not found`);
    }
  }
}
