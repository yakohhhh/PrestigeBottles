import { HttpException, HttpStatus } from '@nestjs/common';
import { rateLimitKey } from '../common/client-key';

/** Nombre d'échecs autorisés avant verrouillage temporaire. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Fenêtre d'observation des échecs (ms). */
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Durée du verrouillage après dépassement du seuil (ms). */
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
/** Échecs (et tentatives en cours) acceptés sur un même compte, toutes IP confondues, par fenêtre glissante. */
export const ACCOUNT_FAILURE_THRESHOLD = 20;
/** Durée pendant laquelle une IP qui s'est connectée avec succès à un compte reste reconnue (ms). */
export const TRUSTED_CLIENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Au-delà, les entrées expirées sont purgées pour borner la mémoire : en deçà, rien
 * n'est effacé avant le redémarrage du processus (politique de confidentialité, #321).
 */
export const MAX_TRACKED = 10_000;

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
  /** Horodatages des échecs récents, toutes IP confondues. */
  failures: number[];
  /** Tentatives en cours de vérification (mot de passe en cours de contrôle). */
  inFlight: number;
}

/** Une tentative de connexion enregistrée par {@link LoginLockout.begin}. */
export interface LoginAttempt {
  /** Identifiants refusés. */
  fail(): void;
  /** Connexion réussie. */
  succeed(): void;
  /** Fin sans verdict (erreur technique) ; sans effet si fail/succeed a été appelé. */
  end(): void;
}

/**
 * Protection anti brute-force des connexions (#63), en mémoire et propre au processus :
 *
 * - par couple IP + compte : après MAX_FAILED_ATTEMPTS échecs dans la fenêtre, même
 *   le bon mot de passe est refusé pendant LOCKOUT_DURATION_MS ;
 * - par compte, toutes IP confondues : au plus ACCOUNT_FAILURE_THRESHOLD échecs par
 *   fenêtre glissante, tentatives en cours comprises (des requêtes simultanées ne
 *   peuvent pas dépasser la limite). Une IP qui s'est déjà connectée avec succès à
 *   ce compte n'est pas concernée : une attaque distribuée ne bloque pas le
 *   propriétaire depuis ses appareils habituels.
 *
 * Les IPv6 sont regroupées par /64 (voir rateLimitKey).
 */
export class LoginLockout {
  private readonly failures = new Map<string, FailureRecord>();
  private readonly accounts = new Map<string, AccountRecord>();
  private readonly trusted = new Map<string, number>();

  /**
   * Vérifie les verrous (429 sinon) puis réserve la tentative. Le résultat doit
   * être signalé sur l'objet renvoyé ; appeler `end()` dans un `finally`.
   */
  begin(ip: string, email: string): LoginAttempt {
    const now = Date.now();
    const key = this.key(ip, email);
    const record = this.failures.get(key);
    if (record?.lockedUntil) {
      const remainingMs = record.lockedUntil - now;
      if (remainingMs > 0) throw new AccountLockedException(Math.ceil(remainingMs / 1000));
      // Verrou expiré : on repart de zéro.
      this.failures.delete(key);
    }

    const knownClient = this.isKnownClient(ip, email, now);
    const accountKey = this.account(email);
    let reserved = false;
    if (!knownClient) {
      const account = this.accountRecord(accountKey, now);
      if (account.failures.length + account.inFlight >= ACCOUNT_FAILURE_THRESHOLD) {
        const oldest = account.failures[0];
        const retryAfterMs = oldest === undefined ? 60_000 : Math.max(1_000, oldest + FAILURE_WINDOW_MS - now);
        throw new AccountLockedException(Math.ceil(retryAfterMs / 1000));
      }
      // Réservation synchrone, avant la vérification asynchrone du mot de passe.
      account.inFlight += 1;
      reserved = true;
    }

    let settled = false;
    const release = () => {
      if (!reserved) return;
      reserved = false;
      const account = this.accounts.get(accountKey);
      if (account) account.inFlight = Math.max(0, account.inFlight - 1);
    };
    return {
      fail: () => {
        if (settled) return;
        settled = true;
        release();
        this.recordFailure(key, accountKey);
      },
      succeed: () => {
        if (settled) return;
        settled = true;
        release();
        this.failures.delete(key);
        this.trusted.set(key, Date.now());
        // Les échecs du compte sont conservés : une attaque en cours reste ralentie
        // pour les autres clients.
      },
      end: () => {
        if (settled) return;
        settled = true;
        release();
      },
    };
  }

  /**
   * Ce client (IP, ou /64 en IPv6) s'est-il connecté avec succès à ce compte
   * depuis moins de TRUSTED_CLIENT_TTL_MS ? Sert aussi à la limite des liens de
   * réinitialisation (#24).
   */
  isKnownClient(ip: string, email: string, now = Date.now()): boolean {
    const trustedAt = this.trusted.get(this.key(ip, email));
    return trustedAt !== undefined && now - trustedAt < TRUSTED_CLIENT_TTL_MS;
  }

  /** Secondes restantes de verrouillage du couple IP + compte, 0 si non verrouillé. */
  remainingSeconds(ip: string, email: string): number {
    const record = this.failures.get(this.key(ip, email));
    if (!record?.lockedUntil) return 0;
    return Math.max(0, Math.ceil((record.lockedUntil - Date.now()) / 1000));
  }

  private recordFailure(key: string, accountKey: string): void {
    const now = Date.now();
    this.prune(now);
    const record = this.failures.get(key);
    if (!record || now - record.firstFailureAt > FAILURE_WINDOW_MS) {
      this.failures.set(key, { count: 1, firstFailureAt: now, lockedUntil: null });
    } else {
      record.count += 1;
      if (record.count >= MAX_FAILED_ATTEMPTS) record.lockedUntil = now + LOCKOUT_DURATION_MS;
    }
    const account = this.accountRecord(accountKey, now);
    account.failures.push(now);
    // Seuls les échecs utiles au calcul sont conservés.
    if (account.failures.length > ACCOUNT_FAILURE_THRESHOLD) account.failures.splice(0, account.failures.length - ACCOUNT_FAILURE_THRESHOLD);
  }

  /** Enregistrement du compte, échecs sortis de la fenêtre glissante retirés. */
  private accountRecord(accountKey: string, now: number): AccountRecord {
    let account = this.accounts.get(accountKey);
    if (!account) {
      account = { failures: [], inFlight: 0 };
      this.accounts.set(accountKey, account);
    }
    while (account.failures.length && now - account.failures[0] >= FAILURE_WINDOW_MS) account.failures.shift();
    return account;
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
        if (record.inFlight === 0 && record.failures.every((time) => now - time >= FAILURE_WINDOW_MS)) this.accounts.delete(key);
      }
    }
    if (this.trusted.size >= MAX_TRACKED) {
      for (const [key, time] of this.trusted) if (now - time >= TRUSTED_CLIENT_TTL_MS) this.trusted.delete(key);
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
