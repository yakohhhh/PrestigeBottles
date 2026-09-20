import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { UsersService } from './users.service';

describe('UsersService — profil (#25)', () => {
  it('met à jour le nom affiché', () => {
    const service = new UsersService();
    const user = service.findByEmail('demo@prestigebottles.fr')!;

    const updated = service.updateName(user.id, '  Nouveau Nom  ');
    expect(updated.name).toBe('Nouveau Nom');
    expect(service.findById(user.id)!.name).toBe('Nouveau Nom');
  });

  it('change le mot de passe après vérification de l\'actuel', async () => {
    const service = new UsersService();
    const user = service.findByEmail('demo@prestigebottles.fr')!;

    await service.changePassword(user.id, 'Demo1234!', 'NouveauPass123!');

    expect(await service.verifyPassword(service.findById(user.id)!, 'NouveauPass123!')).toBe(true);
    expect(await service.verifyPassword(service.findById(user.id)!, 'Demo1234!')).toBe(false);
  });

  it('refuse un mot de passe actuel incorrect', async () => {
    const service = new UsersService();
    const user = service.findByEmail('demo@prestigebottles.fr')!;

    await expect(service.changePassword(user.id, 'mauvais', 'NouveauPass123!')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('renvoie 404 pour un utilisateur inconnu', async () => {
    const service = new UsersService();
    expect(() => service.updateName('missing', 'X')).toThrow(NotFoundException);
    await expect(service.changePassword('missing', 'a', 'NouveauPass123!')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
