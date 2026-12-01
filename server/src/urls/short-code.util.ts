import { randomInt } from 'crypto';

const BASE62_ALPHABET =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const RESERVED_CODES = new Set([
  'api',
  'health',
  'metrics',
  'docs',
  'favicon.ico',
  'robots.txt',
]);

/**
 * Generates a cryptographically uniform Base62 short code of the given length.
 */
export function generateShortCode(length = 7): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += BASE62_ALPHABET[randomInt(BASE62_ALPHABET.length)];
  }
  return RESERVED_CODES.has(code.toLowerCase()) ? generateShortCode(length) : code;
}

export function isReservedCode(code: string): boolean {
  return RESERVED_CODES.has(code.toLowerCase());
}
