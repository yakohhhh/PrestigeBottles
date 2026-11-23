#!/usr/bin/env node
/**
 * Aide du workflow `.github/workflows/collecte-mensuelle.yml` (#200) : mois du
 * relevé, nom de la branche et corps du ticket de collecte. Le workflow ouvre
 * un ticket et une branche `donnees/faits-publics-AAAA-MM` portant le bilan du
 * jeu et les gabarits du mois (`donnees/collectes/AAAA-MM/`) ; il ne fusionne
 * rien : la collecte, la vérification signée et la PR restent humaines.
 *
 *   node scripts/faits-publics/collecte-mensuelle.mjs mois [AAAA-MM]   # → AAAA-MM (défaut : mois UTC courant)
 *   node scripts/faits-publics/collecte-mensuelle.mjs branche AAAA-MM
 *   node scripts/faits-publics/collecte-mensuelle.mjs ticket AAAA-MM   # → corps Markdown du ticket
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Mois demandé (AAAA-MM) ou mois UTC de `now`. */
export function moisDuReleve(input, now = new Date()) {
  const value = (input ?? '').trim() || now.toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error(`Mois invalide : « ${value} » (attendu AAAA-MM)`);
  return value;
}

export const brancheDuMois = (mois) => `donnees/faits-publics-${moisDuReleve(mois)}`;
export const dossierDuMois = (mois) => `donnees/collectes/${moisDuReleve(mois)}`;
export const titreDuTicket = (mois) => `[DONNÉES] Collecte mensuelle des faits publics — ${moisDuReleve(mois)}`;

/** Corps du ticket : étapes de docs/donnees-faits-publics.md (« Mise à jour mensuelle »). */
export function corpsDuTicket(mois) {
  const m = moisDuReleve(mois);
  const dossier = dossierDuMois(m);
  return [
    `Collecte mensuelle du jeu \`faits-publics\` pour **${m}** (#200). Branche : \`${brancheDuMois(m)}\` ; artefacts : \`${dossier}/\`.`,
    '',
    'Rien n’est fusionné automatiquement : la PR de cette branche exige la relecture d’un responsable des données (CODEOWNERS).',
    '',
    '- [ ] **Fiches de légalité** : revoir toute fiche de plus de 11 mois et toute fiche provisoire (relue par un agent seul, valable jusqu’au 2026-12-31 : relecture par une personne nommée, #69, #207) (`backend/src/market-data/legalite/fiches.data.ts`) ; aucun site sans fiche « autorisé ».',
    '- [ ] **Collecte** (hors du dépôt) : relever les ventes publiées depuis le dernier relevé, au format de collecte, en notant le temps passé.',
    `- [ ] **Tri** : \`node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --version AAAA-MM-JJ --sortie ${dossier}\` (rapport, rejets, échantillon, gabarit de vérification, durées).`,
    `- [ ] **Vérification** par une personne qui n’a pas collecté : remplir et signer \`${dossier}/verification.json\` (statut « signé », nom, date) ; plus de 25 % non confirmé arrête l’outil (code 3).`,
    '- [ ] **Écriture** : relancer avec `--ecrire`, puis `npm test -- faits-publics` et `npm run test:automation`.',
    `- [ ] **Durées humaines** : compléter \`${dossier}/durees.json\` (\`humain.collecteMinutes\`, \`humain.verificationMinutes\`).`,
    '- [ ] **PR** depuis la branche, avec le rapport ; couverture espagnole (cuvées à 3 ventes distinctes sur 36 mois) reprise dans la description.',
    '',
    'Procédure complète : `docs/donnees-faits-publics.md`, « Mise à jour mensuelle ».',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, mois] = process.argv.slice(2);
  try {
    const out = { mois: () => moisDuReleve(mois), branche: () => brancheDuMois(mois), dossier: () => dossierDuMois(mois), titre: () => titreDuTicket(mois), ticket: () => corpsDuTicket(mois) }[command];
    if (!out) throw new Error('Commande attendue : mois | branche | dossier | titre | ticket');
    console.log(out());
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
