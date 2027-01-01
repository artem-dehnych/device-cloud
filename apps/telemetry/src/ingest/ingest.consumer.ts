import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AmqpConnectionManager, ChannelWrapper, connect } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage, Options } from 'amqplib';
import { CONFIG } from '../config.js';
import type { Config } from '../config.js';
import { ATTEMPTS_HEADER, attemptOf, IngestOutcome, IngestService } from './ingest.service.js';

export const EXCHANGE = 'telemetry';
export const QUEUE = 'telemetry.ingest';
export const BINDING_KEY = 'device.*.telemetry';
/** Messages that are invalid or could not be stored, for a person to inspect. */
export const DLQ = 'telemetry.ingest.dlq';
export const DEAD_LETTER_REASON_HEADER = 'x-dead-letter-reason';
const PREFETCH = 10;
/** Keeps a storage outage from turning retries into a busy loop. */
const RETRY_DELAY_MS = 1000;

export interface SettleChannel {
  ack(message: ConsumeMessage): void;
  nack(message: ConsumeMessage, allUpTo?: boolean, requeue?: boolean): void;
  /** Resolves once the broker confirms the message, rejects if it does not. */
  sendToQueue(queue: string, content: Buffer, options?: Options.Publish): Promise<boolean>;
}

/** The properties of a delivery, with `headers` replaced, as options for publishing a copy. */
function copyOptions(message: ConsumeMessage, headers: Record<string, unknown>): Options.Publish {
  const { contentType, contentEncoding, correlationId, messageId, timestamp, type, appId, priority } =
    message.properties;
  return {
    contentType,
    contentEncoding,
    correlationId,
    messageId,
    timestamp,
    type,
    appId,
    priority,
    persistent: true,
    headers: { ...message.properties.headers, ...headers },
  };
}

/**
 * Carries out an outcome. A retry or dead-letter copy is published to its queue
 * directly, and the original is acknowledged only once the broker confirms the copy:
 * a crash in between can duplicate a message but never lose it. If the copy is not
 * confirmed, the original goes back to the queue and the error is rethrown.
 */
export async function settle(channel: SettleChannel, message: ConsumeMessage, outcome: IngestOutcome): Promise<void> {
  if (outcome.action === 'ack') {
    channel.ack(message);
    return;
  }
  const [queue, headers] =
    outcome.action === 'retry'
      ? [QUEUE, { [ATTEMPTS_HEADER]: outcome.attempt }]
      : [DLQ, { [DEAD_LETTER_REASON_HEADER]: outcome.reason }];
  try {
    await channel.sendToQueue(queue, message.content, copyOptions(message, headers));
  } catch (error) {
    channel.nack(message, false, true);
    throw error;
  }
  channel.ack(message);
}

/**
 * Settles on the channel that delivered the message. A delivery tag means nothing on
 * another channel, and the connection manager's own ack() goes to whichever channel is
 * open now. Once this channel has closed its calls fail, and the broker redelivers.
 */
function settleOn(channel: ConfirmChannel): SettleChannel {
  return {
    ack: (message) => channel.ack(message),
    nack: (message, allUpTo, requeue) => channel.nack(message, allUpTo, requeue),
    sendToQueue: (queue, content, options = {}) =>
      new Promise((resolve, reject) => {
        channel.sendToQueue(queue, content, options, (error: unknown) => (error ? reject(error) : resolve(true)));
      }),
  };
}

@Injectable()
export class IngestConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestConsumer.name);
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;
  /** The open channel. Replaced on every reconnect, before the new one delivers anything. */
  private current?: SettleChannel;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly ingest: IngestService,
  ) {}

  /**
   * Does not wait for the broker: the manager keeps reconnecting in the
   * background, and readiness reports the state through isConnected().
   */
  onModuleInit(): void {
    this.connection = connect([this.config.rabbitmqUrl]);
    this.connection.on('connect', () => this.logger.log('connected to RabbitMQ'));
    this.connection.on('disconnect', ({ err }) => this.logger.warn(`RabbitMQ disconnected: ${err?.message}`));
    this.connection.on('connectFailed', ({ err }) => this.logger.warn(`RabbitMQ connect failed: ${err?.message}`));

    this.channel = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        await channel.bindQueue(QUEUE, EXCHANGE, BINDING_KEY);
        await channel.assertQueue(DLQ, { durable: true });
        this.current = settleOn(channel);
      },
    });
    void this.channel
      .consume(QUEUE, (message) => void this.onMessage(message), { noAck: false, prefetch: PREFETCH })
      .catch((error: Error) => this.logger.error(`consume failed: ${error.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    await this.connection?.close();
  }

  isConnected(): boolean {
    return this.connection?.isConnected() ?? false;
  }

  private async onMessage(message: ConsumeMessage): Promise<void> {
    // Read before the first await: this is still the channel that delivered the message.
    const channel = this.current;
    if (!channel) {
      return;
    }
    const attempt = attemptOf(message.properties.headers);
    const outcome = await this.ingest.handle(message.content, attempt);
    if (outcome.action === 'dead-letter') {
      this.logger.warn(`dead-lettering message: ${outcome.reason}`);
    }
    if (outcome.action === 'retry') {
      this.logger.error(`could not store message on attempt ${attempt}, retrying: ${outcome.reason}`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
    try {
      await settle(channel, message, outcome);
    } catch (error) {
      // The copy was not confirmed or the channel closed; the broker redelivers unacked messages.
      this.logger.warn(`could not settle message: ${(error as Error).message}`);
    }
  }
}
