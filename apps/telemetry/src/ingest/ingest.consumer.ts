import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AmqpConnectionManager, ChannelWrapper, connect } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { CONFIG } from '../config.js';
import type { Config } from '../config.js';
import { IngestOutcome, IngestService } from './ingest.service.js';

export const EXCHANGE = 'telemetry';
export const QUEUE = 'telemetry.ingest';
export const BINDING_KEY = 'device.*.telemetry';
const PREFETCH = 10;
/** Keeps a storage outage from turning redelivery into a busy loop. */
const REQUEUE_DELAY_MS = 1000;

export interface SettleChannel {
  ack(message: ConsumeMessage): void;
  nack(message: ConsumeMessage, allUpTo?: boolean, requeue?: boolean): void;
}

export function settle(channel: SettleChannel, message: ConsumeMessage, outcome: IngestOutcome): void {
  switch (outcome.action) {
    case 'ack':
      channel.ack(message);
      return;
    case 'reject':
      channel.nack(message, false, false);
      return;
    case 'requeue':
      channel.nack(message, false, true);
      return;
  }
}

@Injectable()
export class IngestConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestConsumer.name);
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;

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
    const channel = this.channel;
    if (!channel) {
      return;
    }
    const outcome = await this.ingest.handle(message.content);
    if (outcome.action === 'reject') {
      this.logger.warn(`rejected message: ${outcome.reason}`);
    }
    if (outcome.action === 'requeue') {
      this.logger.error(`could not store message, requeueing: ${outcome.reason}`);
      await new Promise((resolve) => setTimeout(resolve, REQUEUE_DELAY_MS));
    }
    try {
      settle(channel, message, outcome);
    } catch (error) {
      // The channel closed while we were working; the broker redelivers unacked messages.
      this.logger.warn(`could not settle message: ${(error as Error).message}`);
    }
  }
}
