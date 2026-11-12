import { describe, expect, it } from 'vitest';
import { FAITS_PUBLICS } from '../faits-publics.data';
import { SOURCE_REGISTRY, sourceDefinition } from '../registry';
import { FICHES_LEGALITE } from './fiches.data';
import { ficheDeHote, finDeValidite, hoteDe, problemesFiche, verifierSource, type FicheLegalite, type VerdictSource } from './legalite';

/** Motif d'un refus (null si la source est acceptée). */
const motif = (verdict: VerdictSource) => ('motif' in verdict ? verdict.motif : null);

const today = () => new Date().toISOString().slice(0, 10);
const fiche = (overrides: Partial<FicheLegalite> = {}): FicheLegalite => ({
  ...FICHES_LEGALITE.find((f) => f.id === 'bonhams')!,
  ...overrides,
});

describe('fiches de légalité des sources (#69)', () => {
  it('chaque hôte du jeu faits-publics a une fiche « autorisé » de moins de 12 mois', () => {
    const hosts = [...new Set(FAITS_PUBLICS.map((row) => hoteDe(row.url)!))].sort();
    expect(hosts.length).toBeGreaterThan(0);
    const problems = hosts.flatMap((host) => {
      const verdict = verifierSource(`https://${host}/`, today(), FICHES_LEGALITE);
      return verdict.ok ? [] : [`${host} : ${motif(verdict)}`];
    });
    expect(problems).toEqual([]);
  });

  it('chaque ligne du jeu passe le contrôle de légalité', () => {
    const refused = FAITS_PUBLICS.filter((row) => !verifierSource(row.url, today(), FICHES_LEGALITE).ok).map((row) => row.external_ref);
    expect(refused).toEqual([]);
  });

  it('les fiches sont complètes et cohérentes avec leur décision', () => {
    const problems = FICHES_LEGALITE.flatMap((f) => problemesFiche(f).map((p) => `${f.id} : ${p}`));
    expect(problems).toEqual([]);
    const ids = FICHES_LEGALITE.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    const hosts = FICHES_LEGALITE.flatMap((f) => f.hotes);
    expect(new Set(hosts).size).toBe(hosts.length);
    for (const f of FICHES_LEGALITE) {
      expect(f.validationJuridique, f.id).toBe('à valider par un juriste');
      // Une fiche cite au moins une clause, ou dit pourquoi aucune n'a pu l'être.
      expect(f.cgu.clauses.length > 0 || /non vérifié|aucune|introuvable/i.test(f.cgu.constat), f.id).toBe(true);
    }
  });

  it('les 24 sites du relevé du 2026-11-01 ont une fiche : 546 lignes avant décision', () => {
    const faits = FICHES_LEGALITE.filter((f) => f.perimetre === 'faits-publics');
    expect(faits.flatMap((f) => f.hotes)).toHaveLength(24);
    expect(faits.reduce((sum, f) => sum + (f.volume?.lignes ?? 0), 0)).toBe(546);
    // Les sites retirés ne laissent aucune ligne dans le jeu.
    for (const f of faits.filter((x) => x.decision !== 'autorisé')) {
      expect(FAITS_PUBLICS.filter((row) => f.hotes.includes(hoteDe(row.url)!)), f.id).toEqual([]);
    }
  });

  it('reporte les sources espagnoles avec leur statut et leur prochaine étape', () => {
    const spanish = FICHES_LEGALITE.filter((f) => f.perimetre === 'espagne');
    for (const id of ['setdart', 'idealwine', 'catawiki', 'ansorena', 'lavinia', 'decantalo', 'eambrosia', 'ine']) {
      const f = spanish.find((x) => x.id === id);
      expect(f, id).toBeDefined();
      if (f!.decision !== 'autorisé') expect(f!.prochaineEtape, id).toBeTruthy();
    }
    // Les demandes d'accès suivies dans #195.
    for (const id of ['setdart', 'idealwine', 'catawiki', 'lavinia', 'decantalo', 'vinissimus']) {
      expect(spanish.find((x) => x.id === id)?.prochaineEtape, id).toContain('#195');
    }
    expect(spanish.find((x) => x.id === 'idealwine')?.decision).toBe('refusé');
    expect(spanish.find((x) => x.id === 'setdart')?.decision).toBe('à demander');
  });

  it('eBay est exclu des cotes, avec la clause de sa licence', () => {
    const ebay = FICHES_LEGALITE.find((f) => f.id === 'ebay')!;
    expect(ebay.decision).toBe('exclu');
    expect(ebay.cgu.url).toBe('https://www.edp.ebay.com/join/api-license-agreement');
    expect(ebay.cgu.clauses.some((c) => c.texte.includes('to suggest or model prices'))).toBe(true);
    const source = sourceDefinition('ebay')!;
    expect(source.exclueDesCotes).toBe(true);
    expect(source.ficheLegalite).toBe('ebay');
    expect(source.licenseNote).toContain('model prices');
    // Aucune autre source n'est exclue des cotes.
    expect(SOURCE_REGISTRY.filter((s) => s.exclueDesCotes).map((s) => s.id)).toEqual(['ebay']);
  });

  it('LWIN : licence CC BY 4.0 vérifiée sur la page de licence', () => {
    const lwin = FICHES_LEGALITE.find((f) => f.id === 'lwin')!;
    expect(lwin.decision).toBe('autorisé');
    expect(lwin.cgu.constat).toContain('creativecommons.org/licenses/by/4.0');
    expect(sourceDefinition('lwin')?.licenseNote).toContain('CC BY 4.0');
  });

  it('chaque fiche citée par le registre existe', () => {
    for (const source of SOURCE_REGISTRY.filter((s) => s.ficheLegalite)) {
      expect(FICHES_LEGALITE.some((f) => f.id === source.ficheLegalite), source.id).toBe(true);
    }
  });
});

describe('verifierSource', () => {
  const fiches = [fiche({ revue: '2026-01-15' }), fiche({ id: 'refus', hotes: ['refus.example'], decision: 'refusé', prochaineEtape: 'aucune' })];

  it('accepte un hôte couvert, avec ou sans www., pendant 12 mois', () => {
    expect(verifierSource('https://www.bonhams.com/auction/1/lot/2', '2026-11-12', fiches).ok).toBe(true);
    expect(verifierSource('https://bonhams.com/x', '2027-01-14', fiches).ok).toBe(true);
    expect(finDeValidite('2026-01-15')).toBe('2027-01-15');
  });

  it('refuse une fiche de plus de 12 mois, une décision autre que « autorisé », un hôte sans fiche', () => {
    const expired = verifierSource('https://www.bonhams.com/x', '2027-01-15', fiches);
    expect(expired).toMatchObject({ ok: false });
    expect(motif(expired)).toContain('plus de 12 mois');
    const refused = verifierSource('https://refus.example/page', '2026-11-12', fiches);
    expect(motif(refused)).toBe('fiche refus : refusé');
    const missing = verifierSource('https://www.exemple-maison.com/lot', '2026-11-12', fiches);
    expect(motif(missing)).toBe('aucune fiche de légalité pour exemple-maison.com');
    // Un sous-domaine n'hérite pas de la fiche du domaine.
    expect(verifierSource('https://shop.bonhams.com/x', '2026-11-12', fiches).ok).toBe(false);
    expect(verifierSource('pas une url', '2026-11-12', fiches).ok).toBe(false);
  });

  it('trouve la fiche d’un hôte', () => {
    expect(ficheDeHote('WWW.Bonhams.com', fiches)?.id).toBe('bonhams');
    expect(ficheDeHote('', fiches)).toBeNull();
  });

  it('signale une fiche « autorisé » sans lecture effective', () => {
    expect(problemesFiche(fiche({ cgu: { ...fiche().cgu, statutHttp: 403 } }))).toContain('autorisé sans conditions lues');
    expect(problemesFiche(fiche({ robots: { statutHttp: 403, pagesInterdites: null, robotsIa: '' } }))).toContain('autorisé sans robots.txt vérifié');
    expect(problemesFiche(fiche({ reserveTdm: { constat: 'tdmrep', reserve: true } }))).toContain('autorisé malgré une réserve TDM non levée');
    expect(problemesFiche(fiche({ decision: 'à demander', prochaineEtape: null }))).toContain('prochaine étape manquante');
    expect(problemesFiche(fiche({ hotes: ['www.bonhams.com'] }))).toContain('hôte non normalisé');
  });
});
