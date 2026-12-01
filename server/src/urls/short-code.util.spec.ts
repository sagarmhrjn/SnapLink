import { generateShortCode, isReservedCode } from './short-code.util';

describe('short-code.util', () => {
  it('generates a base62 code of requested length', () => {
    const code = generateShortCode(7);
    expect(code).toHaveLength(7);
    expect(code).toMatch(/^[0-9a-zA-Z]+$/);
  });

  it('flags reserved codes case-insensitively', () => {
    expect(isReservedCode('api')).toBe(true);
    expect(isReservedCode('HEALTH')).toBe(true);
    expect(isReservedCode('my-link')).toBe(false);
  });
});
