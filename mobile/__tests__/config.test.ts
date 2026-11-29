import { hostFromHostUri, isInsecureRemoteBase, normalizeApiBase, resolveApiBase } from '../src/config/api';

describe("adresse de l'API", () => {
  it('prend EXPO_PUBLIC_API_BASE_URL en priorité, sans barre finale', () => {
    expect(resolveApiBase({ configured: 'https://prestige.example/backend-api/', hostUri: '192.168.1.20:8081' })).toBe(
      'https://prestige.example/backend-api',
    );
  });

  it("ignore une valeur configurée invalide et retombe sur l'hôte Metro", () => {
    expect(resolveApiBase({ configured: 'prestige.example', hostUri: '192.168.1.20:8081' })).toBe('http://192.168.1.20:8081/backend-api');
  });

  it('en développement, joint l\'API par Metro, port compris (téléphone sur le réseau local)', () => {
    expect(resolveApiBase({ hostUri: '192.168.1.20:8081' })).toBe('http://192.168.1.20:8081/backend-api');
    expect(resolveApiBase({ hostUri: 'exp://10.0.0.5:8082/--/home' })).toBe('http://10.0.0.5:8082/backend-api');
  });

  it('tunnel Expo : même adresse que Metro, sans port, en HTTPS', () => {
    expect(resolveApiBase({ hostUri: 'abc-anonymous-8081.exp.direct' })).toBe('https://abc-anonymous-8081.exp.direct/backend-api');
  });

  it("sur l'émulateur Android, remplace localhost par 10.0.2.2", () => {
    expect(resolveApiBase({ hostUri: 'localhost:8081', androidEmulator: true })).toBe('http://10.0.2.2:8081/backend-api');
    expect(resolveApiBase({ hostUri: null, androidEmulator: true })).toBe('http://10.0.2.2:8081/backend-api');
    expect(resolveApiBase({ hostUri: '192.168.1.20:8081', androidEmulator: true })).toBe('http://192.168.1.20:8081/backend-api');
  });

  it('à défaut, localhost (simulateur iOS, web)', () => {
    expect(resolveApiBase({})).toBe('http://localhost:8081/backend-api');
  });

  it("lit l'hôte d'un hostUri, IPv6 compris", () => {
    expect(hostFromHostUri('[::1]:8081')).toBe('[::1]');
    expect(hostFromHostUri('')).toBeNull();
    expect(hostFromHostUri(undefined)).toBeNull();
  });

  it('normalise ou refuse une adresse', () => {
    expect(normalizeApiBase(' https://a.example/api// ')).toBe('https://a.example/api');
    expect(normalizeApiBase('ftp://a.example')).toBeNull();
  });

  it('signale une API en clair hors réseau local', () => {
    expect(isInsecureRemoteBase('https://prestige.example/backend-api')).toBe(false);
    expect(isInsecureRemoteBase('http://192.168.1.20:3000/backend-api')).toBe(false);
    expect(isInsecureRemoteBase('http://10.0.2.2:3000/backend-api')).toBe(false);
    expect(isInsecureRemoteBase('http://172.20.0.3:3000/backend-api')).toBe(false);
    expect(isInsecureRemoteBase('http://prestige.example/backend-api')).toBe(true);
    expect(isInsecureRemoteBase('pas une url')).toBe(true);
  });
});
