import { Injectable, Optional } from '@nestjs/common';
import { apiError } from '../common/api-errors';
import { JwtService } from '@nestjs/jwt';
import { AuthenticatedUser } from './constants';
import { User, UsersService } from './users.service';
import { LoginLockout } from './login-lockout';
import { RegistrationChoices, registrationConsent } from './consent';
import { usesSupabaseAuth, supabaseClient, supabaseUser, assertSupabaseSuccess } from './supabase-auth';

export interface AuthResult {
  accessToken: string | null;
  user: AuthenticatedUser | null;
  refreshToken?: string;
  expiresAt?: number;
  requiresEmailConfirmation?: boolean;
}

// Constantes et exception historiquement exportées ici (tests, contrôleurs).
export { AccountLockedException, FAILURE_WINDOW_MS, LOCKOUT_DURATION_MS, MAX_FAILED_ATTEMPTS } from './login-lockout';

@Injectable()
export class AuthService {
  private readonly lockout: LoginLockout;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    // Le backend embarqué partage le verrou des routes Next (sharedLoginLockout).
    @Optional() lockout?: LoginLockout,
  ) {
    this.lockout = lockout ?? new LoginLockout();
  }

  async register(email: string, password: string, name: string, choices: RegistrationChoices): Promise<AuthResult> {
    const consent = registrationConsent(choices);
    if (usesSupabaseAuth()) {
      const { data, error } = await supabaseClient().auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name: name.trim(), ...consent } } });
      assertSupabaseSuccess(error);
      return { accessToken: data.session?.access_token ?? null, refreshToken: data.session?.refresh_token,
        expiresAt: data.session?.expires_at, user: data.session && data.user ? supabaseUser(data.user) : null, requiresEmailConfirmation: !data.session };
    }
    const user = await this.usersService.create(email, password, name, 'user', consent);
    return this.buildAuthResult(user);
  }

  async login(email: string, password: string, ip: string): Promise<AuthResult> {
    const attempt = this.lockout.begin(ip, email);
    try {
      if (usesSupabaseAuth()) {
        const { data, error } = await supabaseClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error?.code === 'invalid_credentials') attempt.fail();
        assertSupabaseSuccess(error);
        attempt.succeed();
        return { accessToken: data.session!.access_token, refreshToken: data.session!.refresh_token,
          expiresAt: data.session!.expires_at, user: supabaseUser(data.user!) };
      }

      const user = this.usersService.findByEmail(email);
      const valid = user ? await this.usersService.verifyPassword(user, password) : await this.usersService.verifyUnknownUser(password);

      if (!user || !valid) {
        attempt.fail();
        throw apiError('identifiants-incorrects');
      }

      attempt.succeed();
      return this.buildAuthResult(user);
    } finally {
      attempt.end();
    }
  }

  /** Ré-émet un jeton pour un utilisateur (après mise à jour du profil, #25). */
  issueForUser(userId: string): AuthResult {
    const user = this.usersService.findById(userId);
    if (!user) {
      throw apiError('utilisateur-introuvable', {}, { status: 401 });
    }
    return this.buildAuthResult(user);
  }

  /** Secondes restantes de verrouillage pour cette clé, 0 si non verrouillé. */
  getLockoutRemainingSeconds(ip: string, email: string): number {
    return this.lockout.remainingSeconds(ip, email);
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
