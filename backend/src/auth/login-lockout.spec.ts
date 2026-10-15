import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_FAILURE_THRESHOLD,
  AccountLockedException,
  FAILURE_WINDOW_MS,
  LoginLockout,
  MAX_FAILED_ATTEMPTS,
  TRUSTED_CLIENT_TTL_MS,
} from './login-lockout';

const EMAIL = 'cible@example.test';

/** Échecs consécutifs ; `ip(i)` donne l'adresse de chaque tentative. */
function failFrom(lockout: LoginLockout, count: number, ip: (i: number) => string) {
  for (let i = 0; i < count; i++) lockout.begin(ip(i), EMAIL).fail();
}

function retryAfterOf(action: () => unknown): number {
  try {
    action();
  } catch (error) {
    if (error instanceof AccountLockedException) return error.retryAfterSeconds;
    throw error;
  }
  return 0;
}

describe('LoginLockout (#63)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('verrouille un couple IP + compte après le seuil, même avec le bon mot de passe', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, MAX_FAILED_ATTEMPTS, () => '203.0.113.1');
    expect(() => lockout.begin('203.0.113.1', EMAIL)).toThrow(AccountLockedException);
    expect(() => lockout.begin('203.0.113.2', EMAIL).end()).not.toThrow();
  });

  it('compte toutes les adresses d’un même /64 IPv6 comme un seul client', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, MAX_FAILED_ATTEMPTS, (i) => `2001:db8:1:2::${i + 1}`);
    expect(() => lockout.begin('2001:db8:1:2::ffff', EMAIL)).toThrow(AccountLockedException);
  });

  it('limite une attaque distribuée sur un compte, sans bloquer un client déjà connu', () => {
    const lockout = new LoginLockout();
    lockout.begin('192.0.2.10', EMAIL).succeed();
    failFrom(lockout, ACCOUNT_FAILURE_THRESHOLD, (i) => `198.51.100.${i}`);
    const retryAfter = retryAfterOf(() => lockout.begin('192.0.2.200', EMAIL));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(FAILURE_WINDOW_MS / 1000);
    // Le propriétaire, depuis une IP où il s'est déjà connecté, n'est pas bloqué.
    expect(() => lockout.begin('192.0.2.10', EMAIL).end()).not.toThrow();
    // Un autre compte n'est pas concerné.
    expect(() => lockout.begin('192.0.2.200', 'autre@example.test').end()).not.toThrow();
  });

  it('compte les tentatives simultanées pour ne jamais dépasser la limite du compte', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, ACCOUNT_FAILURE_THRESHOLD - 1, (i) => `198.51.100.${i}`);
    const pending = lockout.begin('192.0.2.1', EMAIL);
    // Mot de passe encore en cours de vérification : l'emplacement restant est pris.
    expect(() => lockout.begin('192.0.2.2', EMAIL)).toThrow(AccountLockedException);
    pending.end();
    expect(() => lockout.begin('192.0.2.2', EMAIL).end()).not.toThrow();
  });

  it('libère la limite au fil de la fenêtre glissante', () => {
    const lockout = new LoginLockout();
    failFrom(lockout, ACCOUNT_FAILURE_THRESHOLD, (i) => `198.51.100.${i}`);
    expect(() => lockout.begin('192.0.2.3', EMAIL)).toThrow(AccountLockedException);
    vi.setSystemTime(Date.now() + FAILURE_WINDOW_MS + 1);
    expect(() => lockout.begin('192.0.2.3', EMAIL).end()).not.toThrow();
  });

  it('reconnaît pendant 30 jours un client qui s’est connecté au compte', () => {
    const lockout = new LoginLockout();
    lockout.begin('192.0.2.10', EMAIL).fail();
    expect(lockout.isKnownClient('192.0.2.10', EMAIL)).toBe(false);
    lockout.begin('192.0.2.10', EMAIL).succeed();
    expect(lockout.isKnownClient('192.0.2.10', ` ${EMAIL.toUpperCase()} `)).toBe(true);
    expect(lockout.isKnownClient('192.0.2.11', EMAIL)).toBe(false);
    expect(lockout.isKnownClient('192.0.2.10', 'autre@example.test')).toBe(false);
    vi.setSystemTime(Date.now() + TRUSTED_CLIENT_TTL_MS);
    expect(lockout.isKnownClient('192.0.2.10', EMAIL)).toBe(false);
  });

  it('ignore un second verdict sur la même tentative', () => {
    const lockout = new LoginLockout();
    const attempt = lockout.begin('203.0.113.9', EMAIL);
    attempt.fail();
    attempt.fail();
    attempt.end();
    for (let i = 0; i < MAX_FAILED_ATTEMPTS - 2; i++) lockout.begin('203.0.113.9', EMAIL).fail();
    // 4 échecs comptés, pas 5 : le couple n'est pas encore verrouillé.
    expect(() => lockout.begin('203.0.113.9', EMAIL).end()).not.toThrow();
  });
});
