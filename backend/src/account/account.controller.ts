import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedRequest, extractToken, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TrackEvent } from '../metrics/track-event.decorator';
import { AccountService } from './account.service';
import { DeleteAccountDto } from './dto/delete-account.dto';

@Controller('api/account')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get('export')
  @TrackEvent('account', 'export')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  exportData(@Req() req: AuthenticatedRequest) {
    return this.accountService.exportData(req.user, extractToken(req)!);
  }

  /** Mot de passe exigé : limité contre le brute-force, comme son changement. */
  @Post('delete')
  @TrackEvent('account', 'delete')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async deleteAccount(@Body() dto: DeleteAccountDto, @Req() req: AuthenticatedRequest) {
    await this.accountService.deleteAccount(req.user, dto.password);
    return { ok: true };
  }
}
