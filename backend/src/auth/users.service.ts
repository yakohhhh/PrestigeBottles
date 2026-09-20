import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { UserRole } from './constants';

export interface User {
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
    // Comptes de démonstration (stockage in-memory, aligné sur BottlesService).
    this.seed(
      process.env.ADMIN_EMAIL ?? 'admin@prestigebottles.fr',
      process.env.ADMIN_PASSWORD ?? 'Admin123!',
      'Administrateur',
      'admin',
    );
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

  /** Change le mot de passe après vérification de l'actuel (#25). */
  async changePassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Mot de passe actuel incorrect');
    }
    user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  }

  count(): number {
    return this.users.size;
  }

  async create(email: string, password: string, name: string, role: UserRole = 'user'): Promise<User> {
    const normalized = email.trim().toLowerCase();
    if (this.users.has(normalized)) {
      throw new ConflictException('Un compte existe déjà avec cet email');
    }

    const user: User = {
      id: uuidv4(),
      email: normalized,
      name: name.trim(),
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      role,
      createdAt: new Date().toISOString(),
    };
    this.users.set(normalized, user);
    return user;
  }

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }
}
