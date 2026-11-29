import { Body, Controller, Get, HttpCode, Ip, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshSessionDto } from './dto/refresh-session.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AuthenticatedRequest, JwtAuthGuard, SESSION_COOKIE_NAME, extractToken } from './jwt-auth.guard';
import { UsersService } from './users.service';
import { usesSupabaseAuth, updateSupabaseProfile, changeSupabasePassword } from './supabase-auth';
import { TrackEvent } from '../metrics/track-event.decorator';

/** Même durée que le cookie posé par Next (7 jours, TTL du JWT). */
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Requête authentifiée par le cookie de session plutôt que par un en-tête
 * Authorization du client : directement, ou via le proxy Next qui convertit
 * le cookie en Bearer et le signale (`x-pb-session-source: cookie`). Cet
 * en-tête ne peut que retirer le jeton d'une réponse, jamais en ajouter.
 */
function fromBrowserSession(req: AuthenticatedRequest): boolean {
  return req.headers['x-pb-session-source'] === 'cookie' || !req.headers.authorization;
}

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  /** Limites renforcées : 5 tentatives / minute / IP sur le login. */
  @Post('login')
  @TrackEvent('auth', 'login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.authService.login(dto.email, dto.password, ip ?? 'unknown');
  }

  /** Rafraîchissement d'une session Bearer (application mobile). */
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async refresh(@Body() dto: RefreshSessionDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /** Limites renforcées : 3 inscriptions / minute / IP. */
  @Post('register')
  @TrackEvent('auth', 'register')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.name, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    return { user: req.user };
  }

  /** Mise à jour du profil (#25) : renvoie un jeton frais (nom embarqué). */
  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @Body() dto: UpdateProfileDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (usesSupabaseAuth()) return updateSupabaseProfile(extractToken(req)!, dto.name);
    this.usersService.updateName(req.user.id, dto.name);
    const result = this.authService.issueForUser(req.user.id);
    if (!fromBrowserSession(req)) return result;
    // Session navigateur : le jeton frais reste dans le cookie HttpOnly et n'est
    // jamais renvoyé au JavaScript de la page.
    res.cookie(SESSION_COOKIE_NAME, result.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_MAX_AGE_MS,
    });
    return { user: result.user };
  }

  /** Changement de mot de passe (#25), limité contre le brute-force. */
  @Post('change-password')
  @TrackEvent('auth', 'change_password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(@Body() dto: ChangePasswordDto, @Req() req: AuthenticatedRequest) {
    if (usesSupabaseAuth()) {
      await changeSupabasePassword(extractToken(req)!, dto.currentPassword, dto.newPassword);
      return { ok: true };
    }
    await this.usersService.changePassword(req.user.id, dto.currentPassword, dto.newPassword);
    return { ok: true };
  }
}
