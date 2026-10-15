import { describe, expect, it } from 'vitest';
import { rateLimitKey } from './client-key';

describe('rateLimitKey (#63)', () => {
  it('garde une IPv4 telle quelle', () => {
    expect(rateLimitKey('203.0.113.7')).toBe('203.0.113.7');
  });

  it('regroupe les IPv6 d’un même préfixe /64', () => {
    const key = rateLimitKey('2001:db8:abcd:12::1');
    expect(key).toBe('2001:db8:abcd:12::/64');
    expect(rateLimitKey('2001:db8:abcd:12:ffff:1:2:3')).toBe(key);
    expect(rateLimitKey('2001:DB8:ABCD:0012::9')).toBe(key);
    expect(rateLimitKey('2001:db8:abcd:13::1')).not.toBe(key);
  });

  it('ramène une IPv4 encapsulée à l’IPv4', () => {
    expect(rateLimitKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(rateLimitKey('::ffff:cb00:7107')).toBe('203.0.113.7');
    expect(rateLimitKey('64:ff9b::203.0.113.7')).toBe('203.0.113.7');
    expect(rateLimitKey('64:ff9b::198.51.100.1')).not.toBe(rateLimitKey('64:ff9b::203.0.113.7'));
  });

  it('laisse inchangée une valeur qui n’est pas une IP', () => {
    expect(rateLimitKey('inconnu')).toBe('inconnu');
  });
});
