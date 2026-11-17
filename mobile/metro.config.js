// Metro ne bundle que mobile/ par défaut : on lui ouvre le dossier partagé du
// backend pour importer la source unique des régions (#197, docs/taxonomie-regions.md).
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '../backend/src/shared')];
module.exports = config;
