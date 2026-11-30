// mongoose is CommonJS: only its default export is reachable from ESM at runtime.
import mongoose from 'mongoose';

export const TELEMETRY_COLLECTION = 'telemetry';
export const TELEMETRY_MODEL = 'TelemetryRecord';

export interface TelemetryRecord {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  recordedAt: Date;
  receivedAt: Date;
}

export const TelemetryRecordSchema = new mongoose.Schema<TelemetryRecord>(
  {
    deviceId: { type: String, required: true },
    temperatureC: { type: Number, required: true },
    batteryPct: { type: Number, required: true },
    firmwareVersion: { type: String, required: true },
    recordedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
  },
  { versionKey: false },
);

TelemetryRecordSchema.index({ deviceId: 1, recordedAt: -1 });
