import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { isIP } from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (Loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / Cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe80:')) return true; // Link-local fe80::/10
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice('::ffff:'.length);
    return isPrivateOrReservedIpv4(v4);
  }
  return false;
}

/**
 * Validates that a URL is a public http/https URL free of embedded credentials,
 * loopback/private/link-local targets, and optional self-redirect hosts.
 */
export function validateSafePublicUrl(
  rawUrl: string,
  disallowedBaseUrl?: string,
): { valid: true; parsed: URL } | { valid: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, reason: 'URL is malformed' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http and https protocols are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs with embedded credentials are not allowed' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { valid: false, reason: 'URL must contain a valid hostname' };
  }

  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, reason: 'Target hostname is not allowed' };
  }

  const ipVersion = isIP(hostname);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(hostname)) {
    return { valid: false, reason: 'Private or reserved IPv4 addresses are not allowed' };
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(hostname)) {
    return { valid: false, reason: 'Private or reserved IPv6 addresses are not allowed' };
  }

  if (disallowedBaseUrl) {
    try {
      const base = new URL(disallowedBaseUrl);
      if (parsed.origin.toLowerCase() === base.origin.toLowerCase()) {
        return { valid: false, reason: 'Shortening URLs pointing to this service is not allowed' };
      }
    } catch {
      // Ignore invalid base URL configuration
    }
  }

  return { valid: true, parsed };
}

/**
 * class-validator decorator enforcing safe public http/https URLs.
 */
export function IsSafePublicUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isSafePublicUrl',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') return false;
          return validateSafePublicUrl(value).valid;
        },
        defaultMessage(args: ValidationArguments): string {
          if (typeof args.value === 'string') {
            const check = validateSafePublicUrl(args.value);
            if (!check.valid) return check.reason;
          }
          return `${args.property} must be a valid public http:// or https:// URL`;
        },
      },
    });
  };
}
