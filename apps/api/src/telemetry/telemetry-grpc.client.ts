import { firstValueFrom, timeout } from 'rxjs';
import type { Observable } from 'rxjs';
import type { Aggregate, TelemetryAggregates } from './telemetry.ports.js';

export class TelemetryUnavailableError extends Error {}

/** proto3 omits zero values, so every field of the reply may be missing. */
export interface AggregateReply {
  deviceId?: string;
  count?: number;
  avgTemperatureC?: number;
  minBatteryPct?: number;
  lastRecordedAt?: string;
}

/** The generated shape of TelemetryService from proto/telemetry.proto. */
export interface TelemetryServiceClient {
  getDeviceAggregate(request: { deviceId: string }): Observable<AggregateReply>;
}

export class TelemetryGrpcClient implements TelemetryAggregates {
  constructor(
    private readonly service: TelemetryServiceClient,
    readonly deadlineMs = 2000,
  ) {}

  async aggregate(deviceId: string): Promise<Aggregate> {
    let reply: AggregateReply;
    try {
      reply = await firstValueFrom(this.service.getDeviceAggregate({ deviceId }).pipe(timeout(this.deadlineMs)));
    } catch (error) {
      throw new TelemetryUnavailableError(error instanceof Error ? error.message : String(error));
    }
    return {
      deviceId,
      count: reply.count ?? 0,
      avgTemperatureC: reply.avgTemperatureC ?? 0,
      minBatteryPct: reply.minBatteryPct ?? 0,
      lastRecordedAt: reply.lastRecordedAt || null,
    };
  }
}
