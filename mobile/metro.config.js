// Metro ne bundle que mobile/ par défaut : on lui ouvre les sources partagées du
// backend — régions et règles du scan (#197, docs/taxonomie-regions.md) et
// contrat de l'API marché (types purs, mention LWIN).
// Fichier de configuration Metro en CommonJS : require() est attendu ici.
/* eslint-disable @typescript-eslint/no-require-imports */
const http = require('http');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../backend/src/shared'),
  path.resolve(__dirname, '../backend/src/market-data'),
];

// En développement, l'application joint l'API par Metro lui-même
// (`<adresse Metro>/backend-api`), relayée ici vers le site local : un seul
// port à joindre depuis le téléphone, et le tunnel Expo (`--tunnel`) marche
// aussi pour l'API. Cible : PB_DEV_SITE_URL, sinon http://127.0.0.1:3000.
const SITE = new URL(process.env.PB_DEV_SITE_URL || 'http://127.0.0.1:3000');
const PREFIX = '/backend-api';

function proxyToSite(req, res) {
  const headers = { ...req.headers, host: SITE.host };
  // Le site ne doit pas prendre la requête pour une requête de navigateur d'une autre origine.
  delete headers.origin;
  delete headers.referer;
  const upstream = http.request(
    { hostname: SITE.hostname, port: SITE.port || 80, path: req.url, method: req.method, headers },
    (response) => {
      res.writeHead(response.statusCode || 502, response.headers);
      response.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: `Site local injoignable (${SITE.origin}) : lancez « npm run dev » dans mobile/.` }));
  });
  req.pipe(upstream);
}

const enhance = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const base = enhance ? enhance(middleware, server) : middleware;
    return (req, res, next) => {
      if (req.url === PREFIX || req.url?.startsWith(`${PREFIX}/`) || req.url?.startsWith(`${PREFIX}?`)) return proxyToSite(req, res);
      return base(req, res, next);
    };
  },
};

module.exports = config;
