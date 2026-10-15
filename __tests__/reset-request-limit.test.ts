// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import {
  limitResetRequest,
  RESET_REQUESTS_PER_ADDRESS,
  RESET_REQUESTS_PER_CLIENT,
  RESET_TRACKED_LIMIT,
} from '@/lib/server/reset-request-limit';

const store = () => (globalThis as { __pbResetRequests?: Map<string, number[]> }).__pbResetRequests!;
const HOUR = 60 * 60 * 1000;
const start = Date.UTC(2026, 9, 13, 20, 0, 0);

function status(run: () => void): number {
  try {
    run();
    return 202;
  } catch (error) {
    return (error as { getStatus(): number }).getStatus();
  }
}

beforeEach(() => store()?.clear());

describe('limitResetRequest (#24)', () => {
  it('limits one client per address and frees the quota after an hour', () => {
    for (let i = 0; i < RESET_REQUESTS_PER_CLIENT; i++) {
      expect(status(() => limitResetRequest('owner@example.test', '198.51.100.7', { now: start + i }))).toBe(202);
    }
    expect(status(() => limitResetRequest('Owner@Example.test ', '198.51.100.7', { now: start + 10 }))).toBe(429);
    expect(status(() => limitResetRequest('owner@example.test', '198.51.100.7', { now: start + HOUR + 10 }))).toBe(202);
  });

  it('serves other clients until the per-address ceiling', () => {
    for (let i = 0; i < RESET_REQUESTS_PER_ADDRESS; i++) {
      const ip = `203.0.113.${Math.floor(i / RESET_REQUESTS_PER_CLIENT) + 1}`;
      expect(status(() => limitResetRequest('victim@example.test', ip, { now: start + i }))).toBe(202);
    }
    expect(status(() => limitResetRequest('victim@example.test', '203.0.113.200', { now: start + 20 }))).toBe(429);
    // Une autre adresse n'est pas concernée.
    expect(status(() => limitResetRequest('other@example.test', '203.0.113.200', { now: start + 21 }))).toBe(202);
  });

  it('keeps the ceiling from locking out a client already signed in to the account', () => {
    for (let i = 0; i < RESET_REQUESTS_PER_ADDRESS; i++) {
      limitResetRequest('victim@example.test', `203.0.113.${Math.floor(i / RESET_REQUESTS_PER_CLIENT) + 1}`, { now: start + i });
    }
    const owner = (now: number) => status(() => limitResetRequest('victim@example.test', '198.51.100.7', { knownClient: true, now }));
    // Le titulaire reste servi, dans la limite de son propre quota.
    for (let i = 0; i < RESET_REQUESTS_PER_CLIENT; i++) expect(owner(start + 100 + i)).toBe(202);
    expect(owner(start + 200)).toBe(429);
  });

  it('groups IPv6 clients by /64', () => {
    for (let i = 0; i < RESET_REQUESTS_PER_CLIENT; i++) {
      limitResetRequest('owner@example.test', `2001:db8:1:2::${i + 1}`, { now: start + i });
    }
    expect(status(() => limitResetRequest('owner@example.test', '2001:db8:1:2:ffff::1', { now: start + 10 }))).toBe(429);
  });

  it('bounds memory by forgetting the least recent entries', () => {
    for (let i = 0; i < RESET_TRACKED_LIMIT; i++) {
      limitResetRequest(`user${i}@example.test`, '192.0.2.1', { now: start + i });
    }
    expect(store().size).toBeLessThanOrEqual(RESET_TRACKED_LIMIT);
    // Les demandes les plus récentes sont toujours comptées.
    const last = `user${RESET_TRACKED_LIMIT - 1}@example.test`;
    for (let i = 1; i < RESET_REQUESTS_PER_CLIENT; i++) limitResetRequest(last, '192.0.2.1', { now: start + RESET_TRACKED_LIMIT + i });
    expect(status(() => limitResetRequest(last, '192.0.2.1', { now: start + RESET_TRACKED_LIMIT + 10 }))).toBe(429);
  });
});
