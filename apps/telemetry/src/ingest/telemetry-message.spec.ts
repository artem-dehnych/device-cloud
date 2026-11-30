import { parseTelemetryMessage } from './telemetry-message.js';

const valid = {
  deviceId: 'console-001',
  temperatureC: 41.5,
  batteryPct: 87,
  firmwareVersion: '1.4.2',
  recordedAt: '2026-11-30T10:00:00.000Z',
};

const parse = (input: unknown) =>
  parseTelemetryMessage(Buffer.isBuffer(input) ? input : Buffer.from(JSON.stringify(input)));

describe('parseTelemetryMessage', () => {
  it('accepts a valid message', () => {
    expect(parse(valid)).toEqual({ ok: true, value: valid });
  });

  it('accepts the boundary values', () => {
    expect(parse({ ...valid, temperatureC: -40, batteryPct: 0 }).ok).toBe(true);
    expect(parse({ ...valid, temperatureC: 125, batteryPct: 100 }).ok).toBe(true);
  });

  it('drops fields that are not part of the contract', () => {
    expect(parse({ ...valid, extra: 'x' })).toEqual({ ok: true, value: valid });
  });

  it.each<[string, unknown]>([
    ['not json', Buffer.from('{oops')],
    ['a json array', []],
    ['json null', null],
    ['missing deviceId', { ...valid, deviceId: undefined }],
    ['deviceId with bad chars', { ...valid, deviceId: 'Console 1' }],
    ['deviceId longer than 64', { ...valid, deviceId: 'a'.repeat(65) }],
    ['temperature as a string', { ...valid, temperatureC: '41.5' }],
    ['temperature below -40', { ...valid, temperatureC: -41 }],
    ['temperature above 125', { ...valid, temperatureC: 126 }],
    ['battery above 100', { ...valid, batteryPct: 101 }],
    ['battery below 0', { ...valid, batteryPct: -1 }],
    ['empty firmwareVersion', { ...valid, firmwareVersion: '' }],
    ['recordedAt not a date', { ...valid, recordedAt: 'yesterday' }],
  ])('rejects %s', (_name, input) => {
    const result = parse(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).not.toBe('');
    }
  });
});
