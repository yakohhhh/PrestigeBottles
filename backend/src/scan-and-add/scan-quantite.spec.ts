import { describe, expect, it } from 'vitest';
import { resolveScanQuantite } from './dto/scan-and-add-query.dto';

describe('resolveScanQuantite (revue PR #103, P2)', () => {
  it('honore la quantité envoyée dans le multipart par le client web', () => {
    expect(resolveScanQuantite(6, undefined)).toBe(6);
  });

  it('honore la quantité passée en query string (clients API/mobile)', () => {
    expect(resolveScanQuantite(undefined, 4)).toBe(4);
  });

  it('priorise le multipart quand les deux sont fournis', () => {
    expect(resolveScanQuantite(6, 4)).toBe(6);
  });

  it('retombe sur 1 sans quantité explicite', () => {
    expect(resolveScanQuantite(undefined, undefined)).toBe(1);
  });
});
