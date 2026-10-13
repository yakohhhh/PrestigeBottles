import { Body, Controller, Get, HttpCode, Ip, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AuthenticatedRequest, JwtAuthGuard, extractToken } from './jwt-auth.guard';
import { UsersService } from './users.service';
import { usesSupabaseAuth, updateSupabaseProfile, changeSupabasePassword } from './supabase-auth';
import { TrackEvent } from '../metrics/track-event.decorator';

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

  /** Limites renforcées : 3 inscriptions / minute / IP. */
  @Post('register')
  @TrackEvent('auth', 'register')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.name);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    return { user: req.user };
  }

  /** Mise à jour du profil (#25) : renvoie un jeton frais (nom embarqué). */
  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(@Body() dto: UpdateProfileDto, @Req() req: AuthenticatedRequest) {
    if (usesSupabaseAuth()) return updateSupabaseProfile(extractToken(req)!, dto.name);
    this.usersService.updateName(req.user.id, dto.name);
    return this.authService.issueForUser(req.user.id);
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
