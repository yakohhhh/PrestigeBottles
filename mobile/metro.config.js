// Metro ne bundle que mobile/ par défaut : on lui ouvre les sources partagées du
// backend — régions et règles du scan (#197, docs/taxonomie-regions.md) et
// contrat de l'API marché (types purs, mention LWIN).
// Fichier de configuration Metro en CommonJS : require() est attendu ici.
/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../backend/src/shared'),
  path.resolve(__dirname, '../backend/src/market-data'),
];
module.exports = config;
