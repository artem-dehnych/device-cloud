import type { Connection } from 'mongoose';
import type { Reading, TelemetryReader } from './telemetry.ports.js';

interface TelemetryDocument {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  recordedAt: Date;
}

/** Reads the collection the telemetry service writes; this service never writes to it. */
export class MongoTelemetryReader implements TelemetryReader {
  constructor(private readonly connection: Connection) {}

  async latest(deviceId: string, limit: number): Promise<Reading[]> {
    const documents = await this.connection
      .collection<TelemetryDocument>('telemetry')
      .find({ deviceId }, { projection: { _id: 0, receivedAt: 0 } })
      .sort({ recordedAt: -1 })
      .limit(limit)
      .toArray();
    return documents.map((document) => ({
      deviceId: document.deviceId,
      temperatureC: document.temperatureC,
      batteryPct: document.batteryPct,
      firmwareVersion: document.firmwareVersion,
      recordedAt: document.recordedAt.toISOString(),
    }));
  }
}
