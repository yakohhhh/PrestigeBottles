import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { brancheDuMois, corpsDuTicket, dossierDuMois, moisDuReleve, titreDuTicket } from './collecte-mensuelle.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const workflow = readFileSync(join(root, '.github/workflows/collecte-mensuelle.yml'), 'utf8');

test('mois du relevé : AAAA-MM demandé ou mois UTC courant, jamais une valeur libre', () => {
  assert.equal(moisDuReleve('2026-12'), '2026-12');
  assert.equal(moisDuReleve('', new Date('2026-11-30T23:30:00Z')), '2026-11');
  assert.equal(moisDuReleve(undefined, new Date('2027-01-01T00:10:00Z')), '2027-01');
  for (const bad of ['2026-13', '2026-1', '26-11', '2026-11; rm -rf /', '$(id)']) assert.throws(() => moisDuReleve(bad), /Mois invalide/);
  assert.equal(brancheDuMois('2026-12'), 'donnees/faits-publics-2026-12');
  assert.equal(dossierDuMois('2026-12'), 'donnees/collectes/2026-12');
  assert.equal(titreDuTicket('2026-12'), '[DONNÉES] Collecte mensuelle des faits publics — 2026-12');
});

test('le ticket reprend les étapes, la vérification signée et le seuil d’arrêt', () => {
  const body = corpsDuTicket('2026-12');
  for (const expected of ['donnees/faits-publics-2026-12', 'donnees/collectes/2026-12/verification.json', '25 %', 'code 3', '--ecrire', 'durees.json', 'CODEOWNERS', 'fiches.data.ts']) {
    assert.ok(body.includes(expected), expected);
  }
  assert.ok((body.match(/^- \[ \]/gm) ?? []).length >= 6);
});

test('le workflow tourne chaque mois et à la demande', () => {
  assert.match(workflow, /^on:\n {2}schedule:\n {4}- cron: '\d+ \d+ 1 \* \*'/m);
  assert.match(workflow, /^ {2}workflow_dispatch:/m);
});

test('actions épinglées par SHA, permissions minimales, identifiants non persistés', () => {
  const uses = [...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 2);
  for (const action of uses) assert.match(action, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, action);
  assert.match(workflow, /^permissions:\n {2}contents: read\n/m);
  const jobPermissions = workflow.match(/^ {4}permissions:\n((?: {6}[\w-]+: \w+.*\n)+)/m)?.[1] ?? '';
  const granted = [...jobPermissions.matchAll(/ {6}([\w-]+): (\w+)/g)].map((m) => `${m[1]}: ${m[2]}`).sort();
  assert.deepEqual(granted, ['contents: write', 'issues: write']);
  assert.match(workflow, /persist-credentials: false/);
});

test('aucune fusion ni poussée sur la branche par défaut, entrées passées par l’environnement', () => {
  for (const forbidden of [/gh pr merge/, /--auto\b/, /auto-merge/i, /git merge/, /refs\/heads\/main/, /git push[^\n]*\bmain\b/]) assert.doesNotMatch(workflow, forbidden);
  assert.match(workflow, /HEAD:refs\/heads\/\$\{BRANCHE\}/);
  // Une entrée utilisateur n'est jamais interpolée dans un script shell.
  const runs = workflow.split('\n').filter((line) => !/^\s+[A-Z_]+: \$\{\{/.test(line) && !/^\s+ref: /.test(line));
  assert.ok(runs.every((line) => !/\$\{\{\s*(inputs|github\.event)\./.test(line)), 'interpolation directe dans un script');
});

test('CODEOWNERS : les chemins de données exigent un responsable des données, choisi parmi les propriétaires existants', () => {
  const lines = readFileSync(join(root, '.github/CODEOWNERS'), 'utf8').split('\n').filter((line) => line.trim() && !line.startsWith('#'));
  const owners = (pattern) => lines.filter((line) => line.split(/\s+/)[0] === pattern).at(-1)?.split(/\s+/).slice(1) ?? [];
  const everyone = new Set(owners('*'));
  assert.ok(everyone.size > 0);
  for (const path of ['/donnees/', '/backend/src/market-data/faits-publics.data.ts', '/backend/src/market-data/referentiel.data.ts', '/backend/src/market-data/legalite/', '/supabase/seed/', '/scripts/faits-publics/', '/docs/donnees-faits-publics.md', '/.github/workflows/collecte-mensuelle.yml']) {
    const data = owners(path);
    assert.ok(data.length >= 2, path);
    assert.ok(data.every((owner) => everyone.has(owner)), `${path} : propriétaire inconnu`);
    assert.ok(data.length < everyone.size, `${path} : la règle doit restreindre l'approbation`);
  }
});
