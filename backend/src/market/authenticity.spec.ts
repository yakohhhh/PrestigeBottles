import { describe, expect, it } from 'vitest';
import { regionFromText } from '../market-data/normalize';
import { REFERENTIEL_WINES } from '../market-data/referentiel.data';
import {
  AGING_RULES,
  checkAuthenticity,
  earliestReleaseDate,
  matchReferentielAppellation,
  matchReferentielWine,
  regulatedAgingMention,
} from './authenticity';

const CLEAN_PETRUS = {
  nom: 'Petrus',
  appellation: 'Pomerol',
  region: 'Bordeaux' as const,
  millesime: '2010',
  valeurUnitaire: 3450,
};
const NOV_2026 = { now: new Date('2026-11-12T12:00:00Z') };
const codes = (result: ReturnType<typeof checkAuthenticity>) => result.flags.map((flag) => flag.code);
/** Bouteille espagnole déclarée dans sa région (#197) : celle du référentiel, sinon celle de l'appellation. */
const spanish = (nom: string, millesime: string, appellation = 'Rioja') => ({
  nom,
  appellation,
  region: matchReferentielWine(nom)?.region ?? regionFromText(appellation, 'ES'),
  millesime,
  valeurUnitaire: 0,
});

describe('checkAuthenticity (#73)', () => {
  it('laisse passer une bouteille cohérente', () => {
    const result = checkAuthenticity(CLEAN_PETRUS, 3500);
    expect(result.verdict).toBe('ok');
    expect(result.riskScore).toBe(0);
    expect(result.flags).toHaveLength(0);
  });

  it('signale un millésime futur comme suspect', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, millesime: '2035' }, 3500, NOV_2026);
    expect(result.verdict).toBe('suspect');
    expect(result.flags.some((f) => f.code === 'millesime-futur' && f.severity === 'critique')).toBe(true);
  });

  it('signale un domaine connu déclaré dans la mauvaise région', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, region: 'Bourgogne' }, 3500);
    expect(result.verdict).toBe('suspect');
    expect(result.flags.some((f) => f.code === 'region-incoherente')).toBe(true);
  });

  it('signale une appellation incompatible avec le domaine', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, appellation: 'Meursault' }, 3500);
    expect(result.flags.some((f) => f.code === 'appellation-incoherente')).toBe(true);
    expect(result.verdict).toBe('suspect');
  });

  it('signale un prix aberrant par rapport aux comparables', () => {
    const overpriced = checkAuthenticity({ ...CLEAN_PETRUS, valeurUnitaire: 12000 }, 3500);
    expect(overpriced.verdict).toBe('a-verifier');
    expect(overpriced.flags.some((f) => f.code === 'prix-aberrant-haut')).toBe(true);

    const tooCheap = checkAuthenticity({ ...CLEAN_PETRUS, valeurUnitaire: 500 }, 3500);
    expect(tooCheap.flags.some((f) => f.code === 'prix-aberrant-bas')).toBe(true);
  });

  it("signale un NV de vin tranquille que le référentiel n'atteste pas", () => {
    const unknown = checkAuthenticity(
      { nom: 'Domaine Quelconque', appellation: 'Chinon', region: 'Loire', millesime: 'NV', valeurUnitaire: 20 },
      null,
    );
    expect(unknown.verdict).toBe('a-verifier');
    expect(codes(unknown)).toEqual(['nv-non-reference']);
    expect(unknown.flags[0].source.kind).toBe('referentiel');

    const unico = checkAuthenticity(spanish('Vega Sicilia Único', 'NV', 'Ribera del Duero'), null);
    expect(codes(unico)).toEqual(['nv-non-reference']);
    expect(unico.flags[0].message).toContain('Vega Sicilia Único');
  });

  it('accepte le NV en Champagne', () => {
    const result = checkAuthenticity(
      { nom: 'Krug Grande Cuvee', appellation: 'Champagne Brut', region: 'Champagne', millesime: 'NV', valeurUnitaire: 180 },
      175,
    );
    expect(result.verdict).toBe('ok');
  });

  it("n'alerte plus sur Vega Sicilia Único Reserva Especial NV (cuvée multi-millésime du référentiel)", () => {
    for (const nom of ['Vega Sicilia Único Reserva Especial', 'Vega Sicilia Unico Reserva Especial', 'Unico Reserva Especial']) {
      const result = checkAuthenticity(spanish(nom, 'NV', 'Ribera del Duero'), null, NOV_2026);
      expect(result.flags, nom).toEqual([]);
      expect(result.verdict).toBe('ok');
    }
    expect(REFERENTIEL_WINES.find((wine) => wine.name === 'Vega Sicilia Único Reserva Especial')?.nvAllowed).toBe(true);
  });

  it('un Rioja Gran Reserva 2024 lu en 2026 lève « millésime trop récent pour la mention » avec sa source', () => {
    const result = checkAuthenticity(spanish('La Rioja Alta Gran Reserva 904', '2024'), null, NOV_2026);
    expect(result.verdict).toBe('suspect');
    const flag = result.flags.find((f) => f.code === 'millesime-trop-recent-pour-mention');
    expect(flag).toBeDefined();
    expect(flag?.severity).toBe('critique');
    expect(flag?.message).toContain('60 mois');
    expect(flag?.message).toContain('2029-10-01');
    expect(flag?.source.kind).toBe('reglementaire');
    expect(flag?.source.url).toMatch(/^https:\/\/riojawine\.com\//);
    expect(flag?.source.clause).toContain('sesenta meses');
    expect(flag?.source.clause).toContain('veinticuatro meses');
  });

  it("une Gran Reserva de Rioja à 60 mois n'alerte pas ; la veille, si", () => {
    const rioja = (now: string) => checkAuthenticity(spanish('CVNE Imperial Gran Reserva', '2021'), null, { now: new Date(now) });
    expect(codes(rioja('2026-09-30T12:00:00Z'))).toContain('millesime-trop-recent-pour-mention');
    expect(codes(rioja('2026-10-01T12:00:00Z'))).toEqual([]);
    expect(codes(checkAuthenticity(spanish('CVNE Imperial Gran Reserva', '2018'), null, NOV_2026))).toEqual([]);
  });

  it('applique la règle de Ribera del Duero, avec sa source, et les mentions Reserva et Crianza', () => {
    const janus = checkAuthenticity(spanish('Pesquera Janus Gran Reserva', '2023', 'Ribera del Duero'), null, NOV_2026);
    const flag = janus.flags.find((f) => f.code === 'millesime-trop-recent-pour-mention');
    expect(flag?.source.url).toContain('riberadelduero.es');
    expect(flag?.source.clause).toContain('1 de octubre');

    const reserva = (millesime: string) =>
      checkAuthenticity({ ...spanish('Bodegas Exemple Reserva', millesime, 'DOCa Rioja'), color: 'Rouge' as const }, null, NOV_2026);
    expect(codes(reserva('2024'))).toContain('millesime-trop-recent-pour-mention');
    expect(codes(reserva('2022'))).toEqual([]);
    const crianza = checkAuthenticity({ ...spanish('Bodegas Exemple Crianza', '2025', 'DO Ribera del Duero'), color: 'Rouge' as const }, null, NOV_2026);
    expect(codes(crianza)).toContain('millesime-trop-recent-pour-mention');
  });

  it('lit les mentions abrégées des catalogues (« Gr. Rva », « Rva ») comme l’appariement (#196)', () => {
    const red = (nom: string, millesime: string) => ({ ...spanish(nom, millesime, 'DOCa Rioja'), color: 'Rouge' as const });
    // « Gr. Rva » est une Gran Reserva (60 mois), pas une Reserva (36 mois) : 2022 est encore trop récent.
    const granReserva = checkAuthenticity(red('La Rioja Alta 904 Gr. Rva', '2022'), null, NOV_2026);
    expect(granReserva.flags.find((f) => f.code === 'millesime-trop-recent-pour-mention')?.message).toBe(
      'Gran Reserva Rioja 2022 : 60 mois de vieillissement minimum, pas avant le 2027-10-01',
    );
    expect(codes(checkAuthenticity(red('La Rioja Alta 904 Gr. Rva', '2019'), null, NOV_2026))).toEqual([]);
    // « Rva » : Reserva, 36 mois.
    expect(codes(checkAuthenticity(red('López de Heredia Viña Tondonia Rva', '2024'), null, NOV_2026))).toContain('millesime-trop-recent-pour-mention');
    expect(codes(checkAuthenticity(red('López de Heredia Viña Tondonia Rva', '2022'), null, NOV_2026))).toEqual([]);
    // Sans millésime, la mention abrégée exige aussi l'année de récolte (RD 1363/2011, art. 23).
    expect(codes(checkAuthenticity(spanish('Bodegas Exemple Gr. Rva', 'NV'), null, NOV_2026))).toEqual(['nv-avec-mention']);
  });

  it('sans couleur connue, retient la durée la plus courte (blancs et rosés) pour ne pas alerter à tort', () => {
    // 2022 + 48 mois depuis le 1er octobre = 2026-10-01 : passé ; 60 mois (rouge) : pas encore.
    const unknownColor = checkAuthenticity(spanish('Bodegas Exemple Gran Reserva', '2022', 'Rioja DOCa'), null, NOV_2026);
    expect(codes(unknownColor)).toEqual([]);
    const red = checkAuthenticity({ ...spanish('Bodegas Exemple Gran Reserva', '2022', 'Rioja DOCa'), color: 'Rouge' as const }, null, NOV_2026);
    expect(codes(red)).toContain('millesime-trop-recent-pour-mention');
  });

  it("ne contrôle pas le vieillissement d'une DO sans cahier des charges lu (Priorat, Toro)", () => {
    const priorat = checkAuthenticity({ ...spanish('Bodegas Exemple Gran Reserva', '2025', 'Priorat'), color: 'Rouge' as const }, null, NOV_2026);
    expect(codes(priorat)).toEqual([]);
  });

  it("signale une mention sans millésime (RD 1363/2011, art. 23)", () => {
    const result = checkAuthenticity(spanish('Muga Prado Enea Gran Reserva', 'NV'), null, NOV_2026);
    expect(codes(result)).toEqual(['nv-avec-mention']);
    expect(result.flags[0].source.url).toBe('https://www.boe.es/eli/es/rd/2011/10/07/1363/con');
    expect(result.flags[0].source.clause).toContain('gran reserva');
  });

  it('contrôle domaine / DO depuis le référentiel', () => {
    const ok = checkAuthenticity(spanish('Vega Sicilia Único', '2012', 'DO Ribera del Duero'), null, NOV_2026);
    expect(ok.flags).toEqual([]);
    const wrongDo = checkAuthenticity(spanish('Vega Sicilia Único', '2012', 'Rioja'), null, NOV_2026);
    expect(codes(wrongDo)).toEqual(['appellation-incoherente']);
    expect(wrongDo.flags[0].source.kind).toBe('referentiel');
    expect(wrongDo.verdict).toBe('suspect');
    const wrongRegion = checkAuthenticity({ ...spanish('Pingus', '2018', 'Ribera del Duero'), region: 'Bordeaux' as const }, null, NOV_2026);
    expect(codes(wrongRegion)).toEqual(['region-incoherente']);
    expect(wrongRegion.flags[0].message).toBe('Pingus est un vin de Ribera del Duero, pas de Bordeaux');
    // Appellation libre inconnue : rien à comparer, pas d'alerte.
    expect(checkAuthenticity(spanish('Pingus', '2018', 'Valladolid'), null, NOV_2026).flags).toEqual([]);
  });

  it("n'oppose pas deux aires emboîtées hors d'Espagne, ni un Vino de la Tierra à une DO", () => {
    const cases = [
      { nom: 'Opus One', appellation: 'Napa Valley', region: 'Autre' as const, millesime: '2018', valeurUnitaire: 420 },
      { nom: 'Penfolds Grange', appellation: 'Barossa Valley', region: 'Autre' as const, millesime: '2018', valeurUnitaire: 0 },
      spanish('Vega Sicilia Único', '2012', 'Castilla y León'),
    ];
    for (const bottle of cases) expect(checkAuthenticity(bottle, null, NOV_2026).flags, bottle.nom).toEqual([]);
    // Un autre pays reste une incohérence.
    expect(codes(checkAuthenticity({ ...cases[0], appellation: 'Rioja' }, null, NOV_2026))).toEqual(['appellation-incoherente']);
  });

  describe('taxonomie des régions espagnoles (#197)', () => {
    it('contrôle la région espagnole déclarée ; un autre pays ou « Autre » est incohérent', () => {
      expect(spanish('Vega Sicilia Único', '2012').region).toBe('RiberaDelDuero');
      const asRioja = checkAuthenticity({ ...spanish('Vega Sicilia Único', '2012', 'Ribera del Duero'), region: 'Rioja' as const }, null, NOV_2026);
      expect(codes(asRioja)).toEqual(['region-incoherente']);
      expect(asRioja.flags[0].message).toBe('Vega Sicilia Único est un vin de Ribera del Duero, pas de Rioja');
      const asAutre = checkAuthenticity({ ...spanish('Pingus', '2018', 'Ribera del Duero'), region: 'Autre' as const }, null, NOV_2026);
      expect(asAutre.flags[0].message).toBe('Pingus est un vin de Ribera del Duero, pas de Autres régions');
      // Vin hors France et hors Espagne : toujours désigné par son pays.
      const opus = checkAuthenticity({ nom: 'Opus One', appellation: 'Napa Valley', region: 'Bordeaux' as const, millesime: '2018', valeurUnitaire: 0 }, null, NOV_2026);
      expect(opus.flags.find((flag) => flag.code === 'region-incoherente')?.message).toBe('Opus One est un vin de US, pas de Bordeaux');
    });

    it('deux DO espagnoles de régions différentes restent incompatibles, un Vino de la Tierra non', () => {
      expect(codes(checkAuthenticity(spanish('Vega Sicilia Único', '2012', 'DOCa Rioja'), null, NOV_2026))).toEqual(['appellation-incoherente']);
      expect(codes(checkAuthenticity(spanish('Teso La Monja', '2015', 'Ribera del Duero'), null, NOV_2026))).toEqual(['appellation-incoherente']);
      expect(checkAuthenticity(spanish('Vega Sicilia Único', '2012', 'Vino de la Tierra de Castilla y León'), null, NOV_2026).flags).toEqual([]);
    });

    it('mention sans millésime : contrôlée hors référentiel dans une région espagnole et en « Autre », pas en France', () => {
      for (const region of ['Rioja', 'RiberaDelDuero', 'EspagneAutre', 'Autre'] as const) {
        const result = checkAuthenticity({ nom: 'Bodegas Exemple Gran Reserva', appellation: '', region, millesime: 'NV', valeurUnitaire: 0 }, null, NOV_2026);
        expect(codes(result), region).toEqual(['nv-avec-mention']);
      }
      const french = checkAuthenticity({ nom: 'Domaine Exemple Reserva', appellation: '', region: 'Loire', millesime: 'NV', valeurUnitaire: 0 }, null, NOV_2026);
      expect(codes(french)).toEqual(['nv-non-reference']);
    });

    it('un Cava hors référentiel peut être NV, comme un champagne', () => {
      const cava = checkAuthenticity({ nom: 'Bodegas Exemple Brut Nature', appellation: 'Cava', region: 'Cava', millesime: 'NV', valeurUnitaire: 0 }, null, NOV_2026);
      expect(cava.flags).toEqual([]);
      const toro = checkAuthenticity({ nom: 'Bodegas Exemple Tinto', appellation: 'Toro', region: 'Toro', millesime: 'NV', valeurUnitaire: 0 }, null, NOV_2026);
      expect(codes(toro)).toEqual(['nv-non-reference']);
    });
  });

  it("n'oppose pas une appellation communale à son grand cru (Vosne-Romanée / La Tâche)", () => {
    const result = checkAuthenticity(
      { nom: 'Domaine de la Romanée-Conti La Tâche', appellation: 'Vosne-Romanée Grand Cru', region: 'Bourgogne', millesime: '1999', valeurUnitaire: 0 },
      null,
      NOV_2026,
    );
    expect(result.flags).toEqual([]);
  });

  it('signale un millésime réputé faible vendu au-dessus du marché, sans parler de faux connu', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, millesime: '2013', valeurUnitaire: 4000 }, 2000);
    const flag = result.flags.find((f) => f.code === 'millesime-faible-surcote');
    expect(flag).toBeDefined();
    expect(flag?.message).not.toMatch(/contrefaçon|faux connu/i);
    expect(flag?.source.kind).toBe('interne');
  });

  it('borne le score de risque à 100 et cumule les signaux', () => {
    const result = checkAuthenticity(
      { nom: 'Petrus', appellation: 'Meursault', region: 'Bourgogne', millesime: '2035', valeurUnitaire: 50000 },
      3500,
      NOV_2026,
    );
    expect(result.riskScore).toBeLessThanOrEqual(100);
    expect(result.flags.length).toBeGreaterThanOrEqual(3);
    expect(result.verdict).toBe('suspect');
  });

  it('chaque signal cite sa source ; une source réglementaire donne son URL et sa clause', () => {
    const samples = [
      checkAuthenticity({ nom: 'Petrus', appellation: 'Meursault', region: 'Bourgogne', millesime: '2035', valeurUnitaire: 50000 }, 3500, NOV_2026),
      checkAuthenticity({ ...CLEAN_PETRUS, millesime: '1750' }, null, NOV_2026),
      checkAuthenticity({ ...CLEAN_PETRUS, millesime: '1870' }, null, NOV_2026),
      checkAuthenticity({ ...CLEAN_PETRUS, millesime: 'abc' }, null, NOV_2026),
      checkAuthenticity({ nom: 'Chateau Palmer', appellation: 'Margaux', region: 'Loire', millesime: '2013', valeurUnitaire: 900 }, 300, NOV_2026),
      checkAuthenticity(spanish('La Rioja Alta Gran Reserva 890', '2025'), null, NOV_2026),
      checkAuthenticity(spanish('Muga Prado Enea Gran Reserva', 'NV'), null, NOV_2026),
    ];
    const flags = samples.flatMap((result) => result.flags);
    expect(new Set(flags.map((flag) => flag.code)).size).toBeGreaterThanOrEqual(9);
    for (const flag of flags) {
      expect(flag.source.label.length, flag.code).toBeGreaterThan(10);
      if (flag.source.kind === 'reglementaire') {
        expect(flag.source.url, flag.code).toMatch(/^https:\/\//);
        expect(flag.source.clause?.length, flag.code).toBeGreaterThan(20);
      }
    }
    for (const rule of AGING_RULES) {
      expect(rule.source.url).toMatch(/^https:\/\//);
      expect(rule.minMonths.gran_reserva.tinto).toBe(60);
    }
  });
});

describe('lecture des mentions et du référentiel', () => {
  it('distingue « Reserva Especial » (nom de cuvée) de la mention « Reserva »', () => {
    expect(regulatedAgingMention('Vega Sicilia Único Reserva Especial')).toBeNull();
    expect(regulatedAgingMention('Marqués de Murrieta Castillo Ygay Gran Reserva Especial')).toBe('gran_reserva');
    expect(regulatedAgingMention('Viña Ardanza Reserva')).toBe('reserva');
    expect(regulatedAgingMention('Bodegas Exemple Crianza')).toBe('crianza');
    expect(regulatedAgingMention('Pingus')).toBeNull();
  });

  it('lit les mentions avec le lecteur de l’appariement, sans garder celles qui n’ont pas de règle d’élevage', () => {
    expect(regulatedAgingMention('La Rioja Alta 904 Gr. Rva 2010')).toBe('gran_reserva');
    expect(regulatedAgingMention('La Rioja Alta Gran Rva 890')).toBe('gran_reserva');
    expect(regulatedAgingMention('López de Heredia Viña Tondonia Rva 2012')).toBe('reserva');
    // « roble » et « joven » sont lues par l'appariement mais n'ont ni durée minimale ni millésime obligatoire.
    expect(regulatedAgingMention('Protos Roble')).toBeNull();
    expect(regulatedAgingMention('Bodegas Exemple Joven')).toBeNull();
    expect(codes(checkAuthenticity(spanish('Bodegas Exemple Roble', '2026', 'DO Ribera del Duero'), null, NOV_2026))).toEqual([]);
  });

  it('rapproche le vin le plus précis du référentiel', () => {
    expect(matchReferentielWine('Vega Sicilia Unico Reserva Especial')?.name).toBe('Vega Sicilia Único Reserva Especial');
    expect(matchReferentielWine('Vega Sicilia Único 2010 magnum')?.name).toBe('Vega Sicilia Único');
    expect(matchReferentielWine('Unico')?.name).toBe('Vega Sicilia Único');
    // Un alias d'un seul mot ne rapproche rien par inclusion.
    expect(matchReferentielWine('Bodega Unico Tinto')).toBeNull();
    expect(matchReferentielWine('')).toBeNull();
  });

  it('lit une appellation avec sa désignation', () => {
    expect(matchReferentielAppellation('DO Ribera del Duero')?.name).toBe('Ribera del Duero');
    expect(matchReferentielAppellation('Rioja DOCa')?.name).toBe('Rioja');
    expect(matchReferentielAppellation('Bolgheri Sassicaia DOC')?.name).toBe('Bolgheri Sassicaia');
    expect(matchReferentielAppellation('Inconnue')).toBeNull();
  });

  it('calcule la première date de commercialisation depuis le 1er octobre de la vendange', () => {
    const rioja = AGING_RULES.find((rule) => rule.appellation === 'Rioja')!;
    expect(earliestReleaseDate(rioja, 2024, 60).toISOString().slice(0, 10)).toBe('2029-10-01');
    expect(earliestReleaseDate(rioja, 2020, 24).toISOString().slice(0, 10)).toBe('2022-10-01');
  });
});
