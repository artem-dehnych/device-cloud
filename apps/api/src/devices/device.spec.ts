import { parseRegisterDevice } from './device.js';

const valid = { deviceId: 'console-001', name: 'Living room console', firmwareVersion: '1.4.2' };

describe('parseRegisterDevice', () => {
  it('accepts a valid registration', () => {
    expect(parseRegisterDevice(valid)).toEqual({ ok: true, value: valid });
  });

  it('accepts a name of exactly 100 characters', () => {
    expect(parseRegisterDevice({ ...valid, name: 'n'.repeat(100) }).ok).toBe(true);
  });

  it.each<[string, unknown, string]>([
    ['a non-object body', 'text', 'body must be a JSON object'],
    ['a missing deviceId', { ...valid, deviceId: undefined }, 'deviceId must match [a-z0-9-]{1,64}'],
    ['a deviceId with bad characters', { ...valid, deviceId: 'Bad Id' }, 'deviceId must match [a-z0-9-]{1,64}'],
    ['a deviceId longer than 64', { ...valid, deviceId: 'a'.repeat(65) }, 'deviceId must match [a-z0-9-]{1,64}'],
    ['an empty name', { ...valid, name: '' }, 'name must be a string of 1-100 characters'],
    ['a name longer than 100', { ...valid, name: 'n'.repeat(101) }, 'name must be a string of 1-100 characters'],
    ['an empty firmwareVersion', { ...valid, firmwareVersion: '' }, 'firmwareVersion must be a non-empty string'],
    ['an unknown field', { ...valid, admin: true }, 'unknown field: admin'],
  ])('rejects %s', (_name, body, message) => {
    expect(parseRegisterDevice(body)).toEqual({ ok: false, errors: [message] });
  });

  it('reports every problem at once', () => {
    const result = parseRegisterDevice({ deviceId: 'Bad Id', name: '', firmwareVersion: '1.0.0' });
    expect(result).toEqual({
      ok: false,
      errors: ['deviceId must match [a-z0-9-]{1,64}', 'name must be a string of 1-100 characters'],
    });
  });
});
