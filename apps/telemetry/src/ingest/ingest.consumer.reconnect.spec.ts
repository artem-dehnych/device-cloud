import { EventEmitter } from 'node:events';
import type { ConsumeMessage } from 'amqplib';
import { vi } from 'vitest';
import type { Config } from '../config.js';
import { IngestConsumer, QUEUE } from './ingest.consumer.js';
import { IngestService } from './ingest.service.js';
import type { TelemetryWriter } from './ingest.service.js';

/** One channel as the broker sees it: delivery tags mean something only here. */
class FakeChannel {
  closed = false;
  readonly calls: unknown[][] = [];
  assertExchange = async () => undefined;
  assertQueue = async () => undefined;
  bindQueue = async () => undefined;
  ack = (message: ConsumeMessage) => this.record('ack', message.fields.deliveryTag);
  nack = (message: ConsumeMessage) => this.record('nack', message.fields.deliveryTag);
  sendToQueue = (queue: string, _content: Buffer, _options: unknown, confirmed?: (error: unknown) => void) => {
    this.record('sendToQueue', queue);
    confirmed?.(null);
    return true;
  };

  private record(...call: unknown[]): void {
    if (this.closed) {
      throw new Error('Channel closed');
    }
    this.calls.push(call);
  }
}

/** Stands in for the connection manager: `connect()` opens a new channel, as a reconnect does. */
const broker = vi.hoisted(() => ({
  setup: undefined as undefined | ((channel: unknown) => Promise<void>),
  deliver: undefined as undefined | ((message: unknown) => void),
  current: undefined as undefined | Record<string, (...args: unknown[]) => unknown>,
}));

vi.mock('amqp-connection-manager', () => ({
  connect: () =>
    Object.assign(new EventEmitter(), {
      isConnected: () => true,
      close: async () => undefined,
      createChannel: (options: { setup: (channel: unknown) => Promise<void> }) => {
        broker.setup = options.setup;
        return {
          consume: async (_queue: string, onMessage: (message: unknown) => void) => void (broker.deliver = onMessage),
          close: async () => undefined,
          // Like the real wrapper, these act on whichever channel is open now.
          ack: (...args: unknown[]) => broker.current?.ack(...args),
          nack: (...args: unknown[]) => broker.current?.nack(...args),
          sendToQueue: async (...args: unknown[]) => broker.current?.sendToQueue(...args),
        };
      },
    }),
}));

async function connect(): Promise<FakeChannel> {
  const channel = new FakeChannel();
  broker.current = channel as never;
  await broker.setup?.(channel);
  return channel;
}

const delivery = (content: string) =>
  ({ content: Buffer.from(content), fields: { deliveryTag: 1 }, properties: { headers: {} } }) as unknown as ConsumeMessage;

const VALID = JSON.stringify({
  deviceId: 'console-001',
  temperatureC: 40,
  batteryPct: 90,
  firmwareVersion: '1.4.2',
  recordedAt: '2027-01-01T00:00:00.000Z',
});

const start = (writer: TelemetryWriter) =>
  new IngestConsumer({ rabbitmqUrl: 'amqp://unused' } as Config, new IngestService(writer)).onModuleInit();

const settled = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('IngestConsumer across a reconnect', () => {
  it('does not acknowledge a message of the old channel on the new one', async () => {
    let stored!: () => void;
    start({ insert: () => new Promise<void>((resolve) => (stored = resolve)) });

    const old = await connect();
    broker.deliver?.(delivery(VALID));
    old.closed = true;
    const fresh = await connect();
    stored();
    await settled();

    expect(fresh.calls).toEqual([]);
  });

  it('settles on the channel that delivered the message', async () => {
    start({ insert: async () => undefined });
    const channel = await connect();

    broker.deliver?.(delivery(VALID));
    await settled();
    broker.deliver?.(delivery('not json'));
    await settled();

    expect(channel.calls).toEqual([['ack', 1], ['sendToQueue', `${QUEUE}.dlq`], ['ack', 1]]);
  });
});
