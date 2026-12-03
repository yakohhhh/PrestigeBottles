import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION } from '../faits-publics.data';
import { IG_ESPAGNE_SOURCE } from '../ig-espagne.data';
import { SOURCE_REGISTRY, sourceDefinition } from '../registry';
import { FICHES_LEGALITE } from './fiches.data';
import {
  estProvisoire,
  ficheDeHote,
  FIN_PROVISOIRE,
  finDeValidite,
  finDeValiditeFiche,
  hoteDe,
  problemesFiche,
  verifierSource,
  type FicheLegalite,
  type VerdictSource,
} from './legalite';

/** Motif d'un refus (null si la source est acceptée). */
const motif = (verdict: VerdictSource) => ('motif' in verdict ? verdict.motif : null);

/**
 * Date de contrôle du jeu : sa version (date du relevé), jamais l'horloge
 * murale, pour que la CI ne casse pas le jour où une fiche expire. Le refus
 * des fiches périmées à la date réelle est testé avec des dates fixes
 * (`verifierSource`) et appliqué par l'outil et par le connecteur.
 */
const JOUR_DU_JEU = FAITS_PUBLICS_VERSION;
const fiche = (overrides: Partial<FicheLegalite> = {}): FicheLegalite => ({
  ...FICHES_LEGALITE.find((f) => f.id === 'bonhams')!,
  relecteur: 'agent (test), relecture humaine à faire',
  typeRelecteur: 'agent',
  ...overrides,
});
/** Fiches « autorisé » relues par une personne nommée le 2026-11-27 (#263) ; Baghera/wines y a été exclue. */
const RELUES_263 = ['wine-industry-advisor', 'vinmonopolet', 'lyon-encheres', 'bonhams', 'avignon-encheres', 'endeavour-group', 'winenews',
  'ine', 'eambrosia', 'mapa', 'subarna', 'auctionet', 'baghera-wines', 'munich-wine-company', 'lwin'];
/** Fiche relue par une personne nommée : vaut 12 mois. */
const humaine = (overrides: Partial<FicheLegalite> = {}) => fiche({ relecteur: 'Relectrice Nommée (juriste)', typeRelecteur: 'humain', ...overrides });

describe('fiches de légalité des sources (#69)', () => {
  it('chaque hôte du jeu faits-publics a une fiche « autorisé » valide à la date du jeu', () => {
    const hosts = [...new Set(FAITS_PUBLICS.map((row) => hoteDe(row.url)!))].sort();
    expect(hosts.length).toBeGreaterThan(0);
    const problems = hosts.flatMap((host) => {
      const verdict = verifierSource(`https://${host}/`, JOUR_DU_JEU, FICHES_LEGALITE);
      return verdict.ok ? [] : [`${host} : ${motif(verdict)}`];
    });
    expect(problems).toEqual([]);
  });

  it('chaque ligne du jeu passe le contrôle de légalité', () => {
    const refused = FAITS_PUBLICS.filter((row) => !verifierSource(row.url, JOUR_DU_JEU, FICHES_LEGALITE).ok).map((row) => row.external_ref);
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
    // Les sources évaluées le 2026-11-23 (collecte) ont leur propre relevé : hors du compte.
    const faits = FICHES_LEGALITE.filter((f) => f.perimetre === 'faits-publics' && f.volume?.releve === '2026-11-01');
    expect(faits.flatMap((f) => f.hotes)).toHaveLength(24);
    expect(faits.reduce((sum, f) => sum + (f.volume?.lignes ?? 0), 0)).toBe(546);
    // Les sites retirés ne laissent aucune ligne dans le jeu.
    for (const f of faits.filter((x) => x.decision !== 'autorisé')) {
      expect(FAITS_PUBLICS.filter((row) => f.hotes.includes(hoteDe(row.url)!)), f.id).toEqual([]);
    }
  });

  it('reporte les sources espagnoles avec leur statut et leur prochaine étape', () => {
    const spanish = FICHES_LEGALITE.filter((f) => f.perimetre === 'espagne');
    for (const id of ['setdart', 'idealwine', 'catawiki', 'ansorena', 'lavinia', 'decantalo', 'ine']) {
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
    // Conditions des cavistes lues le 2026-11-30 (#195) : usage commercial interdit, accord écrit seulement.
    for (const id of ['lavinia', 'decantalo', 'vinissimus']) {
      const f = spanish.find((x) => x.id === id)!;
      expect([f.cgu.lu, f.cgu.clauses.length], id).toEqual(['2026-11-30', 1]);
      expect(motif(verifierSource(`https://${f.hotes[0]}/`, '2026-11-30', FICHES_LEGALITE)), id).toBe(`fiche ${id} : refusé`);
    }
    // Catawiki (revue de #290) : une seule URL pour ses conditions, celle de la fiche, reprise par le registre des demandes.
    const catawiki = spanish.find((x) => x.id === 'catawiki')!;
    const demandes = readFileSync(resolve(__dirname, '../../../../docs/sources/demandes-acces.md'), 'utf8');
    const urlsCatawiki = [...`${JSON.stringify(catawiki)} ${demandes}`.matchAll(/https?:\/\/[\w.-]*catawiki\.com[^\s)'"`]*/g)].map((m) => m[0]);
    expect(urlsCatawiki.length).toBeGreaterThanOrEqual(2);
    expect(new Set(urlsCatawiki)).toEqual(new Set([catawiki.cgu.url]));
    // Collecte du 2026-11-23 (#264) : 11 maisons espagnoles de plus (Subarna, « autorisé », est comptée avec les faits publics).
    for (const id of ['balclis', 'subastas-segre', 'todocoleccion', 'abalarte', 'oemv-oive', 'templum-fine-art']) {
      const f = spanish.find((x) => x.id === id);
      expect(f?.decision, id).toBe('à demander');
      expect(f?.prochaineEtape, id).toContain('#195');
    }
    for (const id of ['alcala-subastas', 'la-suite-subastas']) expect(spanish.find((x) => x.id === id)?.decision, id).toBe('refusé');
    for (const id of ['goya-subastas', 'soler-y-llach', 'subastas-darley']) expect(spanish.find((x) => x.id === id)?.decision, id).toBe('exclu');
  });

  it('les 30 sources évaluées le 2026-11-23 (collecte, #264) : clauses courtes, 3 « autorisé » relues (#263), Baghera exclue', () => {
    // Les 4 « autorisé » de la collecte ont leurs conditions relues le 2026-11-27 (#263) : `cgu.lu` est celui de cette relecture.
    const reluesCollecte = ['subarna', 'auctionet', 'baghera-wines', 'munich-wine-company'];
    const collecte = FICHES_LEGALITE.filter((f) => f.cgu.lu === '2026-11-23' || reluesCollecte.includes(f.id));
    expect(collecte).toHaveLength(30);
    for (const f of collecte) {
      const relue = RELUES_263.includes(f.id);
      expect([f.id, f.typeRelecteur, f.revue]).toEqual(relue ? [f.id, 'humain', '2026-11-27'] : [f.id, 'agent', '2026-11-23']);
      expect(estProvisoire(f), f.id).toBe(!relue);
      for (const clause of f.cgu.clauses) expect(clause.texte.split(/\s+/).length, `${f.id} : ${clause.texte}`).toBeLessThanOrEqual(15);
      if (f.decision !== 'autorisé') expect(f.prochaineEtape, f.id).toBeTruthy();
    }
    const parDecision = Object.fromEntries(
      (['autorisé', 'à demander', 'refusé', 'exclu'] as const).map((d) => [d, collecte.filter((f) => f.decision === d).map((f) => f.id).sort()]),
    );
    expect(parDecision['autorisé']).toEqual(['auctionet', 'munich-wine-company', 'subarna']);
    expect(parDecision['refusé']).toEqual(['alcala-subastas', 'la-suite-subastas']);
    expect(parDecision['exclu']).toEqual(['baghera-wines', 'besch-cannes-encheres', 'cavex', 'goya-subastas', 'lempertz', 'soler-y-llach', 'steinfels', 'subastas-darley', 'van-ham']);
    expect(parDecision['à demander']).toHaveLength(16);
    // Les demandes d'accès sont suivies dans #264.
    for (const f of collecte.filter((x) => x.decision === 'à demander')) expect(f.prochaineEtape, f.id).toContain('#264');
    // Les 3 « autorisé » ont un relevé du 2026-11-23 ; relues par une personne, elles valent 12 mois à compter du 2026-11-27.
    const hotes: Record<string, string[]> = {
      'munich-wine-company': ['https://www.munichwinecompany.com/auctions/341', 'https://cms.munichwinecompany.eu/api/auctions'],
      auctionet: ['https://auctionet.com/en/2851234-vega-sicilia-unico-1994'],
      subarna: ['https://www.subarna.net/es/lote/1'],
    };
    for (const f of collecte.filter((x) => x.decision === 'autorisé')) {
      expect(f.volume?.releve, f.id).toBe('2026-11-23');
      expect(f.modeCollecte, f.id).toEqual(['agent', 'manuel']);
      for (const url of hotes[f.id]) {
        expect(verifierSource(url, '2026-11-23', FICHES_LEGALITE), url).toEqual({ ok: true, fiche: f });
        expect(verifierSource(url, '2027-11-26', FICHES_LEGALITE).ok, url).toBe(true);
        expect(motif(verifierSource(url, '2027-11-27', FICHES_LEGALITE)), url).toContain('plus de 12 mois');
      }
    }
    expect(collecte.filter((f) => f.decision === 'autorisé').reduce((sum, f) => sum + (f.volume?.lignes ?? 0), 0)).toBe(64 + 35);
    // Baghera/wines, exclue pour données inexactes : aucun de ses hôtes ne passe.
    for (const url of ['https://www.bagherawines.com/en/terms-of-use/', 'https://www.bagherawines.auction/assets/uploads/bilan/catalogues/144/sale_Kipling11-report.pdf']) {
      expect(motif(verifierSource(url, '2026-11-27', FICHES_LEGALITE)), url).toBe('fiche baghera-wines : exclu');
    }
    // Un hôte « à demander » ou « refusé » de la collecte ne passe pas, même le jour de la revue.
    expect(motif(verifierSource('https://www.artcurial.com/fr/resultats', '2026-11-23', FICHES_LEGALITE))).toBe('fiche artcurial : à demander');
    expect(motif(verifierSource('https://www.alcalasubastas.es/es/lote/1', '2026-11-23', FICHES_LEGALITE))).toBe('fiche alcala-subastas : refusé');
  });

  it('les sources du référentiel espagnol (eAmbrosia, MAPA) n\'admettent aucune ligne de prix, même autorisées', () => {
    for (const [id, url] of [
      ['eambrosia', 'https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/'],
      ['mapa', 'https://www.mapa.gob.es/es/alimentacion/temas/calidad-diferenciada/dop-igp/'],
    ] as const) {
      const fiche = FICHES_LEGALITE.find((f) => f.id === id)!;
      expect([fiche.perimetre, fiche.decision], id).toEqual(['referentiel', 'autorisé']);
      expect(verifierSource(url, '2026-11-23', FICHES_LEGALITE), id).toEqual({ ok: false, motif: `fiche ${id} : source de référentiel, aucun prix`, fiche });
    }
    // Même hôte que le registre : une page de prix de la Commission ne passe pas non plus.
    expect(verifierSource('https://ec.europa.eu/info/prix-vins.html', '2026-11-23', FICHES_LEGALITE).ok).toBe(false);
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

  it('eAmbrosia et MAPA (référentiel des IG espagnoles, #196) : réutilisation autorisée, relues par une personne (#263), clauses courtes', () => {
    const eambrosia = FICHES_LEGALITE.find((f) => f.id === 'eambrosia')!;
    const mapa = FICHES_LEGALITE.find((f) => f.id === 'mapa')!;
    expect(eambrosia.cgu.url).toBe('https://commission.europa.eu/legal-notice_en');
    expect(eambrosia.cgu.clauses.map((c) => c.texte).join(' ')).toContain('(CC BY 4.0)');
    expect(eambrosia.cgu.clauses.map((c) => c.sujet).join(' ')).toContain('2011/833/UE');
    expect(mapa.cgu.url).toBe('https://www.mapa.gob.es/es/atencion-al-ciudadano/aviso-legal');
    expect(mapa.cgu.clauses.map((c) => c.texte).join(' ')).toContain('sin necesidad de autorización expresa');
    expect(mapa.cgu.clauses.map((c) => c.sujet).join(' ')).toContain('Ley 37/2007');
    for (const f of [eambrosia, mapa]) {
      expect([f.id, f.decision, f.typeRelecteur, f.revue]).toEqual([f.id, 'autorisé', 'humain', '2026-11-27']);
      expect(estProvisoire(f), f.id).toBe(false);
      // Citations courtes : 15 mots au plus.
      for (const clause of f.cgu.clauses) expect(clause.texte.split(/\s+/).length, clause.texte).toBeLessThanOrEqual(15);
    }
    // Les URL du relevé (registre, API, PDF du MAPA) sont couvertes 12 mois après la relecture, pas au-delà.
    for (const url of [IG_ESPAGNE_SOURCE.url, IG_ESPAGNE_SOURCE.api, IG_ESPAGNE_SOURCE.mapaUrl]) {
      expect(verifierSource(url, '2027-11-26', FICHES_LEGALITE, 'referentiel').ok, url).toBe(true);
      expect(verifierSource(url, '2027-11-27', FICHES_LEGALITE, 'referentiel').ok, url).toBe(false);
      // Jamais comme source de prix.
      expect(verifierSource(url, '2026-12-31', FICHES_LEGALITE).ok, url).toBe(false);
    }
  });

  it('chaque fiche citée par le registre existe', () => {
    for (const source of SOURCE_REGISTRY.filter((s) => s.ficheLegalite)) {
      expect(FICHES_LEGALITE.some((f) => f.id === source.ficheLegalite), source.id).toBe(true);
    }
  });
});

describe('verifierSource', () => {
  const fiches = [humaine({ revue: '2026-01-15' }), fiche({ id: 'refus', hotes: ['refus.example'], decision: 'refusé', prochaineEtape: 'aucune' })];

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

  it('fiche relue par un agent seul : provisoire, valable jusqu’au 2026-12-31 inclus, puis refusée', () => {
    const agent = [fiche({ revue: '2026-11-12' })];
    expect(FIN_PROVISOIRE).toBe('2026-12-31');
    expect(estProvisoire(agent[0])).toBe(true);
    expect(finDeValiditeFiche(agent[0])).toBe('2027-01-01');
    expect(verifierSource('https://www.bonhams.com/x', '2026-12-31', agent).ok).toBe(true);
    const expired = verifierSource('https://www.bonhams.com/x', '2027-01-01', agent);
    expect(expired).toMatchObject({ ok: false });
    expect(motif(expired)).toBe("fiche bonhams provisoire (relue par un agent seul), valable jusqu'au 2026-12-31 : relecture humaine à faire (#69, #207)");
    // Relue par une personne nommée : 12 mois à compter de la revue.
    const human = [humaine({ revue: '2026-11-12' })];
    expect(estProvisoire(human[0])).toBe(false);
    expect(finDeValiditeFiche(human[0])).toBe('2027-11-12');
    expect(verifierSource('https://www.bonhams.com/x', '2027-11-11', human).ok).toBe(true);
    expect(motif(verifierSource('https://www.bonhams.com/x', '2027-11-12', human))).toContain('plus de 12 mois');
    // Une revue d'agent plus ancienne garde la limite des 12 mois si elle tombe avant.
    expect(finDeValiditeFiche(fiche({ revue: '2025-12-01' }))).toBe('2026-12-01');
  });

  it('fiches relues par une personne le 2026-11-27 (#263) : 12 mois ; toutes les autres restent provisoires (#69, #207)', () => {
    for (const f of FICHES_LEGALITE) {
      const relue = RELUES_263.includes(f.id);
      expect([f.id, f.typeRelecteur, f.relecteur]).toEqual(relue ? [f.id, 'humain', 'Paul Bast (paullz57)'] : [f.id, 'agent', f.relecteur]);
      expect([f.id, finDeValiditeFiche(f)]).toEqual([f.id, relue ? '2027-11-27' : '2027-01-01']);
      // Conditions relues sur la page source le jour de la relecture (convention de fiches.data.ts).
      if (relue) expect([f.id, f.cgu.lu]).toEqual([f.id, '2026-11-27']);
      // Une fiche relue par une personne ne se dit plus provisoire ni relue par un agent seul.
      if (relue) expect(`${f.motif} ${f.prochaineEtape ?? ''}`, f.id).not.toMatch(/provisoire|agent seul|relecture humaine/i);
    }
    // Au lendemain de la fin provisoire, seules les lignes des fiches relues par une personne restent acceptées.
    const acceptees = FAITS_PUBLICS.filter((row) => verifierSource(row.url, '2027-01-01', FICHES_LEGALITE).ok);
    expect(acceptees.length).toBeGreaterThan(0);
    for (const row of acceptees) expect(RELUES_263, row.url).toContain(ficheDeHote(hoteDe(row.url)!, FICHES_LEGALITE)?.id);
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
    // « humain » exige une personne nommée : un agent ou une relecture « à faire » restent provisoires.
    expect(problemesFiche(fiche({ typeRelecteur: 'humain' }))).toContain('relecteur humain non nommé');
    expect(problemesFiche(humaine())).toEqual([]);
    expect(problemesFiche(fiche({ typeRelecteur: 'personne' as FicheLegalite['typeRelecteur'] }))).toContain('type de relecteur');
  });
});
