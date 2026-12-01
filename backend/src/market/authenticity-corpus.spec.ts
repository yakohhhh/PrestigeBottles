import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION } from '../market-data/faits-publics.data';
import { REFERENTIEL_WINES, type ReferentielWine } from '../market-data/referentiel.data';
import type { WineColor } from '../shared/types';
import { checkAuthenticity, type AuthenticityFlag } from './authenticity';

/**
 * Taux de fausses alertes du contrôle de cohérence (#73), mesuré faute de
 * corpus de bouteilles réelles (#86) sur des vins dont l'authenticité n'est
 * pas en cause :
 * - chaque couple vin × millésime du jeu `faits-publics` (ventes et prix
 *   publiés), lu à la date de sa première observation ;
 * - chaque vin du référentiel, sous son nom et chacun de ses alias, en 2015
 *   lu à la date du jeu, et en NV quand le référentiel l'autorise.
 * Les nombres sont publiés dans docs/donnees-faits-publics.md (bloc
 * « fausses-alertes ») : ce test échoue s'ils ne correspondent plus. Après une
 * écriture du jeu, `MAJ_RAPPORTS=1 npx vitest run backend/src/market/authenticity-corpus.spec.ts`
 * régénère le bloc (job `ecrire` de la veille mensuelle), puis le vérifie.
 */
const COLOR: Record<ReferentielWine['wineType'], WineColor> = {
  vin_rouge: 'Rouge',
  vin_blanc: 'Blanc',
  vin_rose: 'Rose',
  vin_liquoreux: 'Blanc',
  // Vins mutés du référentiel : xérès, manzanillas et PX de Montilla, tous issus de raisins blancs.
  vin_mute: 'Blanc',
  vin_effervescent: 'Effervescent',
  champagne: 'Effervescent',
};
/** Recommandation d'expertise des bouteilles antérieures à 1900 : pas une incohérence. */
const EXPERTISE_ONLY = new Set(['millesime-improbable']);

interface Case {
  label: string;
  flags: AuthenticityFlag[];
}

function bottleFor(wine: ReferentielWine, nom: string, millesime: string) {
  return { nom, appellation: wine.appellation ?? '', region: wine.region, millesime, valeurUnitaire: 0, color: COLOR[wine.wineType] };
}

function factCases(): Case[] {
  const first = new Map<string, { wine: ReferentielWine; vintage: string; at: string }>();
  for (const row of FAITS_PUBLICS) {
    const wine = REFERENTIEL_WINES.find((w) => w.name === row.wine_name && w.producer === row.producer);
    if (!wine) throw new Error(`hors référentiel : ${row.wine_name}`);
    const key = `${row.wine_name} ${row.vintage}`;
    const known = first.get(key);
    if (!known || row.observed_at < known.at) first.set(key, { wine, vintage: row.vintage, at: row.observed_at });
  }
  return [...first].map(([label, { wine, vintage, at }]) => ({
    label: `${label} (lu le ${at})`,
    flags: checkAuthenticity(bottleFor(wine, wine.name, vintage), null, { now: new Date(`${at}T12:00:00Z`) }).flags,
  }));
}

function referentielCases(): Case[] {
  const now = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
  return REFERENTIEL_WINES.flatMap((wine) => {
    const names = [wine.name, ...wine.aliases];
    const vintages = wine.nvAllowed ? ['2015', 'NV'] : ['2015'];
    return names.flatMap((nom) =>
      vintages.map((vintage) => ({ label: `${nom} ${vintage}`, flags: checkAuthenticity(bottleFor(wine, nom, vintage), null, { now }).flags })),
    );
  });
}

const alerting = (cases: Case[], ignore = new Set<string>()) => cases.filter((c) => c.flags.some((flag) => !ignore.has(flag.code)));
const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(1).replace('.', ',')} %`;

describe('taux de fausses alertes du contrôle de cohérence (#73)', () => {
  const facts = factCases();
  const referentiel = referentielCases();

  it("aucun vin réel du jeu ni du référentiel ne lève d'incohérence", () => {
    expect(alerting(facts, EXPERTISE_ONLY).map((c) => `${c.label} : ${c.flags.map((f) => f.code).join(', ')}`)).toEqual([]);
    expect(alerting(referentiel).map((c) => `${c.label} : ${c.flags.map((f) => f.code).join(', ')}`)).toEqual([]);
  });

  it('les seuls signaux restants sont la recommandation d’expertise des millésimes antérieurs à 1900', () => {
    for (const c of alerting(facts)) {
      expect(c.flags.map((f) => f.code)).toEqual(['millesime-improbable']);
      expect(Number(c.label.match(/ (\d{4}) \(lu/)?.[1])).toBeLessThan(1900);
    }
  });

  it('publie les nombres mesurés dans docs/donnees-faits-publics.md', () => {
    const expertise = alerting(facts).length;
    const lines = [
      `- couples vin × millésime du jeu \`faits-publics\` (${facts.length}), lus à la date de leur première observation : ` +
        `${alerting(facts, EXPERTISE_ONLY).length} incohérence (${pct(alerting(facts, EXPERTISE_ONLY).length, facts.length)}) ; ` +
        `${expertise} recommandation${expertise > 1 ? 's' : ''} d'expertise (millésime antérieur à 1900, avertissement ` +
        `\`millesime-improbable\`), soit ${pct(expertise, facts.length)} de signaux au total ;`,
      `- vins du référentiel sous leur nom et chacun de leurs alias, en 2015 et en NV quand il est autorisé ` +
        `(${referentiel.length} cas) : ${alerting(referentiel).length} alerte (${pct(alerting(referentiel).length, referentiel.length)}).`,
    ];
    const path = resolve(__dirname, '../../../docs/donnees-faits-publics.md');
    const pattern = /(<!-- fausses-alertes:debut[^\n]*-->\n\n)([\s\S]*?)(\n\n<!-- fausses-alertes:fin -->)/;
    if (process.env.MAJ_RAPPORTS === '1') {
      const current = readFileSync(path, 'utf8');
      expect(current).toMatch(pattern);
      writeFileSync(path, current.replace(pattern, (_match, debut: string, _bloc: string, fin: string) => `${debut}${lines.join('\n')}${fin}`));
    }
    const block = readFileSync(path, 'utf8').match(pattern)?.[2];
    expect(block, `bloc attendu :\n${lines.join('\n')}`).toBe(lines.join('\n'));
  });
});
