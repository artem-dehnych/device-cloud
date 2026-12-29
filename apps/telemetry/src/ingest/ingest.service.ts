import { Inject, Injectable } from '@nestjs/common';
import { parseTelemetryMessage, TelemetryMessage } from './telemetry-message.js';

export interface TelemetryWriter {
  insert(message: TelemetryMessage): Promise<void>;
}

export const TELEMETRY_WRITER = Symbol('TELEMETRY_WRITER');

/** Header carrying the attempt number of a delivery, starting at 1. */
export const ATTEMPTS_HEADER = 'x-attempts';
/** How many times a message may fail to be stored before it is dead-lettered. */
export const MAX_ATTEMPTS = 3;

/** What the consumer should do with one delivery. */
export type IngestOutcome =
  | { action: 'ack' }
  /** Storage failed for a reason outside the message; publish it again as `attempt`. */
  | { action: 'retry'; attempt: number; reason: string }
  /** The message will not be processed; park it in the dead-letter queue for a person. */
  | { action: 'dead-letter'; reason: string };

/** The attempt number of a delivery. A missing or unusable header counts as attempt 1. */
export function attemptOf(headers: Record<string, unknown> | undefined): number {
  const raw = headers?.[ATTEMPTS_HEADER];
  const value = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : 1;
}

@Injectable()
export class IngestService {
  constructor(@Inject(TELEMETRY_WRITER) private readonly writer: TelemetryWriter) {}

  async handle(content: Buffer, attempt: number): Promise<IngestOutcome> {
    const parsed = parseTelemetryMessage(content);
    if (!parsed.ok) {
      return { action: 'dead-letter', reason: `invalid: ${parsed.reason}` };
    }
    try {
      await this.writer.insert(parsed.value);
      return { action: 'ack' };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (attempt >= MAX_ATTEMPTS) {
        return { action: 'dead-letter', reason: `storage failed ${attempt} times: ${reason}` };
      }
      return { action: 'retry', attempt: attempt + 1, reason };
    }
  }
}
