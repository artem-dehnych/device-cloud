import type { ConsumeMessage } from 'amqplib';
import { settle, SettleChannel } from './ingest.consumer.js';

const message = { content: Buffer.from('x') } as ConsumeMessage;

const fakeChannel = () => {
  const calls: unknown[][] = [];
  const channel: SettleChannel = {
    ack: (...args) => void calls.push(['ack', ...args]),
    nack: (...args) => void calls.push(['nack', ...args]),
  };
  return { channel, calls };
};

describe('settle', () => {
  it('acknowledges a stored message', () => {
    const { channel, calls } = fakeChannel();
    settle(channel, message, { action: 'ack' });
    expect(calls).toEqual([['ack', message]]);
  });

  it('nacks an invalid message without requeueing it', () => {
    const { channel, calls } = fakeChannel();
    settle(channel, message, { action: 'reject', reason: 'bad' });
    expect(calls).toEqual([['nack', message, false, false]]);
  });

  it('nacks a message that could not be stored and requeues it', () => {
    const { channel, calls } = fakeChannel();
    settle(channel, message, { action: 'requeue', reason: 'mongo is down' });
    expect(calls).toEqual([['nack', message, false, true]]);
  });
});
