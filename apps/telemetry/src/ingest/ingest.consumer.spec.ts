import type { ConsumeMessage, Options } from 'amqplib';
import { DLQ, QUEUE, settle, SettleChannel } from './ingest.consumer.js';

const message = {
  content: Buffer.from('x'),
  properties: { contentType: 'application/json', headers: { 'x-trace': 'abc' } },
} as unknown as ConsumeMessage;

const fakeChannel = (publish: () => Promise<boolean> = async () => true) => {
  const calls: unknown[][] = [];
  const channel: SettleChannel = {
    ack: (...args) => void calls.push(['ack', ...args]),
    nack: (...args) => void calls.push(['nack', ...args]),
    sendToQueue: async (queue: string, content: Buffer, options?: Options.Publish) => {
      calls.push(['sendToQueue', queue, content, options]);
      return publish();
    },
  };
  return { channel, calls };
};

describe('settle', () => {
  it('acknowledges a stored message', async () => {
    const { channel, calls } = fakeChannel();
    await settle(channel, message, { action: 'ack' });
    expect(calls).toEqual([['ack', message]]);
  });

  it('publishes a retry copy with the next attempt number, then acknowledges the original', async () => {
    const { channel, calls } = fakeChannel();
    await settle(channel, message, { action: 'retry', attempt: 2, reason: 'mongo is down' });
    expect(calls).toEqual([
      [
        'sendToQueue',
        QUEUE,
        message.content,
        expect.objectContaining({
          contentType: 'application/json',
          persistent: true,
          headers: { 'x-trace': 'abc', 'x-attempts': 2 },
        }),
      ],
      ['ack', message],
    ]);
  });

  it('publishes a dead-letter copy with its headers and the reason, then acknowledges the original', async () => {
    const { channel, calls } = fakeChannel();
    await settle(channel, message, { action: 'dead-letter', reason: 'invalid: not valid JSON' });
    expect(calls).toEqual([
      [
        'sendToQueue',
        DLQ,
        message.content,
        expect.objectContaining({
          contentType: 'application/json',
          persistent: true,
          headers: { 'x-trace': 'abc', 'x-dead-letter-reason': 'invalid: not valid JSON' },
        }),
      ],
      ['ack', message],
    ]);
  });

  it('does not acknowledge the original until the broker confirms the copy', async () => {
    let confirm!: (value: boolean) => void;
    const { channel, calls } = fakeChannel(() => new Promise((resolve) => (confirm = resolve)));

    const settling = settle(channel, message, { action: 'dead-letter', reason: 'bad' });
    await Promise.resolve();
    expect(calls.map((call) => call[0])).toEqual(['sendToQueue']);

    confirm(true);
    await settling;
    expect(calls.map((call) => call[0])).toEqual(['sendToQueue', 'ack']);
  });

  it('returns the original to the queue when the broker does not confirm the copy', async () => {
    const { channel, calls } = fakeChannel(async () => {
      throw new Error('nacked by broker');
    });

    await expect(settle(channel, message, { action: 'retry', attempt: 2, reason: 'x' })).rejects.toThrow(
      'nacked by broker',
    );
    expect(calls.map((call) => call[0])).toEqual(['sendToQueue', 'nack']);
    expect(calls[1]).toEqual(['nack', message, false, true]);
  });
});
