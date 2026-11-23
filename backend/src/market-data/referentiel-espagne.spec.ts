import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { agingMentionCompatible, agingMentionOf } from './aging-mention';
import { IG_ESPAGNE, IG_ESPAGNE_SOURCE, type MapaTerm } from './ig-espagne.data';
import { REFERENTIEL_APPELLATIONS, REFERENTIEL_WINES } from './referentiel.data';

const spanishWines = REFERENTIEL_WINES.filter((wine) => wine.country === 'ES');

/** Désignation du référentiel attendue pour chaque terme traditionnel du MAPA. */
const DESIGNATION: Record<MapaTerm, string> = { DOCa: 'DOCa', DO: 'DO', VP: 'VP', VC: 'VC', VT: 'Vino de la Tierra' };

describe('indications géographiques espagnoles (eAmbrosia × MAPA)', () => {
  it('reprend les 149 IG de vin enregistrées, avec leur source datée', () => {
    expect(IG_ESPAGNE).toHaveLength(149);
    expect(IG_ESPAGNE.filter((ig) => ig.type === 'PDO')).toHaveLength(106);
    expect(IG_ESPAGNE.filter((ig) => ig.type === 'PGI')).toHaveLength(43);
    expect(IG_ESPAGNE_SOURCE.url).toBe('https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/');
    expect(IG_ESPAGNE_SOURCE.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(IG_ESPAGNE_SOURCE.mapaUrl).toMatch(/^https:\/\/www\.mapa\.gob\.es\//);
    expect(IG_ESPAGNE_SOURCE.mapaUpdatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('identifiants uniques, cohérents avec le type, sans coordonnées de groupement', () => {
    expect(new Set(IG_ESPAGNE.map((ig) => ig.fileNumber)).size).toBe(IG_ESPAGNE.length);
    expect(new Set(IG_ESPAGNE.map((ig) => ig.eambrosiaId)).size).toBe(IG_ESPAGNE.length);
    for (const ig of IG_ESPAGNE) {
      expect(ig.fileNumber.startsWith(`${ig.type}-ES-`)).toBe(true);
      expect(ig.eambrosiaId).toMatch(/^EUGI\d{11}$/);
      // Les IGP portent « Vino de la Tierra », les AOP jamais.
      expect(ig.mapaTerm === 'VT').toBe(ig.type === 'PGI');
      expect(Object.keys(ig).sort()).toEqual(['community', 'eambrosiaId', 'fileNumber', 'mapaTerm', 'name', 'type']);
    }
  });

  it('sont semées en base avec leurs deux sources datées (supabase/seed/referentiel.sql)', () => {
    const seed = readFileSync(resolve(__dirname, '../../../supabase/seed/referentiel.sql'), 'utf8');
    const section = seed.slice(seed.indexOf('insert into public.geographical_indications'));
    expect(section.match(/^ {2}\('.+', 'P(DO|GI)', '(DOCa|DO|VP|VC|VT)', 'P(DO|GI)-ES-[A-Z0-9]+', 'EUGI\d{11}', '.+'\),?$/gm)).toHaveLength(149);
    expect(section).toContain(`'${IG_ESPAGNE_SOURCE.url}', date '${IG_ESPAGNE_SOURCE.retrievedAt}'`);
    // Le terme traditionnel et la communauté viennent du MAPA : son lien et sa date de mise à jour sont semés avec eux.
    expect(section).toContain(`'${IG_ESPAGNE_SOURCE.mapaUrl}', date '${IG_ESPAGNE_SOURCE.mapaUpdatedAt}'`);
    expect(section).toContain('national_list_url = excluded.national_list_url, national_list_updated_at = excluded.national_list_updated_at');
    const migration = readFileSync(resolve(__dirname, '../../../supabase/migrations/20261123000500_indications_geographiques.sql'), 'utf8');
    expect(migration).toMatch(/^ {2}national_list_url text,\n {2}national_list_updated_at date,$/m);
  });

  it('les appellations espagnoles du référentiel suivent le registre MAPA (Priorat : DOCa)', () => {
    const spanish = REFERENTIEL_APPELLATIONS.filter((appellation) => appellation.country === 'ES');
    expect(spanish).toHaveLength(21);
    for (const appellation of spanish) {
      const ig = IG_ESPAGNE.find((row) => row.name.split(' / ').includes(appellation.name));
      expect(ig, appellation.name).toBeDefined();
      expect(appellation.designation, appellation.name).toBe(DESIGNATION[ig!.mapaTerm]);
    }
  });
});

describe('vins espagnols du référentiel', () => {
  it('chaque vin déclare sa mention de vieillissement, cohérente avec son nom et ses alias', () => {
    expect(spanishWines).toHaveLength(155);
    for (const wine of spanishWines) {
      expect(wine.agingMention, wine.name).not.toBeUndefined();
      expect(agingMentionOf(wine.name), wine.name).toBe(wine.agingMention);
      for (const alias of wine.aliases) expect(agingMentionCompatible(alias, wine.agingMention ?? null), alias).toBe(true);
    }
    expect(spanishWines.find((wine) => wine.name === 'Vega Sicilia Único Reserva Especial')?.agingMention).toBeNull();
    expect(spanishWines.find((wine) => wine.name === 'López de Heredia Viña Tondonia Gran Reserva')?.agingMention).toBe('gran_reserva');
  });

  it('chaque vin a au moins un alias usuel', () => {
    expect(spanishWines.filter((wine) => wine.aliases.length === 0).map((wine) => wine.name)).toEqual([]);
  });

  it('la mention reste absente hors d\'Espagne', () => {
    expect(REFERENTIEL_WINES.filter((wine) => wine.country !== 'ES' && wine.agingMention !== undefined)).toEqual([]);
  });
});
