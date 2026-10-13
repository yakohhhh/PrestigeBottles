import { HttpException, HttpStatus } from '@nestjs/common';
import { rateLimitKey } from '../common/client-key';

/** Nombre d'échecs autorisés avant verrouillage temporaire. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Fenêtre d'observation des échecs (ms). */
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Durée du verrouillage après dépassement du seuil (ms). */
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
/**
 * Échecs tolérés sur un même compte, toutes IP confondues, dans la fenêtre :
 * au-delà, une seule tentative par minute est acceptée pour ce compte.
 */
export const ACCOUNT_FAILURE_THRESHOLD = 20;
/** Délai imposé entre deux tentatives sur un compte visé par plusieurs IP (ms). */
export const ACCOUNT_COOLDOWN_MS = 60 * 1000;
/** Au-delà, les entrées expirées sont purgées pour borner la mémoire. */
const MAX_TRACKED = 10_000;

/**
 * Exception 429 dédiée au verrouillage de compte : le filtre d'exceptions la
 * sérialise telle quelle et le header Retry-After est posé à partir de `retryAfter`.
 */
export class AccountLockedException extends HttpException {
  constructor(public readonly retryAfterSeconds: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Trop de tentatives échouées. Réessayez dans ${Math.ceil(retryAfterSeconds / 60)} minute(s).`,
        retryAfter: retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

interface FailureRecord {
  count: number;
  firstFailureAt: number;
  lockedUntil: number | null;
}

interface AccountRecord {
  count: number;
  firstFailureAt: number;
  nextAttemptAt: number;
}

/**
 * Protection anti brute-force des connexions (#63), en mémoire et propre au processus :
 *
 * - par couple IP + compte : après MAX_FAILED_ATTEMPTS échecs dans la fenêtre, même
 *   le bon mot de passe est refusé pendant LOCKOUT_DURATION_MS ;
 * - par compte, toutes IP confondues : après ACCOUNT_FAILURE_THRESHOLD échecs, une
 *   seule tentative par minute. Une attaque distribuée sur un compte est ainsi
 *   ralentie sans permettre de bloquer durablement son propriétaire.
 *
 * Les IPv6 sont regroupées par /64 (voir rateLimitKey).
 */
export class LoginLockout {
  private readonly failures = new Map<string, FailureRecord>();
  private readonly accounts = new Map<string, AccountRecord>();

  /** Lève AccountLockedException (429) si ce couple ou ce compte est verrouillé. */
  assertNotLocked(ip: string, email: string): void {
    const now = Date.now();
    const key = this.key(ip, email);
    const record = this.failures.get(key);
    if (record?.lockedUntil) {
      const remainingMs = record.lockedUntil - now;
      if (remainingMs > 0) throw new AccountLockedException(Math.ceil(remainingMs / 1000));
      // Verrou expiré : on repart de zéro.
      this.failures.delete(key);
    }
    const account = this.accounts.get(this.account(email));
    if (account && account.nextAttemptAt > now) {
      throw new AccountLockedException(Math.ceil((account.nextAttemptAt - now) / 1000));
    }
  }

  recordFailure(ip: string, email: string): void {
    const now = Date.now();
    this.prune(now);
    const key = this.key(ip, email);
    const record = this.failures.get(key);
    if (!record || now - record.firstFailureAt > FAILURE_WINDOW_MS) {
      this.failures.set(key, { count: 1, firstFailureAt: now, lockedUntil: null });
    } else {
      record.count += 1;
      if (record.count >= MAX_FAILED_ATTEMPTS) record.lockedUntil = now + LOCKOUT_DURATION_MS;
    }

    const accountKey = this.account(email);
    const account = this.accounts.get(accountKey);
    if (!account || now - account.firstFailureAt > FAILURE_WINDOW_MS) {
      this.accounts.set(accountKey, { count: 1, firstFailureAt: now, nextAttemptAt: 0 });
    } else {
      account.count += 1;
      if (account.count >= ACCOUNT_FAILURE_THRESHOLD) account.nextAttemptAt = now + ACCOUNT_COOLDOWN_MS;
    }
  }

  /** Connexion réussie : les échecs précédents sont oubliés. */
  reset(ip: string, email: string): void {
    this.failures.delete(this.key(ip, email));
    this.accounts.delete(this.account(email));
  }

  /** Secondes restantes de verrouillage, 0 si non verrouillé. */
  remainingSeconds(ip: string, email: string): number {
    const record = this.failures.get(this.key(ip, email));
    if (!record?.lockedUntil) return 0;
    return Math.max(0, Math.ceil((record.lockedUntil - Date.now()) / 1000));
  }

  private key(ip: string, email: string): string {
    return `${rateLimitKey(ip)}|${this.account(email)}`;
  }

  private account(email: string): string {
    return email.trim().toLowerCase();
  }

  private prune(now: number): void {
    if (this.failures.size >= MAX_TRACKED) {
      for (const [key, record] of this.failures) {
        if ((record.lockedUntil ?? 0) <= now && now - record.firstFailureAt > FAILURE_WINDOW_MS) this.failures.delete(key);
      }
    }
    if (this.accounts.size >= MAX_TRACKED) {
      for (const [key, record] of this.accounts) {
        if (record.nextAttemptAt <= now && now - record.firstFailureAt > FAILURE_WINDOW_MS) this.accounts.delete(key);
      }
    }
  }
}

/**
 * Instance unique par processus : dans Next, les routes de connexion Supabase
 * (`/api/auth/login`) et le backend embarqué (`/backend-api/auth/login`)
 * partagent les mêmes verrous, quel que soit le point d'entrée utilisé.
 */
export function sharedLoginLockout(): LoginLockout {
  const holder = globalThis as typeof globalThis & { __pbLoginLockout?: LoginLockout };
  holder.__pbLoginLockout ??= new LoginLockout();
  return holder.__pbLoginLockout;
}
