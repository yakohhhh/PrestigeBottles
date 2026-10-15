import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthenticatedUser } from './constants';
import { usesSupabaseAuth, verifySupabaseToken } from './supabase-auth';

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

/** Cookie de session posé par le frontend Next (HttpOnly, même secret JWT). */
export const SESSION_COOKIE_NAME = 'pb_session';

/**
 * Jeton depuis l'en-tête Authorization (clients API/mobile) ou le cookie de
 * session HttpOnly (navigateur via le proxy Next — le JS client ne peut pas
 * lire ce cookie, il est transmis automatiquement en same-origin).
 */
export function extractToken(request: Request): string | undefined {
  const header = request.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    return header.slice('Bearer '.length);
  }
  const cookieHeader = request.headers.cookie;
  if (cookieHeader) {
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
    if (match) {
      try { return decodeURIComponent(match[1]); } catch { return undefined; }
    }
  }
  return undefined;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Token manquant');
    }

    try {
      if (usesSupabaseAuth()) {
        const user = await verifySupabaseToken(token);
        if (!user) throw new Error('Invalid Supabase session');
        request.user = user;
        return true;
      }
      const payload = await this.jwtService.verifyAsync(token, { algorithms: ['HS256'] });
      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string' ||
          typeof payload.exp !== 'number' || typeof payload.iat !== 'number' ||
          !['user', 'admin'].includes(payload.role)) throw new Error('Invalid session claims');
      request.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
      };
      return true;
    } catch {
      throw new UnauthorizedException('Token invalide ou expiré');
    }
  }
}
