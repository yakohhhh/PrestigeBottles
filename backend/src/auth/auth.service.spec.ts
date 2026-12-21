import { JwtService } from '@nestjs/jwt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountLockedException, AuthService, MAX_FAILED_ATTEMPTS } from './auth.service';
import { UsersService } from './users.service';
import { canReceivePromotionalEmails, registrationConsent } from './consent';
import { RegisterDto } from './dto/register.dto';

const IP = '203.0.113.10';

function makeService() {
  const usersService = new UsersService();
  const jwtService = new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '1h' } });
  return { service: new AuthService(usersService, jwtService), usersService, jwtService };
}

describe('AuthService — register/login (#23)', () => {
  it('inscrit un utilisateur puis le connecte', async () => {
    const { service, jwtService } = makeService();
    const registered = await service.register('new@user.fr', 'Password123!', 'New User', { adultDeclaration: true });

    expect(registered.user.email).toBe('new@user.fr');
    expect(registered.user.role).toBe('user');
    expect(registered.accessToken).toBeTruthy();

    const payload = jwtService.verify(registered.accessToken);
    expect(payload.email).toBe('new@user.fr');
    expect(payload.role).toBe('user');

    const logged = await service.login('new@user.fr', 'Password123!', IP);
    expect(logged.user.id).toBe(registered.user.id);
  });

  it('refuse un email déjà utilisé', async () => {
    const { service } = makeService();
    await service.register('dup@user.fr', 'Password123!', 'Dup', { adultDeclaration: true });
    // Message neutre (#267) : ne pas confirmer qu’un compte existe.
    await expect(service.register('dup@user.fr', 'Password123!', 'Dup 2', { adultDeclaration: true })).rejects.toMatchObject({
      status: 409,
      response: { code: 'compte-impossible', message: 'Impossible de créer un compte avec cette adresse.' },
    });
  });

  it('refuse l’inscription sans déclaration de majorité (#206)', async () => {
    const { service, usersService } = makeService();
    await expect(service.register('minor@user.fr', 'Password123!', 'Minor', { adultDeclaration: false })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(usersService.findByEmail('minor@user.fr')).toBeUndefined();
    const dtoErrors = await validate(plainToInstance(RegisterDto, { email: 'minor@user.fr', password: 'Password123!', name: 'Minor' }));
    expect(dtoErrors.map((error) => error.property)).toEqual(['adultDeclaration']);
  });

  it('horodate la déclaration sans stocker de date de naissance (#206)', async () => {
    const { service, usersService } = makeService();
    await service.register('adult@user.fr', 'Password123!', 'Adult', { adultDeclaration: true, birthDate: '2000-01-01' } as never);
    const user = usersService.findByEmail('adult@user.fr')!;
    expect(Date.parse(user.adultDeclaredAt!)).not.toBeNaN();
    expect(user.marketingConsentAt).toBeNull();
    expect(JSON.stringify(user)).not.toMatch(/birth|naissance|2000-01-01/i);
    expect(canReceivePromotionalEmails(user)).toBe(false);
  });

  it('réserve les e-mails promotionnels aux comptes déclarés et consentants (#206)', () => {
    const consent = registrationConsent({ adultDeclaration: true, marketingConsent: true }, new Date('2026-11-17T10:00:00Z'));
    expect(consent).toEqual({ adultDeclaredAt: '2026-11-17T10:00:00.000Z', marketingConsentAt: '2026-11-17T10:00:00.000Z' });
    expect(canReceivePromotionalEmails(consent)).toBe(true);
    expect(canReceivePromotionalEmails({ marketingConsentAt: consent.marketingConsentAt })).toBe(false);
    expect(canReceivePromotionalEmails(null)).toBe(false);
  });

  it('rejette un mauvais mot de passe et un utilisateur inconnu (401)', async () => {
    const { service } = makeService();
    await expect(service.login('demo@prestigebottles.fr', 'wrong', IP)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.login('ghost@nowhere.fr', 'whatever', IP)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('le compte admin seedé a le rôle admin', async () => {
    const { service } = makeService();
    const result = await service.login('admin@prestigebottles.fr', 'Admin123!', IP);
    expect(result.user.role).toBe('admin');
  });
});

describe('AuthService — verrouillage anti brute-force (#63)', () => {
  beforeEach(() => {
    // On ne fake que Date : bcryptjs s'appuie sur setImmediate, qui doit
    // rester réel pour que les comparaisons async aboutissent.
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function failTimes(service: AuthService, times: number, email = 'demo@prestigebottles.fr') {
    for (let i = 0; i < times; i++) {
      await expect(service.login(email, 'wrong-password', IP)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    }
  }

  it(`verrouille après ${MAX_FAILED_ATTEMPTS} échecs avec un Retry-After`, async () => {
    const { service } = makeService();
    await failTimes(service, MAX_FAILED_ATTEMPTS);

    // Même avec le BON mot de passe, le compte est verrouillé (429).
    const attempt = service.login('demo@prestigebottles.fr', 'Demo1234!', IP);
    await expect(attempt).rejects.toBeInstanceOf(AccountLockedException);

    const remaining = service.getLockoutRemainingSeconds(IP, 'demo@prestigebottles.fr');
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(15 * 60);
  });

  it('expose retryAfter et un statut 429 dans l\'exception', async () => {
    const { service } = makeService();
    await failTimes(service, MAX_FAILED_ATTEMPTS);

    try {
      await service.login('demo@prestigebottles.fr', 'Demo1234!', IP);
      expect.unreachable('login should have thrown');
    } catch (error) {
      const locked = error as AccountLockedException;
      expect(locked.getStatus()).toBe(429);
      expect(locked.retryAfterSeconds).toBeGreaterThan(0);
      const body = locked.getResponse() as { retryAfter: number };
      expect(body.retryAfter).toBe(locked.retryAfterSeconds);
    }
  });

  it('déverrouille après expiration du lock', async () => {
    const { service } = makeService();
    await failTimes(service, MAX_FAILED_ATTEMPTS);

    vi.advanceTimersByTime(15 * 60 * 1000 + 1000);

    const result = await service.login('demo@prestigebottles.fr', 'Demo1234!', IP);
    expect(result.user.email).toBe('demo@prestigebottles.fr');
  });

  it('un login réussi réinitialise le compteur d\'échecs', async () => {
    const { service } = makeService();
    await failTimes(service, MAX_FAILED_ATTEMPTS - 1);

    await service.login('demo@prestigebottles.fr', 'Demo1234!', IP);

    // Le compteur est reparti de zéro : un nouvel échec ne verrouille pas.
    await failTimes(service, 1);
    const result = await service.login('demo@prestigebottles.fr', 'Demo1234!', IP);
    expect(result.user.email).toBe('demo@prestigebottles.fr');
  });

  it('le verrou est isolé par IP + compte', async () => {
    const { service } = makeService();
    await failTimes(service, MAX_FAILED_ATTEMPTS);

    // Autre IP, même compte : non verrouillé.
    const otherIp = await service.login('demo@prestigebottles.fr', 'Demo1234!', '198.51.100.7');
    expect(otherIp.user.email).toBe('demo@prestigebottles.fr');

    // Même IP, autre compte : non verrouillé.
    const otherAccount = await service.login('admin@prestigebottles.fr', 'Admin123!', IP);
    expect(otherAccount.user.role).toBe('admin');
  });
});
