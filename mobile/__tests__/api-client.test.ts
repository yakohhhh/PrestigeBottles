import { createApiClient, queryString, type AuthHooks } from '../src/api/client';
import { ApiError, NetworkError, errorMessage, scanErrorMessage } from '../src/api/errors';
import { confirmedScan } from './fixtures/scan';

type Call = { url: string; init: RequestInit };

function json(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(responses: (Response | Error | ((call: Call) => Response))[], auth?: Partial<AuthHooks>) {
  const calls: Call[] = [];
  const fetchImpl = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    const next = responses.shift();
    if (!next) throw new Error(`Unexpected request ${call.url}`);
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(call) : next;
  });
  const hooks: AuthHooks = {
    getAccessToken: () => 'token-1',
    refresh: jest.fn(async () => null),
    onUnauthorized: jest.fn(),
    ...auth,
  };
  const client = createApiClient({ baseUrl: 'https://prestige.example/backend-api/', fetchImpl: fetchImpl as unknown as typeof fetch, auth: hooks });
  const header = (call: Call, name: string) => (call.init.headers as Record<string, string> | undefined)?.[name];
  return { client, calls, hooks, header };
}

describe('queryString', () => {
  it('omet les valeurs vides et encode les autres', () => {
    expect(queryString({ page: 1, search: 'Côte Rôtie', region: undefined, empty: '', none: null })).toBe('?page=1&search=C%C3%B4te%20R%C3%B4tie');
    expect(queryString({})).toBe('');
  });
});

describe('client API', () => {
  it('envoie le jeton Bearer et le JSON, sans barre en double', async () => {
    const created = { id: 'b1', nom: 'X' };
    const { client, calls, header } = setup([json(created, 201)]);
    await expect(client.createBottle({ nom: 'X' } as never)).resolves.toEqual(created);
    expect(calls[0].url).toBe('https://prestige.example/backend-api/bottles');
    expect(calls[0].init.method).toBe('POST');
    expect(header(calls[0], 'Authorization')).toBe('Bearer token-1');
    expect(header(calls[0], 'Content-Type')).toBe('application/json');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ nom: 'X' });
  });

  it("n'envoie pas de jeton à la connexion", async () => {
    const { client, calls, header } = setup([json({ accessToken: 'a', user: { id: '1', email: 'a@b.fr', name: 'A', role: 'user' } })]);
    await client.login(' a@b.fr ', 'secret');
    expect(header(calls[0], 'Authorization')).toBeUndefined();
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: 'a@b.fr', password: 'secret' });
  });

  it('agrège toutes les pages de la cave', async () => {
    const page = (n: number, totalPages: number) => json({ items: [{ id: `b${n}` }], total: totalPages, page: n, pageSize: 100, totalPages });
    const { client, calls } = setup([page(1, 3), page(2, 3), page(3, 3)]);
    const bottles = await client.listBottles();
    expect(bottles.map((b) => b.id)).toEqual(['b1', 'b2', 'b3']);
    expect(calls.map((c) => c.url)).toEqual([
      'https://prestige.example/backend-api/bottles?page=1&pageSize=100',
      'https://prestige.example/backend-api/bottles?page=2&pageSize=100',
      'https://prestige.example/backend-api/bottles?page=3&pageSize=100',
    ]);
  });

  it('renvoie le message français du serveur dans une ApiError', async () => {
    const { client } = setup([json({ statusCode: 400, message: ['millesime doit etre une annee a 4 chiffres ou "NV"'] }, 400)]);
    const error = await client.createBottle({} as never).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.message).toBe('millesime doit etre une annee a 4 chiffres ou "NV"');
  });

  it('traduit la limite de débit du serveur (429, message anglais de Nest)', async () => {
    const { client } = setup([json({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' }, 429)]);
    await expect(client.login('a@b.fr', 'x')).rejects.toMatchObject({ status: 429, message: 'Trop de tentatives en peu de temps : patientez une minute, puis réessayez.' });
  });

  it('accepte une réponse 204 sans corps', async () => {
    const { client } = setup([new Response(null, { status: 204 })]);
    await expect(client.deleteBottle('b1')).resolves.toBeUndefined();
  });

  it('encode les identifiants dans les chemins', async () => {
    const { client, calls } = setup([json({})]);
    await client.bottleInsight('a/b c');
    expect(calls[0].url).toBe('https://prestige.example/backend-api/insights/bottles/a%2Fb%20c');
  });

  it('signale un serveur injoignable', async () => {
    const { client } = setup([new TypeError('Network request failed')]);
    const error = await client.alerts().catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(error.message).toContain('https://prestige.example/backend-api');
  });

  it('rafraîchit la session une fois sur 401 puis rejoue la requête', async () => {
    const refresh = jest.fn(async () => 'token-2');
    const { client, calls, hooks, header } = setup([json({ message: 'Token invalide ou expiré' }, 401), json({ asOf: 'x', summary: {}, items: [] })], { refresh });
    await expect(client.alerts()).resolves.toEqual({ asOf: 'x', summary: {}, items: [] });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(header(calls[1], 'Authorization')).toBe('Bearer token-2');
    expect(hooks.onUnauthorized).not.toHaveBeenCalled();
  });

  it('déconnecte si le rafraîchissement échoue', async () => {
    const { client, hooks } = setup([json({ message: 'Token invalide ou expiré' }, 401)]);
    const error = await client.alerts().catch((e) => e);
    expect(error.status).toBe(401);
    expect(hooks.refresh).toHaveBeenCalledTimes(1);
    expect(hooks.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('ne tente aucun rafraîchissement sans session', async () => {
    const { client, hooks } = setup([json({ message: 'Token manquant' }, 401)], { getAccessToken: () => null });
    await expect(client.alerts()).rejects.toMatchObject({ status: 401 });
    expect(hooks.refresh).not.toHaveBeenCalled();
    expect(hooks.onUnauthorized).not.toHaveBeenCalled();
  });

  it('demande la cote par identifiant de vin, millésime et format', async () => {
    const { client, calls } = setup([json({ basis: 'donnees-insuffisantes' })]);
    await client.scanQuote('vega-sicilia-unico', '2012', 'magnum');
    expect(calls[0].url).toBe('https://prestige.example/backend-api/ocr/cote?wineId=vega-sicilia-unico&millesime=2012&format=magnum');
    await expect(setup([json({})]).client.scanQuote('a', 'NV', null)).resolves.toEqual({});
  });
});

describe('scan', () => {
  it("envoie la photo en multipart (champ « image ») et lit l'enveloppe du backend", async () => {
    const scan = confirmedScan();
    const { client, calls } = setup([json({ success: true, message: 'ok', scanResult: scan, timestamp: 'now' })]);
    const result = await client.scanLabel({ uri: 'file:///cache/etiquette.jpg', mimeType: 'image/jpeg', name: 'etiquette.jpg' });
    expect(result).toEqual(scan);
    expect(calls[0].url).toBe('https://prestige.example/backend-api/ocr/scan');
    const form = calls[0].init.body as FormData;
    const parts = (form as unknown as { getParts(): { fieldName: string; uri?: string; type?: string; name?: string }[] }).getParts();
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ fieldName: 'image', uri: 'file:///cache/etiquette.jpg', type: 'image/jpeg', name: 'etiquette.jpg' });
    // Pas de Content-Type forcé : React Native pose la frontière multipart lui-même.
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('accepte aussi un résultat non enveloppé', async () => {
    const scan = confirmedScan();
    const { client } = setup([json(scan)]);
    await expect(client.scanLabel({ uri: 'f', mimeType: 'image/jpeg', name: 'e.jpg' })).resolves.toEqual(scan);
  });

  it('refuse une réponse sans résultat exploitable', async () => {
    const { client } = setup([json({ success: true })]);
    await expect(client.scanLabel({ uri: 'f', mimeType: 'image/jpeg', name: 'e.jpg' })).rejects.toThrow('Réponse du scan invalide');
  });

  it('traduit les refus du scan en français', async () => {
    const { client } = setup([new Response('Payload Too Large', { status: 413 })]);
    await expect(client.scanLabel({ uri: 'f', mimeType: 'image/jpeg', name: 'e.jpg' })).rejects.toThrow('Photo trop lourde');
  });

  it.each([
    [413, undefined, 'Photo trop lourde'],
    [400, { message: 'Validation failed (expected type is image)' }, 'Photo refusée'],
    [400, { message: 'Photo HEIC illisible : réglez l’iPhone sur « Le plus compatible ».' }, 'Photo HEIC illisible'],
    [401, undefined, 'Session expirée'],
    [429, undefined, 'Trop de scans'],
    [500, undefined, 'erreur 500'],
  ])('%s → « %s »', (status, body, expected) => {
    expect(scanErrorMessage(status, body)).toContain(expected);
  });
});

describe('errorMessage', () => {
  it('lit un message texte ou le premier message de validation', () => {
    expect(errorMessage({ message: 'Email ou mot de passe incorrect' }, 'x')).toBe('Email ou mot de passe incorrect');
    expect(errorMessage({ message: ['a', 'b'] }, 'x')).toBe('a');
    expect(errorMessage({ message: '  ' }, 'x')).toBe('x');
    expect(errorMessage('texte', 'x')).toBe('x');
  });
});
