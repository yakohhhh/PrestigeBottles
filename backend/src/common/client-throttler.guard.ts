import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { rateLimitKey } from './client-key';

/**
 * Limitation de débit globale de Nest avec la même identité cliente que le
 * verrou de connexion : IP signée par Next, IPv6 regroupées par /64 (#63).
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    return rateLimitKey(String(req.ip ?? ''));
  }
}
