import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_COOLDOWN_MS,
  ACCOUNT_FAILURE_THRESHOLD,
  AccountLockedException,
  LoginLockout,
  MAX_FAILED_ATTEMPTS,
} from './login-lockout';

const EMAIL = 'cible@example.test';

function failFrom(lockout: LoginLockout, count: number, ip = (i: number) => `198.51.100.${i % 250}`) {
  for (let i = 0; i < count; i++) {
    lockout.assertNotLocked(ip(i), EMAIL);
    lockout.recordFailure(ip(i), EMAIL);
  }
}

describe('LoginLockout (#63)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('verrouille un couple IP + compte après le seuil', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, MAX_FAILED_ATTEMPTS, () => '203.0.113.1');
    expect(() => lockout.assertNotLocked('203.0.113.1', EMAIL)).toThrow(AccountLockedException);
    expect(() => lockout.assertNotLocked('203.0.113.2', EMAIL)).not.toThrow();
  });

  it('compte toutes les adresses d’un même /64 IPv6 comme un seul client', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, MAX_FAILED_ATTEMPTS, (i) => `2001:db8:1:2::${i + 1}`);
    expect(() => lockout.assertNotLocked('2001:db8:1:2::ffff', EMAIL)).toThrow(AccountLockedException);
  });

  it('ralentit une attaque distribuée sur un compte sans le bloquer durablement', () => {
    const lockout = new LoginLockout();
    // Chaque IP reste sous son propre seuil, mais le compte cumule les échecs.
    failFrom(lockout, ACCOUNT_FAILURE_THRESHOLD, (i) => `198.51.100.${i}`);
    let retryAfter = 0;
    try {
      lockout.assertNotLocked('192.0.2.200', EMAIL);
    } catch (error) {
      retryAfter = (error as AccountLockedException).retryAfterSeconds;
    }
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(ACCOUNT_COOLDOWN_MS / 1000);
    // Un autre compte n'est pas concerné.
    expect(() => lockout.assertNotLocked('192.0.2.200', 'autre@example.test')).not.toThrow();
    // Une tentative redevient possible après le délai.
    vi.setSystemTime(Date.now() + ACCOUNT_COOLDOWN_MS + 1);
    expect(() => lockout.assertNotLocked('192.0.2.200', EMAIL)).not.toThrow();
  });

  it('oublie les échecs du compte après une connexion réussie', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, ACCOUNT_FAILURE_THRESHOLD, (i) => `198.51.100.${i}`);
    vi.setSystemTime(Date.now() + ACCOUNT_COOLDOWN_MS + 1);
    lockout.reset('192.0.2.200', EMAIL);
    lockout.recordFailure('192.0.2.201', EMAIL);
    expect(() => lockout.assertNotLocked('192.0.2.202', EMAIL)).not.toThrow();
  });
});
