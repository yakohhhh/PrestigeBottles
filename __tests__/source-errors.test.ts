// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { GET as handle } from '@/app/api/embedded/[...path]/route';
import { getMarketDataServices } from '@/backend/src/market-data/create-services';
import { redactUrl, safeErrorMessage } from '@/backend/src/market-data/http';
import { publicSourceError } from '@/backend/src/market-data/market-query.service';
import { csvCell } from '@/lib/csv-cell';

/** #253 : erreurs de source sans adresse de flux, CSV de la cave sans formule. */
beforeEach(() => { vi.stubEnv('EMBEDDED_BACKEND', '1'); vi.stubEnv('BACKEND_ORIGIN', ''); vi.stubEnv('BACKEND_INTERNAL_URL', ''); });
afterEach(() => vi.unstubAllEnvs());

const LEAKY = 'erreur réseau sur https://u:p@host.example/x/feed.csv?sig=abc';

async function request(path: string, role?: 'user' | 'admin') {
  const headers = new Headers();
  if (role) {
    const token = await new SignJWT({ email: `${role}@example.test`, name: role, role }).setSubject(`source-${role}`).setIssuedAt()
      .setExpirationTime('1h').setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
    headers.set('authorization', `Bearer ${token}`);
  }
  return handle(new NextRequest(`http://localhost/api/embedded/${path}`, { headers }), { params: Promise.resolve({ path: path.split('/') }) });
}

const expectNoLeak = (text: string) => {
  expect(text).not.toContain('u:p');
  expect(text).not.toContain('sig=abc');
  expect(text).not.toContain('/x/feed.csv');
};

describe('masquage des URL dans les erreurs', () => {
  it('ne garde que l’origine : ni identifiants, ni chemin, ni query', () => {
    expect(redactUrl('https://u:p@host.example:8443/x/feed.csv?sig=abc&token=t')).toBe('https://host.example:8443');
    const message = safeErrorMessage(new Error(LEAKY));
    expect(message).toBe('erreur réseau sur https://host.example');
    expectNoLeak(message);
  });

  it('réduit l’erreur publique à un libellé générique', () => {
    expect(publicSourceError(LEAKY)).toBe('erreur réseau');
    expect(publicSourceError('HTTP 403 sur https://u:p@host.example/x?sig=abc')).toBe('HTTP 403');
    expect(publicSourceError('Non configurée : SECRET_FEED_URL')).toBe('non configurée');
    expect(publicSourceError('quelque chose d’inattendu sur https://host/x')).toBe('erreur de synchronisation');
    expect(publicSourceError(null)).toBeNull();
  });
});

describe('API des sources', () => {
  it('public : aucune fuite ; admin : détail complet, réservé', async () => {
    const services = getMarketDataServices();
    const [source] = await services.query.sources();
    // Message brut volontairement non masqué : la réponse publique doit tenir même sans masquage en amont.
    await services.store.updateSource(source.id, { lastStatus: 'echec', lastError: LEAKY });

    for (const path of ['market/sources', 'market/overview']) {
      const response = await request(path);
      expect(response.status, path).toBe(200);
      const text = await response.text();
      expectNoLeak(text);
      expect(text).toContain('"lastError":"erreur réseau"');
    }

    expect((await request('market/sources/details')).status).toBe(401);
    expect((await request('market/sources/details', 'user')).status).toBe(403);
    const details = await request('market/sources/details', 'admin');
    expect(details.status).toBe(200);
    const rows = (await details.json()) as { id: string; lastError: string | null }[];
    expect(rows.find((row) => row.id === source.id)?.lastError).toBe(LEAKY);
  });
});

describe('export CSV de la cave', () => {
  it('neutralise les cellules qui commencent par = + - @', () => {
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csvCell('+33 1 23')).toBe("'+33 1 23");
    expect(csvCell('-2+3')).toBe("'-2+3");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('\tcmd')).toBe("'\tcmd");
    // Valeurs ordinaires et nombres inchangés.
    expect(csvCell('Château Margaux')).toBe('Château Margaux');
    expect(csvCell(-12.5)).toBe('-12.5');
    expect(csvCell(null)).toBe('');
  });
});
