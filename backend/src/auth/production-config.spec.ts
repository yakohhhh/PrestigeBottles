import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthSecret } from './constants';
import { UsersService } from './users.service';

afterEach(() => vi.unstubAllEnvs());

describe('production auth configuration', () => {
  it('requires a unique secret instead of the development fallback', () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const secret of ['', 'short', 'prestige-bottles-dev-secret-change-me']) {
      vi.stubEnv('AUTH_SECRET', secret);
      expect(() => getAuthSecret()).toThrow();
    }
    vi.stubEnv('AUTH_SECRET', 'test-only-independent-secret-0123456789');
    expect(getAuthSecret()).toBe('test-only-independent-secret-0123456789');
  });

  it('does not seed known accounts in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_EMAIL', '');
    vi.stubEnv('ADMIN_PASSWORD', '');
    const users = new UsersService();
    expect(users.count()).toBe(0);
    expect(users.findByEmail('admin@prestigebottles.fr')).toBeUndefined();
    expect(users.findByEmail('demo@prestigebottles.fr')).toBeUndefined();
  });

  it('requires complete explicit admin credentials in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_EMAIL', 'admin@example.test');
    vi.stubEnv('ADMIN_PASSWORD', '');
    expect(() => new UsersService()).toThrow();
    vi.stubEnv('ADMIN_PASSWORD', 'test-only-bootstrap-password');
    const users = new UsersService();
    expect(users.count()).toBe(1);
    expect(users.findByEmail('admin@example.test')?.role).toBe('admin');
  });

  it('prevents concurrent registration from replacing an existing account', async () => {
    const users = new UsersService();
    const results = await Promise.allSettled([
      users.create('race@example.test', 'Password123!', 'First'),
      users.create('race@example.test', 'Password456!', 'Second'),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });
});
