#!/usr/bin/env node
/**
 * Synthèse des entretiens (priorité 2) : lit les fiches
 * `docs/dossier-referent/entretiens/E*.md`, compte les faits par hypothèse et
 * par profil, et applique la règle de décision de la grille : une décision
 * exige au moins 3 faits concordants venant d'au moins 2 profils différents,
 * faits contraires listés à côté. Écrit `synthese.md` dans le même dossier.
 *
 * Date affichée : celle du dernier entretien réalisé (champ `date` des fiches),
 * jamais celle du passage : relancer sur des fiches inchangées redonne le même
 * fichier, octet pour octet (#261).
 *
 * Usage : npm run entretiens:synthese [-- --dossier=<chemin>]
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estJour } from './faits-publics/dates.mjs';

export const PROFILS = ['caviste', 'collectionneur', 'vendeur-occasionnel', 'acheteur-regulier', 'professionnel-vente'];
export const HYPOTHESES = {
  H1: 'Seuil de 50 € par bouteille',
  H2: 'Espagne d’abord',
  H3: 'Cotation transparente plutôt qu’offre ferme',
};
const MIN_FAITS = 3;
const MIN_PROFILS = 2;

/** Front matter YAML minimal (clé: valeur, commentaires `#` ignorés). */
export function parseFrontMatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  const data = {};
  if (!match) return data;
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].replace(/\s+#.*$/, '').trim().replace(/^"(.*)"$/, '$1');
    if (value === 'true' || value === 'false') value = value === 'true';
    else if (/^-?\d+(\.\d+)?$/.test(value)) value = Number(value);
    else if (value === '') value = null;
    data[kv[1]] = value;
  }
  return data;
}

function section(text, title) {
  const match = text.match(new RegExp(`^## ${title}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'));
  return match ? match[1] : '';
}

/** Faits étiquetés `- F1 [H2:soutient] texte`. */
export function parseFaits(text) {
  const faits = [];
  for (const line of section(text, 'Faits').split('\n')) {
    const m = line.match(/^-\s*(F\d+)\s*((?:\[H[123]:(?:soutient|contredit|neutre)\]\s*)*)(.*)$/);
    if (!m || !m[3].trim() || m[3].trim() === '…') continue;
    const tags = [...m[2].matchAll(/\[(H[123]):(soutient|contredit|neutre)\]/g)].map(([, h, sens]) => ({ h, sens }));
    faits.push({ id: m[1], tags, texte: m[3].trim() });
  }
  return faits;
}

export function parseFiche(nomFichier, text) {
  const meta = parseFrontMatter(text);
  return {
    fichier: nomFichier,
    id: meta.id ?? nomFichier,
    profil: meta.profil ?? 'inconnu',
    pays: meta.pays ?? null,
    statut: meta.statut ?? 'a-contacter',
    date: typeof meta.date === 'string' && estJour(meta.date) ? meta.date : null,
    seuil: typeof meta.seuil_spontane_eur === 'number' ? meta.seuil_spontane_eur : null,
    preference: meta.preference_vente ?? null,
    faits: meta.statut === 'realise' ? parseFaits(text) : [],
  };
}

function mediane(values) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Calcul pur de la synthèse (testé). */
export function synthese(fiches) {
  const realises = fiches.filter((f) => f.statut === 'realise');
  const statuts = {};
  for (const f of fiches) statuts[f.statut] = (statuts[f.statut] ?? 0) + 1;
  const parProfil = Object.fromEntries(PROFILS.map((p) => [p, realises.filter((f) => f.profil === p).length]));

  const hypotheses = Object.fromEntries(Object.keys(HYPOTHESES).map((h) => {
    const faits = { soutient: [], contredit: [], neutre: [] };
    for (const fiche of realises) {
      for (const fait of fiche.faits) {
        for (const tag of fait.tags.filter((t) => t.h === h)) faits[tag.sens].push({ ...fait, fiche: fiche.id, profil: fiche.profil });
      }
    }
    const profilsSoutien = new Set(faits.soutient.map((f) => f.profil));
    const profilsContre = new Set(faits.contredit.map((f) => f.profil));
    const valide = (liste, profils) => liste.length >= MIN_FAITS && profils.size >= MIN_PROFILS;
    let verdict = 'non-determine';
    if (valide(faits.soutient, profilsSoutien) && !valide(faits.contredit, profilsContre)) verdict = 'soutenue';
    else if (valide(faits.contredit, profilsContre) && !valide(faits.soutient, profilsSoutien)) verdict = 'contredite';
    else if (valide(faits.soutient, profilsSoutien) && valide(faits.contredit, profilsContre)) verdict = 'partagee';
    return [h, { faits, profilsSoutien: [...profilsSoutien], profilsContre: [...profilsContre], verdict }];
  }));

  const seuils = realises.map((f) => f.seuil).filter((s) => typeof s === 'number');
  const preferences = {};
  for (const f of realises) if (f.preference) preferences[f.preference] = (preferences[f.preference] ?? 0) + 1;

  const dates = realises.map((f) => f.date).filter(Boolean).sort();
  return {
    total: fiches.length,
    realises: realises.length,
    /** Date du dernier entretien réalisé (AAAA-MM-JJ), null s'il n'y en a aucun de daté. */
    dernierEntretien: dates.at(-1) ?? null,
    realisesSansDate: realises.length - dates.length,
    statuts,
    parProfil,
    profilsManquants: PROFILS.filter((p) => parProfil[p] === 0),
    hypotheses,
    h1: { seuils, mediane: mediane(seuils), entre30et80: seuils.filter((s) => s >= 30 && s <= 80).length, auMoins100: seuils.filter((s) => s >= 100).length },
    preferences,
  };
}

const VERDICTS = {
  soutenue: '**Soutenue** (règle atteinte, à faire relire)',
  contredite: '**Contredite** (règle atteinte, à faire relire)',
  partagee: '**Partagée** : faits nombreux dans les deux sens, approfondir',
  'non-determine': 'Non déterminée : moins de 3 faits concordants ou moins de 2 profils',
};

/** Rendu Markdown : ne dépend que des fiches (aucune date de passage). */
export function renderMarkdown(s) {
  const etat = s.dernierEntretien
    ? `état au dernier entretien réalisé, le ${s.dernierEntretien}`
    : s.realises === 0
      ? 'aucun entretien réalisé'
      : "aucun entretien réalisé n'est daté";
  const sansDate = s.dernierEntretien && s.realisesSansDate ? ` ; ${s.realisesSansDate} entretien(s) réalisé(s) sans date AAAA-MM-JJ valide dans la fiche` : '';
  const lines = [
    '# Synthèse des entretiens',
    '',
    `> Générée par \`npm run entretiens:synthese\` à partir des fiches (${etat}${sansDate}). Ne pas modifier à la main : corriger les fiches puis relancer.`,
    '',
    `- Fiches : **${s.total}** ; entretiens réalisés : **${s.realises}**`,
    `- Statuts : ${Object.entries(s.statuts).map(([k, v]) => `${k} ${v}`).join(' · ') || 'aucun'}`,
    `- Réalisés par profil : ${PROFILS.map((p) => `${p} ${s.parProfil[p]}`).join(' · ')}`,
  ];
  if (s.profilsManquants.length) lines.push(`- **Profils encore manquants** : ${s.profilsManquants.join(', ')}`);
  if (s.realises === 0) lines.push('', '**Aucun entretien réalisé : aucune conclusion ne peut être tirée.**');
  lines.push('', '## Hypothèses', '', `Règle : au moins ${MIN_FAITS} faits concordants venant d’au moins ${MIN_PROFILS} profils différents.`, '');
  lines.push('| Hypothèse | Faits pour | Faits contre | Neutres | Profils (pour) | Verdict |', '| --- | ---: | ---: | ---: | --- | --- |');
  for (const [h, r] of Object.entries(s.hypotheses)) {
    lines.push(`| ${h} — ${HYPOTHESES[h]} | ${r.faits.soutient.length} | ${r.faits.contredit.length} | ${r.faits.neutre.length} | ${r.profilsSoutien.join(', ') || '—'} | ${VERDICTS[r.verdict]} |`);
  }
  for (const [h, r] of Object.entries(s.hypotheses)) {
    const all = [...r.faits.soutient.map((f) => ['pour', f]), ...r.faits.contredit.map((f) => ['contre', f])];
    if (all.length === 0) continue;
    lines.push('', `### ${h} — faits cités`, '');
    for (const [sens, f] of all) lines.push(`- (${sens}) ${f.fiche} ${f.id}, ${f.profil} : ${f.texte}`);
  }
  lines.push('', '## H1 — seuils cités spontanément', '');
  if (s.h1.seuils.length === 0) lines.push('Aucun seuil recueilli.');
  else {
    lines.push(`- Valeurs : ${s.h1.seuils.map((v) => `${v} €`).join(', ')}`);
    lines.push(`- Médiane : ${s.h1.mediane} € ; entre 30 et 80 € : ${s.h1.entre30et80} ; au moins 100 € : ${s.h1.auMoins100}`);
    lines.push('- Critère du dossier : maintenir 50 € si au moins 6 personnes sur 10 citent 30 à 80 € ; viser 100 € si la majorité cite au moins 100 €.');
  }
  lines.push('', '## H3 — préférence pour vendre', '');
  lines.push(Object.keys(s.preferences).length ? Object.entries(s.preferences).map(([k, v]) => `- ${k} : ${v}`).join('\n') : 'Aucune préférence recueillie.');
  lines.push('');
  return lines.join('\n');
}

export function lireFiches(dossier) {
  return readdirSync(dossier)
    .filter((f) => /^E\d+.*\.md$/.test(f))
    .sort()
    .map((f) => parseFiche(f, readFileSync(join(dossier, f), 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv.find((a) => a.startsWith('--dossier='));
  const dossier = resolve(arg ? arg.slice('--dossier='.length) : 'docs/dossier-referent/entretiens');
  const s = synthese(lireFiches(dossier));
  const out = join(dossier, 'synthese.md');
  writeFileSync(out, renderMarkdown(s));
  console.log(`${s.realises} entretien(s) réalisé(s) sur ${s.total} fiche(s) → ${out}`);
  for (const [h, r] of Object.entries(s.hypotheses)) console.log(`  ${h} : ${r.verdict} (pour ${r.faits.soutient.length}, contre ${r.faits.contredit.length})`);
}
