import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Charge `.env.local` (racine du dépôt puis `backend/`) avant tout autre module :
 * certaines valeurs, comme AUTH_SECRET, sont lues à l'import. Les variables déjà
 * définies dans l'environnement restent prioritaires. `node --env-file … --run`
 * ne transmet pas ces variables au script lancé, d'où ce chargement explicite.
 */
for (const file of [resolve(__dirname, '../../.env.local'), resolve(__dirname, '../.env.local')]) {
  if (!existsSync(file)) continue;
  for (const [name, value] of Object.entries(parseEnv(readFileSync(file, 'utf8')))) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
}
