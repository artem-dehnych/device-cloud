import { Inject, Injectable } from '@nestjs/common';
// mongoose is CommonJS: only its default export is reachable from ESM at runtime.
import mongoose from 'mongoose';
import type { Connection, Model } from 'mongoose';
import type { TelemetryWriter } from '../ingest/ingest.service.js';
import type { TelemetryMessage } from '../ingest/telemetry-message.js';
import { TELEMETRY_MODEL } from './telemetry.schema.js';
import type { TelemetryRecord } from './telemetry.schema.js';

export const MONGO_CONNECTION = Symbol('MONGO_CONNECTION');

export interface DeviceAggregate {
  deviceId: string;
  count: number;
  avgTemperatureC: number;
  minBatteryPct: number;
  /** ISO 8601; empty when the device has no telemetry. */
  lastRecordedAt: string;
}

interface AggregateRow {
  count: number;
  avgTemperatureC: number;
  minBatteryPct: number;
  lastRecordedAt: Date;
}

@Injectable()
export class TelemetryRepository implements TelemetryWriter {
  constructor(
    @Inject(TELEMETRY_MODEL) private readonly model: Model<TelemetryRecord>,
    @Inject(MONGO_CONNECTION) private readonly connection: Connection,
  ) {}

  async insert(message: TelemetryMessage): Promise<void> {
    await this.model.create({
      ...message,
      recordedAt: new Date(message.recordedAt),
      receivedAt: new Date(),
    });
  }

  async aggregate(deviceId: string): Promise<DeviceAggregate> {
    const [row] = await this.model.aggregate<AggregateRow>([
      { $match: { deviceId } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          avgTemperatureC: { $avg: '$temperatureC' },
          minBatteryPct: { $min: '$batteryPct' },
          lastRecordedAt: { $max: '$recordedAt' },
        },
      },
    ]);
    if (!row) {
      return { deviceId, count: 0, avgTemperatureC: 0, minBatteryPct: 0, lastRecordedAt: '' };
    }
    return {
      deviceId,
      count: row.count,
      avgTemperatureC: row.avgTemperatureC,
      minBatteryPct: row.minBatteryPct,
      lastRecordedAt: row.lastRecordedAt.toISOString(),
    };
  }

  isConnected(): boolean {
    return this.connection.readyState === mongoose.ConnectionStates.connected;
  }
}
