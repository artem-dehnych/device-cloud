import { parseLimit } from './parse-limit.js';

describe('parseLimit', () => {
  it('defaults to 50', () => {
    expect(parseLimit(undefined)).toBe(50);
  });

  it.each([
    ['1', 1],
    ['200', 200],
  ])('accepts %s', (raw, expected) => {
    expect(parseLimit(raw)).toBe(expected);
  });

  it.each(['0', '201', '-1', 'abc', '1.5', '', '10abc'])('rejects %j', (raw) => {
    expect(parseLimit(raw)).toBeNull();
  });
});
