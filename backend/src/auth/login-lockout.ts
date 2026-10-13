import { HttpException, HttpStatus } from '@nestjs/common';

/** Nombre d'échecs autorisés avant verrouillage temporaire. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Fenêtre d'observation des échecs (ms). */
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Durée du verrouillage après dépassement du seuil (ms). */
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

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

/**
 * Verrouillage anti brute-force par couple IP + compte (#63) : après
 * MAX_FAILED_ATTEMPTS échecs dans la fenêtre, même le bon mot de passe est
 * refusé pendant LOCKOUT_DURATION_MS. État en mémoire, propre au processus.
 */
export class LoginLockout {
  private readonly failures = new Map<string, FailureRecord>();

  /** Lève AccountLockedException (429) si ce couple est verrouillé. */
  assertNotLocked(ip: string, email: string): void {
    const key = this.key(ip, email);
    const record = this.failures.get(key);
    if (!record?.lockedUntil) return;
    const remainingMs = record.lockedUntil - Date.now();
    if (remainingMs > 0) throw new AccountLockedException(Math.ceil(remainingMs / 1000));
    // Verrou expiré : on repart de zéro.
    this.failures.delete(key);
  }

  recordFailure(ip: string, email: string): void {
    const key = this.key(ip, email);
    const now = Date.now();
    const record = this.failures.get(key);
    if (!record || now - record.firstFailureAt > FAILURE_WINDOW_MS) {
      this.failures.set(key, { count: 1, firstFailureAt: now, lockedUntil: null });
      return;
    }
    record.count += 1;
    if (record.count >= MAX_FAILED_ATTEMPTS) record.lockedUntil = now + LOCKOUT_DURATION_MS;
  }

  /** Connexion réussie : les échecs précédents sont oubliés. */
  reset(ip: string, email: string): void {
    this.failures.delete(this.key(ip, email));
  }

  /** Secondes restantes de verrouillage, 0 si non verrouillé. */
  remainingSeconds(ip: string, email: string): number {
    const record = this.failures.get(this.key(ip, email));
    if (!record?.lockedUntil) return 0;
    return Math.max(0, Math.ceil((record.lockedUntil - Date.now()) / 1000));
  }

  private key(ip: string, email: string): string {
    return `${ip}|${email.trim().toLowerCase()}`;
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
