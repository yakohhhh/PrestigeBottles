import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthenticatedUser } from './constants';
import { User, UsersService } from './users.service';
import { usesSupabaseAuth, supabaseClient, supabaseUser, assertSupabaseSuccess } from './supabase-auth';

export interface AuthResult {
  accessToken: string | null;
  user: AuthenticatedUser | null;
  refreshToken?: string;
  expiresAt?: number;
  requiresEmailConfirmation?: boolean;
}

interface FailureRecord {
  count: number;
  firstFailureAt: number;
  lockedUntil: number | null;
}

/** Nombre d'échecs autorisés avant verrouillage temporaire. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Fenêtre d'observation des échecs (ms). */
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Durée du verrouillage après dépassement du seuil (ms). */
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

/**
 * Exception 429 dédiée au verrouillage de compte : le filtre d'exceptions la
 * sérialise telle quelle et le header Retry-After est posé par le contrôleur.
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

@Injectable()
export class AuthService {
  /** Échecs de connexion par clé `ip|email`. */
  private readonly failures = new Map<string, FailureRecord>();

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(email: string, password: string, name: string): Promise<AuthResult> {
    if (usesSupabaseAuth()) {
      const { data, error } = await supabaseClient().auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name: name.trim() } } });
      assertSupabaseSuccess(error);
      return { accessToken: data.session?.access_token ?? null, refreshToken: data.session?.refresh_token,
        expiresAt: data.session?.expires_at, user: data.session && data.user ? supabaseUser(data.user) : null, requiresEmailConfirmation: !data.session };
    }
    const user = await this.usersService.create(email, password, name);
    return this.buildAuthResult(user);
  }

  async login(email: string, password: string, ip: string): Promise<AuthResult> {
    const key = this.failureKey(ip, email);
    this.assertNotLocked(key);

    if (usesSupabaseAuth()) {
      const { data, error } = await supabaseClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error?.code === 'invalid_credentials') this.recordFailure(key);
      assertSupabaseSuccess(error);
      this.failures.delete(key);
      return { accessToken: data.session!.access_token, refreshToken: data.session!.refresh_token,
        expiresAt: data.session!.expires_at, user: supabaseUser(data.user!) };
    }

    const user = this.usersService.findByEmail(email);
    const valid = user ? await this.usersService.verifyPassword(user, password) : false;

    if (!user || !valid) {
      this.recordFailure(key);
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    this.failures.delete(key);
    return this.buildAuthResult(user);
  }

  /** Ré-émet un jeton pour un utilisateur (après mise à jour du profil, #25). */
  issueForUser(userId: string): AuthResult {
    const user = this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable');
    }
    return this.buildAuthResult(user);
  }

  /** Secondes restantes de verrouillage pour cette clé, 0 si non verrouillé. */
  getLockoutRemainingSeconds(ip: string, email: string): number {
    const record = this.failures.get(this.failureKey(ip, email));
    if (!record?.lockedUntil) return 0;
    return Math.max(0, Math.ceil((record.lockedUntil - Date.now()) / 1000));
  }

  private failureKey(ip: string, email: string): string {
    return `${ip}|${email.trim().toLowerCase()}`;
  }

  private assertNotLocked(key: string) {
    const record = this.failures.get(key);
    if (!record?.lockedUntil) return;

    const remainingMs = record.lockedUntil - Date.now();
    if (remainingMs > 0) {
      throw new AccountLockedException(Math.ceil(remainingMs / 1000));
    }
    // Verrou expiré : on repart de zéro.
    this.failures.delete(key);
  }

  private recordFailure(key: string) {
    const now = Date.now();
    const record = this.failures.get(key);

    if (!record || now - record.firstFailureAt > FAILURE_WINDOW_MS) {
      this.failures.set(key, { count: 1, firstFailureAt: now, lockedUntil: null });
      return;
    }

    record.count += 1;
    if (record.count >= MAX_FAILED_ATTEMPTS) {
      record.lockedUntil = now + LOCKOUT_DURATION_MS;
    }
  }

  private buildAuthResult(user: User): AuthResult {
    const publicUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    return { accessToken, user: publicUser };
  }
}
