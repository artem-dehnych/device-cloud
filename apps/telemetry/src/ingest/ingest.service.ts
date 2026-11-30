import { Inject, Injectable } from '@nestjs/common';
import { parseTelemetryMessage, TelemetryMessage } from './telemetry-message.js';

export interface TelemetryWriter {
  insert(message: TelemetryMessage): Promise<void>;
}

export const TELEMETRY_WRITER = Symbol('TELEMETRY_WRITER');

/** What the consumer should tell the broker about one delivery. */
export type IngestOutcome =
  | { action: 'ack' }
  /** The message can never be processed; do not deliver it again. */
  | { action: 'reject'; reason: string }
  /** Processing failed for a reason outside the message; deliver it again. */
  | { action: 'requeue'; reason: string };

@Injectable()
export class IngestService {
  constructor(@Inject(TELEMETRY_WRITER) private readonly writer: TelemetryWriter) {}

  async handle(content: Buffer): Promise<IngestOutcome> {
    const parsed = parseTelemetryMessage(content);
    if (!parsed.ok) {
      return { action: 'reject', reason: parsed.reason };
    }
    try {
      await this.writer.insert(parsed.value);
      return { action: 'ack' };
    } catch (error) {
      return { action: 'requeue', reason: error instanceof Error ? error.message : String(error) };
    }
  }
}
