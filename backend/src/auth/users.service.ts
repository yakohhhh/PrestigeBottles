import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { UserRole } from './constants';
import { usesSupabaseAuth } from './supabase-auth';
import { RegistrationConsent } from './consent';

export interface User extends Partial<RegistrationConsent> {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

const SALT_ROUNDS = 10;

@Injectable()
export class UsersService {
  private readonly users = new Map<string, User>(); // clé: email normalisé

  constructor() {
    if (usesSupabaseAuth()) return;
    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (process.env.NODE_ENV === 'production') {
      if (adminEmail || adminPassword) {
        if (!adminEmail || !adminPassword || adminPassword.length < 12) {
          throw new Error('Admin bootstrap requires ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.');
        }
        this.seed(adminEmail, adminPassword, 'Administrateur', 'admin');
      }
      return;
    }
    // Known demo credentials are restricted to development and unit tests.
    this.seed(adminEmail ?? 'admin@prestigebottles.fr', adminPassword ?? 'Admin123!', 'Administrateur', 'admin');
    // Compte de connexion de développement : sa cave démarre vide, comme toute autre.
    this.seed('demo@prestigebottles.fr', 'Demo1234!', 'Utilisateur Démo', 'user');
  }

  private seed(email: string, password: string, name: string, role: UserRole) {
    const normalized = email.trim().toLowerCase();
    this.users.set(normalized, {
      id: uuidv4(),
      email: normalized,
      name,
      passwordHash: bcrypt.hashSync(password, SALT_ROUNDS),
      role,
      createdAt: new Date().toISOString(),
    });
  }

  findByEmail(email: string): User | undefined {
    return this.users.get(email.trim().toLowerCase());
  }

  findById(id: string): User | undefined {
    return [...this.users.values()].find((user) => user.id === id);
  }

  /** Met à jour le nom affiché (#25). */
  updateName(id: string, name: string): User {
    const user = this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    user.name = name.trim();
    return user;
  }

  /** Vérifie le mot de passe actuel avant une opération sensible. */
  async verifyPasswordById(id: string, password: string): Promise<User> {
    const user = this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Mot de passe actuel incorrect');
    }
    return user;
  }

  /** Données du compte sans l'empreinte du mot de passe, pour l'export (#262). */
  exportData(id: string): Omit<User, 'passwordHash'> {
    const user = this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    const data: Partial<User> = { ...user };
    delete data.passwordHash;
    return data as Omit<User, 'passwordHash'>;
  }

  remove(id: string): void {
    const user = this.findById(id);
    if (user) this.users.delete(user.email);
  }

  /** Change le mot de passe après vérification de l'actuel (#25). */
  async changePassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.verifyPasswordById(id, currentPassword);
    user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  }

  count(): number | null {
    // Counting auth.users requires privileged access; never expose a service-role key here.
    if (usesSupabaseAuth()) return null;
    return this.users.size;
  }

  async create(email: string, password: string, name: string, role: UserRole = 'user', consent?: RegistrationConsent): Promise<User> {
    const normalized = email.trim().toLowerCase();
    if (this.users.has(normalized)) {
      // Même message neutre qu'avec Supabase (KNOWN_ERRORS).
      throw new ConflictException('Impossible de créer un compte avec cette adresse.');
    }

    const user: User = {
      id: uuidv4(),
      email: normalized,
      name: name.trim(),
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      role,
      createdAt: new Date().toISOString(),
      ...consent,
    };
    // Hashing yields to concurrent requests; check again before inserting.
    if (this.users.has(normalized)) {
      throw new ConflictException('Impossible de créer un compte avec cette adresse.');
    }
    this.users.set(normalized, user);
    return user;
  }

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }

  /**
   * Même coût bcrypt qu'une vraie vérification pour un email inconnu : le temps
   * de réponse ne révèle pas si un compte existe (#63). Renvoie toujours false.
   */
  async verifyUnknownUser(password: string): Promise<false> {
    this.dummyHash ??= bcrypt.hash('prestige-bottles-unknown-user', SALT_ROUNDS);
    await bcrypt.compare(password, await this.dummyHash);
    return false;
  }

  private dummyHash?: Promise<string>;
}
