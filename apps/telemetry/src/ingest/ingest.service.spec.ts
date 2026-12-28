import { attemptOf, IngestService, MAX_ATTEMPTS, TelemetryWriter } from './ingest.service.js';

const valid = {
  deviceId: 'console-001',
  temperatureC: 41.5,
  batteryPct: 87,
  firmwareVersion: '1.4.2',
  recordedAt: '2026-11-30T10:00:00.000Z',
};
const buffer = (value: unknown) => Buffer.from(JSON.stringify(value));

const storing = () => {
  const stored: unknown[] = [];
  const writer: TelemetryWriter = { insert: async (m) => void stored.push(m) };
  return { writer, stored };
};

const failing: TelemetryWriter = {
  insert: async () => {
    throw new Error('mongo is down');
  },
};

describe('IngestService', () => {
  it('stores a valid message and asks for it to be acknowledged', async () => {
    const { writer, stored } = storing();

    const outcome = await new IngestService(writer).handle(buffer(valid), 1);

    expect(outcome).toEqual({ action: 'ack' });
    expect(stored).toEqual([valid]);
  });

  it('dead-letters an invalid message at once, without storing or retrying it', async () => {
    const { writer, stored } = storing();

    const outcome = await new IngestService(writer).handle(buffer({ ...valid, batteryPct: 101 }), 1);

    expect(outcome).toEqual({
      action: 'dead-letter',
      reason: 'invalid: batteryPct must be a number between 0 and 100',
    });
    expect(stored).toEqual([]);
  });

  it('dead-letters a message that is not JSON', async () => {
    const outcome = await new IngestService(storing().writer).handle(Buffer.from('{oops'), 1);

    expect(outcome).toEqual({ action: 'dead-letter', reason: 'invalid: not valid JSON' });
  });

  it.each([1, 2])('retries with attempt %i + 1 when storage fails, instead of throwing', async (attempt) => {
    const outcome = await new IngestService(failing).handle(buffer(valid), attempt);

    expect(outcome).toEqual({ action: 'retry', attempt: attempt + 1, reason: 'mongo is down' });
  });

  it('dead-letters a message whose 3rd attempt to be stored fails', async () => {
    expect(MAX_ATTEMPTS).toBe(3);

    const outcome = await new IngestService(failing).handle(buffer(valid), 3);

    expect(outcome).toEqual({ action: 'dead-letter', reason: 'storage failed 3 times: mongo is down' });
  });

  it('dead-letters a message that arrives past the last attempt', async () => {
    const outcome = await new IngestService(failing).handle(buffer(valid), 7);

    expect(outcome).toEqual({ action: 'dead-letter', reason: 'storage failed 7 times: mongo is down' });
  });

  it('stores a message on a later attempt', async () => {
    const { writer, stored } = storing();

    expect(await new IngestService(writer).handle(buffer(valid), 3)).toEqual({ action: 'ack' });
    expect(stored).toEqual([valid]);
  });
});

describe('attemptOf', () => {
  it('counts a message without x-attempts as attempt 1', () => {
    expect(attemptOf(undefined)).toBe(1);
    expect(attemptOf({})).toBe(1);
  });

  it('reads the attempt number from x-attempts', () => {
    expect(attemptOf({ 'x-attempts': 2 })).toBe(2);
    expect(attemptOf({ 'x-attempts': '3' })).toBe(3);
  });

  it.each<[string, unknown]>([
    ['zero', 0],
    ['negative', -2],
    ['a fraction', 1.5],
    ['text', 'two'],
    ['null', null],
  ])('counts an unusable x-attempts (%s) as attempt 1', (_name, value) => {
    expect(attemptOf({ 'x-attempts': value })).toBe(1);
  });
});
