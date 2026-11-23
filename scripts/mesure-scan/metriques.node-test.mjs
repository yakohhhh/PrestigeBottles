import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  METHODES,
  agreger,
  agregerPar,
  calibrer,
  calibrerSeuils,
  comparaisonAvantApres,
  comparer,
  contientExif,
  decision,
  evaluerPhoto,
  indexerReferentiel,
  lireVerite,
  methodeDuPassage,
  modelesTesseractManquants,
  parRegle,
  parseCsv,
  partitionParBouteille,
  piresErreurs,
  predictionEchec,
  quantile,
  rendreMarkdown,
  resoudreVin,
  slugify,
  verdictObjectif,
  versPrediction,
  wilson,
} from './metriques.mjs';

const ENTETE =
  'photo_id,fichier,bouteille_id,condition,face,vin_id,producteur,cuvee,millesime,appellation,pays,format_cl,code_barres,sha256,prix_reference_eur,saisi_le,exemple';

function verite(photo_id, attendu = {}) {
  return {
    photo_id,
    fichier: `${photo_id}.jpg`,
    bouteille_id: 'b01',
    condition: 'nette',
    face: 'etiquette',
    vin_id: 'vega-sicilia-unico',
    producteur: 'Vega Sicilia',
    cuvee: 'Vega Sicilia Único',
    millesime: '2012',
    appellation: 'Ribera del Duero',
    pays: 'ES',
    format_cl: '75',
    code_barres: '',
    sha256: '',
    prix_reference_eur: '',
    saisi_le: '2026-11-22',
    exemple: 'non',
    ...attendu,
  };
}

function prediction(attendu = {}) {
  return {
    vin_id: 'vega-sicilia-unico',
    producteur: 'Vega Sicilia',
    cuvee: 'Vega Sicilia Unico',
    millesime: 2012,
    appellation: 'RIBERA DEL DUERO',
    format_cl: undefined,
    code_barres: null,
    confiance: 90,
    prix_eur: null,
    ...attendu,
  };
}

/**
 * Jeu synthétique attendu / prédit de 6 photos (3 bouteilles × 2 conditions) :
 * juste et confiant, millésime faux mais confiant (erreur grave), vin faux peu
 * confiant, pipeline sans résultat, NV juste, code-barres lu.
 */
function jeuSynthetique(seuils) {
  const cas = [
    [verite('p1'), prediction()],
    [verite('p2', { condition: 'faible_lumiere' }), prediction({ millesime: 2002, confiance: 85 })],
    [verite('p3', { bouteille_id: 'b02', vin_id: 'pingus', producteur: 'Dominio de Pingus', cuvee: 'Pingus', millesime: '2015' }), prediction({ confiance: 55 })],
    [verite('p4', { bouteille_id: 'b02', condition: 'angle_reflet', vin_id: 'pingus', producteur: 'Dominio de Pingus', cuvee: 'Pingus', millesime: '2015' }), prediction({ vin_id: null, producteur: null, cuvee: null, millesime: null, appellation: null, confiance: null })],
    [verite('p5', { bouteille_id: 'b03', pays: 'FR', vin_id: 'dom-perignon', producteur: 'Moët & Chandon', cuvee: 'Dom Pérignon', millesime: 'NV', appellation: 'Champagne', code_barres: '3185370000335' }), prediction({ vin_id: 'dom-perignon', producteur: 'Moet et Chandon', cuvee: 'Dom Perignon', millesime: null, appellation: 'Champagne', code_barres: '3185370000335', confiance: 70, prix_eur: 220 })],
    [verite('p6', { bouteille_id: 'b03', pays: 'FR', face: 'contre_etiquette', vin_id: 'dom-perignon', producteur: 'Moët & Chandon', cuvee: 'Dom Pérignon', millesime: 'NV', appellation: 'Champagne', prix_reference_eur: '200' }), prediction({ vin_id: 'dom-perignon', producteur: 'Moët & Chandon', cuvee: 'Dom Pérignon', millesime: null, appellation: 'Champagne', code_barres: '4006381333931', confiance: 40, prix_eur: 220 })],
  ];
  return cas.map(([attendu, predit]) => evaluerPhoto(attendu, predit, seuils));
}

describe('lecture de la vérité de référence', () => {
  it('lit le modèle versionné, écarte les lignes d\'exemple et ne mesure rien', () => {
    const modele = readFileSync(new URL('../../docs/templates/corpus-scan.csv', import.meta.url), 'utf8');
    const { lignes, exemples, erreurs } = lireVerite(modele);
    assert.deepEqual(erreurs, []);
    assert.equal(exemples, 2);
    assert.equal(lignes.length, 0);
  });

  it('gère guillemets, virgules et CRLF', () => {
    const { records } = parseCsv('a,b\r\n"x, ""y""",2\r\n\r\n');
    assert.deepEqual(records, [{ a: 'x, "y"', b: '2' }]);
  });

  it('signale les lignes invalides au lieu de les mesurer', () => {
    const ligne = 'p1,p1.jpg,b01,flou,etiquette,Vega Sicilia,Vega Sicilia,Único,12,,ES,75,,,,,non';
    const { lignes, erreurs } = lireVerite(`${ENTETE}\n${ligne}\n${ligne}`);
    assert.equal(lignes.length, 0);
    assert.equal(erreurs.length, 2);
    assert.match(erreurs[0], /condition « flou »/);
    assert.match(erreurs[0], /vin_id « Vega Sicilia »/);
    assert.match(erreurs[0], /millesime « 12 »/);
    assert.match(erreurs[0], /saisi_le absent/);
    assert.match(erreurs[1], /en double/);
  });

  it('refuse une empreinte SHA-256 mal formée, accepte une empreinte de 64 caractères', () => {
    const ligne = (sha) => `p1,p1.jpg,b01,nette,etiquette,unico,Vega Sicilia,Único,2012,Ribera del Duero,ES,75,,${sha},,2026-11-22,non`;
    assert.match(lireVerite(`${ENTETE}\n${ligne('abc')}`).erreurs.join(' '), /sha256 invalide/);
    const ok = lireVerite(`${ENTETE}\n${ligne('a'.repeat(64))}`);
    assert.deepEqual([ok.lignes.length, ok.erreurs.length], [1, 0]);
  });

  it('refuse un fichier sans les colonnes du protocole', () => {
    assert.match(lireVerite('photo_id,fichier\np1,p1.jpg').erreurs[0], /Colonnes manquantes/);
  });

  it('refuse une contenance illisible, accepte « 37,5 »', () => {
    const ligne = (format) => `p1,p1.jpg,b01,nette,etiquette,unico,Vega Sicilia,Único,2012,Ribera del Duero,ES,"${format}",,,,2026-11-22,non`;
    assert.match(lireVerite(`${ENTETE}\n${ligne('magnum')}`).erreurs.join(' '), /format_cl « magnum »/);
    assert.equal(lireVerite(`${ENTETE}\n${ligne('37,5')}`).lignes.length, 1);
  });
});

describe('comparaison attendu / prédit', () => {
  it('slugify suit la règle de la base', () => {
    assert.equal(slugify('Vega Sicilia Único'), 'vega-sicilia-unico');
    assert.equal(slugify("Château d'Yquem"), 'chateau-d-yquem');
  });

  it('compare chaque champ sans tenir compte des accents ni de la casse', () => {
    const [juste, millesimeFaux] = jeuSynthetique();
    assert.deepEqual(juste.champs, { vin: true, producteur: true, cuvee: true, millesime: true, appellation: true, format: null, code_barres: true });
    assert.equal(juste.decision, 'confirmer');
    assert.equal(juste.erreurGrave, false);
    assert.equal(millesimeFaux.champs.vin, true);
    assert.equal(millesimeFaux.vinEtMillesime, false);
    assert.equal(millesimeFaux.erreurGrave, true);
  });

  it('un vin non millésimé est juste quand aucun millésime n\'est lu', () => {
    const nv = jeuSynthetique()[4];
    assert.equal(nv.champs.millesime, true);
    assert.equal(nv.vinEtMillesime, true);
    assert.equal(nv.champs.producteur, false, '« Moet et Chandon » ≠ « Moët & Chandon » : exactitude stricte');
  });

  it('un pipeline sans résultat compte en abstention, jamais en réussite', () => {
    const vide = jeuSynthetique()[3];
    assert.equal(vide.decision, 'abstention');
    assert.equal(vide.vinEtMillesime, false);
    assert.equal(vide.erreurGrave, false);
  });

  it('décide confirmer / corriger / abstention selon les seuils', () => {
    assert.equal(decision(80, { confirmer: 80, corriger: 50 }), 'confirmer');
    assert.equal(decision(79, { confirmer: 80, corriger: 50 }), 'corriger');
    assert.equal(decision(49, { confirmer: 80, corriger: 50 }), 'abstention');
    assert.equal(decision(null), 'abstention');
  });
});

describe('agrégats', () => {
  it('vin hors référentiel : l’abstention n’est pas un échec, la confirmation est une erreur grave', () => {
    const hors = verite('h1', { bouteille_id: 'b09', vin_id: 'bodega-inconnue-crianza', producteur: 'Bodega Inconnue', cuvee: 'Crianza', millesime: '2019' });
    const abstention = evaluerPhoto(hors, prediction({ vin_id: null, confiance: 30 }), undefined, { auReferentiel: false });
    const confirme = evaluerPhoto(hors, prediction({ confiance: 95 }), undefined, { auReferentiel: false });
    assert.equal(abstention.decision, 'abstention');
    assert.equal(confirme.erreurGrave, true);
    const base = jeuSynthetique();
    const g = agreger([...base, abstention, confirme]);
    // Identification inchangée : les photos hors référentiel n'y entrent pas.
    assert.deepEqual([g.identificationVinMillesime.k, g.identificationVinMillesime.n], [3, 6]);
    assert.deepEqual([g.champs.vin.k, g.champs.vin.n], [4, 6]);
    assert.deepEqual([g.horsReferentiel.k, g.horsReferentiel.n], [1, 2]);
    assert.equal(g.erreursGraves.k, agreger(base).erreursGraves.k + 1);
    assert.ok(!piresErreurs([abstention]).length, 'une abstention hors référentiel n’est pas listée comme erreur');
    assert.equal(piresErreurs([confirme]).length, 1);
  });

  it('calcule exactitudes, identification, abstention, erreurs graves, code-barres et prix', () => {
    const g = agreger(jeuSynthetique());
    assert.equal(g.photos, 6);
    assert.equal(g.bouteilles, 3);
    assert.deepEqual([g.identificationVinMillesime.k, g.identificationVinMillesime.n], [3, 6]);
    assert.deepEqual([g.champs.vin.k, g.champs.vin.n], [4, 6]);
    assert.equal(g.champs.format.n, 0, 'format non extrait : non mesuré plutôt que compté faux');
    assert.deepEqual([g.decisions.confirmer.k, g.decisions.corriger.k, g.decisions.abstention.k], [2, 2, 2]);
    assert.deepEqual([g.erreursGraves.k, g.erreursGraves.n], [1, 6]);
    assert.deepEqual([g.justesseConfirmes.k, g.justesseConfirmes.n], [1, 2]);
    assert.deepEqual([g.codeBarres.decodage.k, g.codeBarres.decodage.n], [1, 1]);
    assert.deepEqual([g.codeBarres.lecturesFantomes.k, g.codeBarres.lecturesFantomes.n], [1, 5]);
    assert.deepEqual(g.prix, { n: 1, erreurRelativeMediane: 0.1 });
  });

  it('découpe par condition et par pays', () => {
    const parCondition = agregerPar(jeuSynthetique(), 'condition');
    assert.deepEqual(Object.keys(parCondition), ['angle_reflet', 'faible_lumiere', 'nette']);
    assert.equal(parCondition.nette.photos, 4);
    assert.deepEqual(Object.keys(agregerPar(jeuSynthetique(), 'pays')), ['ES', 'FR']);
  });

  it('borne chaque taux par un intervalle de Wilson', () => {
    assert.deepEqual(wilson(1, 1), [0.2065, 1]);
    assert.equal(wilson(0, 0), null);
    const [bas, haut] = wilson(27, 30);
    assert.ok(bas < 0.9 && haut > 0.9 && bas > 0.7);
  });

  it('quantiles par rang', () => {
    assert.equal(quantile([30, 10, 20, 40], 0.5), 20);
    assert.equal(quantile([30, 10, 20, 40], 0.95), 40);
    assert.equal(quantile([], 0.5), null);
  });
});

describe('calibration et rapport', () => {
  it('sépare calibrage et test par bouteille, jamais par photo', () => {
    const { calibrage, test } = partitionParBouteille(jeuSynthetique());
    assert.deepEqual([...new Set(calibrage.map((item) => item.bouteille_id))], ['b01', 'b03']);
    assert.deepEqual([...new Set(test.map((item) => item.bouteille_id))], ['b02']);
  });

  it('choisit le plus bas seuil sans confirmation fausse, sinon ne confirme jamais', () => {
    const evaluations = jeuSynthetique();
    const { seuils, courbe } = calibrerSeuils(evaluations, { erreurGraveMax: 0, effectifMin: 1 });
    // 90 juste, 85 millésime faux : seul un seuil > 85 ne confirme rien de faux.
    assert.equal(seuils.confirmer, 90);
    assert.equal(courbe.find((point) => point.seuil === 85).tauxFaux, 0.5);
    assert.equal(calibrerSeuils(evaluations, { erreurGraveMax: 0, effectifMin: 3 }).seuils.confirmer, 101);
  });

  it('repli : les seuils calibrés sont rejoués sur la moitié test', () => {
    const c = calibrer(jeuSynthetique(), METHODES.seuils);
    assert.equal(c.methode, METHODES.seuils);
    assert.deepEqual([c.photos, c.photosTest], [4, 2]);
    // Aucun seuil sûr sur 4 photos (effectif min 5) : rien n'est confirmé sur la moitié test.
    assert.equal(c.seuils.confirmer, 101);
    assert.equal(c.test.decisions.confirmer.k, 0);
  });

  it('décision de l\'application : résultats par règle et objectif ≤ 2 % sur la moitié test', () => {
    const evaluations = ['b01', 'b02', 'b03', 'b04'].flatMap((bouteille_id, index) =>
      ['nette', 'faible_lumiere'].map((condition) =>
        evaluerPhoto(verite(`${bouteille_id}-${condition}`, { bouteille_id, condition }), predictionApplication(index === 3 && condition === 'nette' ? { vin_id: 'pingus' } : {})),
      ),
    );
    const c = calibrer(evaluations, METHODES.application);
    assert.deepEqual([c.methode, c.photos, c.photosTest], [METHODES.application, 4, 4]);
    assert.deepEqual(c.regles.map((r) => [r.regle, r.photos, r.mauvaisConfirmes.k]), [['cuvee-exacte', 4, 0]]);
    assert.deepEqual([c.test.mauvaisConfirmes.k, c.test.mauvaisConfirmes.n], [1, 4]);
    assert.equal(c.verdict, 'depasse');
    assert.equal(verdictObjectif({ k: 0, n: 4, taux: 0, ic95: wilson(0, 4) }), 'non contredit');
    assert.equal(verdictObjectif({ k: 0, n: 300, taux: 0, ic95: wilson(0, 300) }), 'tenu');
    assert.equal(verdictObjectif({ k: 0, n: 0, taux: null, ic95: null }), 'non mesurable');
  });

  it('décision de l\'application : un millésime lu faux n\'est pas un mauvais vin confirmé (objectif de DECISION_THRESHOLDS)', () => {
    // Bon vin confirmé par `cuvee-exacte` partout ; millésime lu faux sur une photo de chaque moitié.
    const evaluations = ['b01', 'b02', 'b03', 'b04'].flatMap((bouteille_id) =>
      ['nette', 'faible_lumiere'].map((condition) =>
        evaluerPhoto(verite(`${bouteille_id}-${condition}`, { bouteille_id, condition }), predictionApplication(['b01', 'b02'].includes(bouteille_id) && condition === 'nette' ? { millesime: 2002 } : {})),
      ),
    );
    const c = calibrer(evaluations, METHODES.application);
    assert.deepEqual(c.regles.map((r) => [r.regle, r.mauvaisConfirmes.k, r.mauvaisConfirmes.n]), [['cuvee-exacte', 0, 4]]);
    assert.deepEqual([c.test.mauvaisConfirmes.k, c.test.mauvaisConfirmes.n], [0, 4]);
    assert.equal(c.verdict, 'non contredit', 'la règle n\'a confirmé aucun mauvais vin');
    // Les erreurs graves (millésime compris) restent publiées, hors objectif.
    assert.deepEqual([c.test.erreursGraves.k, c.test.erreursGraves.n], [1, 4]);
    const markdown = rendreMarkdown({
      nom: 'millesime',
      moteur: 'tesseract',
      methode: METHODES.application,
      seuils: { confirmer: 80, corriger: 50 },
      global: agreger(evaluations),
      parCondition: {},
      parPays: {},
      parFace: {},
      calibration: c,
      piresErreurs: piresErreurs(evaluations),
    });
    assert.match(markdown, /\| cuvee-exacte \| confirmer \| 4 \| 0\.0 % \(0\/4/);
    assert.match(markdown, /objectif ≤ 2\.0 % : \*\*non contredit/);
    assert.match(markdown, /Hors objectif : erreurs graves \(mauvais vin ou millésime lu faux, confirmé\) 25\.0 % \(1\/4/);
  });

  it('liste d\'abord les erreurs confirmées à tort', () => {
    const pires = piresErreurs(jeuSynthetique());
    assert.deepEqual(pires.map((item) => item.photo_id), ['p2', 'p3', 'p4']);
  });

  it('compare deux rapports et rend un Markdown déterministe', () => {
    const avant = agreger(jeuSynthetique({ confirmer: 101, corriger: 0 }));
    const apres = agreger(jeuSynthetique());
    const ligne = comparer(avant, apres).find((row) => row.indicateur === 'Abstention');
    assert.equal(ligne.avant, 0.1667);
    assert.equal(ligne.apres, 0.3333);
    const evaluations = jeuSynthetique();
    const rapport = {
      nom: 'test',
      moteur: 'tesseract',
      veriteSaisieLe: '2026-11-22',
      seuils: { confirmer: 80, corriger: 50 },
      global: agreger(evaluations),
      parCondition: agregerPar(evaluations, 'condition'),
      parPays: agregerPar(evaluations, 'pays'),
      parFace: agregerPar(evaluations, 'face'),
      calibration: { ...calibrerSeuils(evaluations), photos: 4, photosTest: 2, test: agreger(evaluations.slice(2, 4)) },
      piresErreurs: piresErreurs(evaluations),
      ecartees: [{ photo_id: 'p7', raison: 'image absente' }],
      comparaison: { reference: 'scan-avant.json', lignes: comparer(avant, apres) },
    };
    const markdown = rendreMarkdown(rapport);
    assert.equal(markdown, rendreMarkdown(structuredClone(rapport)));
    assert.match(markdown, /\| Identification vin \+ millésime \| 50\.0 % \(3\/6 ; IC95/);
    assert.match(markdown, /Exactitude format \| n\/a \(champ non extrait/);
    assert.match(markdown, /\| p2 \| faible_lumiere \| vega-sicilia-unico 2012 \| vega-sicilia-unico 2002 \| 85 \| confirmer \(grave\) \|/);
    assert.match(markdown, /p7 : image absente/);
    assert.match(markdown, /\| Abstention \| 16\.7 % \| 33\.3 % \| \+16\.7 pts \|/);
    assert.match(markdown, /Décision mesurée : repli par seuils de confiance \(confirmer ≥ 80, corriger ≥ 50/);
    assert.match(markdown, /## Calibration des seuils de confiance \(repli\)/);
  });

  it('rapport de la décision de l\'application : méthode, seuils, règles, avant / après', () => {
    const evaluations = [
      evaluerPhoto(verite('p1'), predictionApplication()),
      evaluerPhoto(verite('p2', { bouteille_id: 'b02' }), predictionApplication({ vin_id: 'pingus', millesime: null })),
    ];
    const global = agreger(evaluations);
    const rapport = {
      nom: 'apres',
      moteur: 'tesseract',
      backend: 'backend/dist',
      veriteSaisieLe: '2026-11-22',
      methode: methodeDuPassage(evaluations),
      seuils: { confirmer: 80, corriger: 50 },
      seuilsApplication: { version: 'synthetique-2026-11-12', strongTermMinWords: 2, strongTermMinLetters: 8, maxCandidates: 8 },
      global,
      parCondition: agregerPar(evaluations, 'condition'),
      parPays: agregerPar(evaluations, 'pays'),
      parFace: agregerPar(evaluations, 'face'),
      calibration: calibrer(evaluations, METHODES.application),
      piresErreurs: piresErreurs(evaluations),
      comparaison: { reference: 'scan-avant.json', methodes: { avant: METHODES.seuils, apres: METHODES.application }, lignes: comparer(agreger(jeuSynthetique()), global) },
    };
    const markdown = rendreMarkdown(rapport);
    assert.match(markdown, /Décision mesurée : décision de l'application \(`scanData\.decision`\), seuils `DECISION_THRESHOLDS` version `synthetique-2026-11-12` \(strongTermMinWords 2, strongTermMinLetters 8, maxCandidates 8\)\./);
    assert.match(markdown, /Vin : identifiant renvoyé par l'application/);
    assert.match(markdown, /Backend mesuré : backend\/dist\./);
    assert.match(markdown, /## Seuils de décision de l'application/);
    assert.match(markdown, /\| cuvee-exacte \| confirmer \| 1 \| 0\.0 % \(0\/1/);
    assert.match(markdown, /objectif ≤ 2\.0 % : \*\*dépassé\*\*/);
    assert.match(markdown, /\| p2 \| nette \| vega-sicilia-unico 2012 \| pingus — \| 90 \| confirmer · cuvee-exacte \(grave\) \|/);
    assert.match(markdown, /\| Exactitude format \| 100\.0 % \(2\/2/);
    assert.match(markdown, /Décisions mesurées différemment/);
    assert.match(markdown, /\| Bon vin proposé \(corriger\) \| 50\.0 % \| n\/a \| n\/a \|/);
    // Rapport de référence antérieur aux nouveaux indicateurs : « n/a », pas d'exception.
    const ancien = structuredClone(global);
    delete ancien.mauvaisConfirmes;
    delete ancien.propositionsUtiles;
    assert.equal(comparer(ancien, global).find((row) => row.indicateur === 'Mauvais vin confirmé (parmi les confirmés)').avant, null);
  });

  it('avant / après : chaque côté est libellé avec ses propres seuils de repli', () => {
    const evaluations = jeuSynthetique({ confirmer: 85, corriger: 60 });
    const avant = { methode: METHODES.seuils, seuils: { confirmer: 85, corriger: 60 }, global: agreger(evaluations) };
    const rapport = {
      nom: 'apres',
      moteur: 'tesseract',
      veriteSaisieLe: '2026-11-22',
      methode: METHODES.seuils,
      seuils: { confirmer: 90, corriger: 40 },
      global: agreger(jeuSynthetique({ confirmer: 90, corriger: 40 })),
      parCondition: {},
      parPays: {},
      parFace: {},
      calibration: calibrer(evaluations, METHODES.seuils),
      piresErreurs: [],
    };
    rapport.comparaison = comparaisonAvantApres({ ...avant, langues: 'eng+fra' }, 'scan-avant.json', { ...rapport, langues: 'spa+fra+eng' });
    assert.deepEqual(rapport.comparaison.methodes, { avant: METHODES.seuils, apres: METHODES.seuils, seuilsAvant: { confirmer: 85, corriger: 60 } });
    assert.deepEqual(rapport.comparaison.langues, { avant: 'eng+fra', apres: 'spa+fra+eng' });
    const markdown = rendreMarkdown({ ...rapport, langues: 'spa+fra+eng' });
    assert.match(markdown, /Langues OCR : spa\+fra\+eng\./);
    assert.match(markdown, /Langues OCR — avant : eng\+fra ; après : spa\+fra\+eng\./);
    assert.match(markdown, /> Langues OCR différentes/);
    assert.match(markdown, /avant : repli par seuils de confiance \(confirmer ≥ 85, corriger ≥ 60 /);
    assert.match(markdown, /après : repli par seuils de confiance \(confirmer ≥ 90, corriger ≥ 40 /);
    // Rapport « avant » antérieur aux champs `methode` et `seuils` : repli par défaut (80 / 50).
    const ancien = comparaisonAvantApres({ global: avant.global }, 'scan-ancien.json', { ...rapport, methode: METHODES.application });
    assert.deepEqual(ancien.methodes, { avant: METHODES.seuils, apres: METHODES.application, seuilsAvant: { confirmer: 80, corriger: 50 } });
    assert.deepEqual(ancien.langues, { avant: null, apres: null });
    assert.match(rendreMarkdown({ ...rapport, comparaison: ancien }), /Langues OCR — avant : non consignées ; après : non consignées\./);
  });
});

describe('sortie du pipeline → prédiction', () => {
  const referentiel = indexerReferentiel([
    { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', appellation: 'Ribera del Duero', aliases: ['Vega Sicilia Unico', 'Unico'] },
    { producer: 'Vega Sicilia', name: 'Vega Sicilia Valbuena 5º', appellation: 'Ribera del Duero', aliases: [] },
    { producer: 'Dominio de Pingus', name: 'Pingus', appellation: 'Ribera del Duero', aliases: ['Dominio de Pingus'] },
    { producer: 'La Rioja Alta', name: 'La Rioja Alta Gran Reserva 904', appellation: 'Rioja', aliases: [] },
  ]);

  it('rapproche le nom affiché d\'un nom ou alias exact du référentiel', () => {
    assert.equal(resoudreVin({ detectedDomain: 'VEGA SICILIA UNICO' }, referentiel).vin.id, 'vega-sicilia-unico');
    assert.equal(resoudreVin({ detectedDomain: 'La Rioja Alta' }, referentiel).vin.id, 'la-rioja-alta-gran-reserva-904', 'producteur à un seul vin');
    const ambigu = resoudreVin({ detectedDomain: 'Vega Sicilia' }, referentiel);
    assert.equal(ambigu.vin, null, 'producteur à plusieurs vins : pas de vin désigné');
    assert.equal(ambigu.producteur, 'Vega Sicilia');
    assert.equal(resoudreVin({ detectedDomain: 'Domaine Inconnu', productName: 'Pingus 2015' }, referentiel).vin, null, 'jamais de rapprochement approché');
  });

  it('repli : ScanData antérieur à #225 (sans décision ni identifiant) projeté par le nom affiché', () => {
    const resultat = {
      scanData: { detectedDomain: 'Pingus', detectedVintage: 2015, detectedAppellation: 'Inconnu', barcode: null, confidence: 75, productName: null },
      valuation: { estimatedMid: null },
    };
    assert.deepEqual(versPrediction(resultat, referentiel), {
      methode: METHODES.seuils,
      decision: null,
      regle: null,
      versionSeuils: null,
      vin_id: 'pingus',
      candidats: ['pingus'],
      producteur: 'Dominio de Pingus',
      cuvee: 'Pingus',
      millesime: 2015,
      appellation: null,
      format_cl: undefined,
      code_barres: null,
      confiance: 75,
      prix_eur: null,
    });
  });

  it('lit la décision, le wineId et le format renvoyés par l\'application', () => {
    const resultat = scanApplication({
      decision: { outcome: 'confirmer', code: 'cuvee-exacte', reason: '…', thresholdsVersion: 'synthetique-2026-11-12' },
      wineId: 'pingus',
      producer: 'Dominio de Pingus',
      candidates: [candidat('pingus', 'Pingus', 'Dominio de Pingus')],
      // Nom affiché sans rapprochement possible : le vin vient de wineId ou de la cuvée unique proposée.
      detectedDomain: 'PINGVS',
      detectedVintage: 2015,
      format: { format: 'magnum', volumeMl: 1500, source: 'etiquette' },
      confidence: 98,
    });
    assert.deepEqual(versPrediction(resultat, referentiel), {
      methode: METHODES.application,
      decision: 'confirmer',
      regle: 'cuvee-exacte',
      versionSeuils: 'synthetique-2026-11-12',
      vin_id: 'pingus',
      candidats: ['pingus'],
      producteur: 'Dominio de Pingus',
      cuvee: 'Pingus',
      millesime: 2015,
      appellation: 'Ribera del Duero',
      format_cl: 150,
      code_barres: null,
      confiance: 98,
      prix_eur: null,
    });
  });

  it('wineId désigne le vin, même sans cuvée proposée ou parmi plusieurs', () => {
    const confirme = (wineId, candidates) =>
      versPrediction(scanApplication({ decision: { outcome: 'confirmer', code: 'code-barres-local', thresholdsVersion: 'v' }, wineId, producer: null, candidates, detectedDomain: 'PINGVS' }), referentiel);
    const sansCandidat = confirme('pingus', []);
    assert.deepEqual([sansCandidat.vin_id, sansCandidat.cuvee, sansCandidat.producteur, sansCandidat.candidats], ['pingus', 'Pingus', 'Dominio de Pingus', ['pingus']]);
    const parmiPlusieurs = confirme('vega-sicilia-valbuena-5', [candidat('vega-sicilia-unico', 'Vega Sicilia Único', 'Vega Sicilia'), candidat('vega-sicilia-valbuena-5', 'Vega Sicilia Valbuena 5º', 'Vega Sicilia')]);
    assert.equal(parmiPlusieurs.vin_id, 'vega-sicilia-valbuena-5');
    assert.deepEqual(parmiPlusieurs.candidats, ['vega-sicilia-valbuena-5', 'vega-sicilia-unico']);
    // Vin désigné par wineId confirmé à tort : mauvais vin confirmé.
    const evaluation = evaluerPhoto(verite('w1'), parmiPlusieurs);
    assert.deepEqual([evaluation.champs.vin, evaluation.decision, evaluation.erreurGrave, evaluation.bonVinPropose], [false, 'confirmer', true, true]);
  });

  it('corriger : la cuvée unique proposée est désignée, plusieurs cuvées restent à choisir', () => {
    const unique = versPrediction(
      scanApplication({
        decision: { outcome: 'corriger', code: 'nom-court', thresholdsVersion: 'v' },
        wineId: null,
        producer: 'La Rioja Alta',
        candidates: [candidat('la-rioja-alta-gran-reserva-904', 'La Rioja Alta Gran Reserva 904', 'La Rioja Alta')],
      }),
      referentiel,
    );
    assert.deepEqual([unique.decision, unique.vin_id, unique.cuvee], ['corriger', 'la-rioja-alta-gran-reserva-904', 'La Rioja Alta Gran Reserva 904']);
    const plusieurs = versPrediction(
      scanApplication({
        decision: { outcome: 'corriger', code: 'producteur-multi-cuvees', thresholdsVersion: 'v' },
        wineId: null,
        producer: 'Vega Sicilia',
        candidates: [candidat('vega-sicilia-unico', 'Vega Sicilia Único', 'Vega Sicilia'), candidat('vega-sicilia-valbuena-5', 'Vega Sicilia Valbuena 5º', 'Vega Sicilia')],
        // « Vega Sicilia » affiché : le repli par le nom n'est pas utilisé.
        detectedDomain: 'Vega Sicilia Unico',
      }),
      referentiel,
    );
    assert.equal(plusieurs.vin_id, null);
    assert.deepEqual(plusieurs.candidats, ['vega-sicilia-unico', 'vega-sicilia-valbuena-5']);
    assert.equal(plusieurs.producteur, 'Vega Sicilia');
    const abstention = versPrediction(scanApplication({ decision: { outcome: "s'abstenir", code: 'rien-de-fiable', thresholdsVersion: 'v' }, wineId: null, candidates: [], format: null }), referentiel);
    assert.deepEqual([abstention.decision, abstention.vin_id, abstention.format_cl], ['abstention', null, null]);
  });

  it('échec du pipeline : abstention, jamais réussite', () => {
    assert.deepEqual(versPrediction(null, referentiel), predictionEchec());
    const echec = evaluerPhoto(verite('e1'), predictionEchec());
    assert.deepEqual([echec.decision, echec.methode, echec.vinEtMillesime, echec.erreurGrave], ['abstention', 'echec', false, false]);
  });
});

function candidat(wineId, name, producer) {
  return { wineId, name, producer, appellation: 'Ribera del Duero', region: 'RiberaDelDuero', country: 'Espagne', match: 'exacte' };
}

/** Sortie `scanLabel` après #225 (décision, identifiant, candidats, format). */
function scanApplication(scanData) {
  return {
    scanData: {
      rawText: 'texte',
      engine: 'tesseract',
      detectedDomain: 'Domaine Inconnu',
      detectedVintage: null,
      detectedAppellation: 'Ribera del Duero',
      barcode: null,
      productName: null,
      confidence: 30,
      ...scanData,
    },
    valuation: { estimatedMid: null },
  };
}

/** Prédiction issue de la décision de l'application (#209). */
function predictionApplication(attendu = {}) {
  return prediction({ methode: METHODES.application, decision: 'confirmer', regle: 'cuvee-exacte', versionSeuils: 'v', candidats: undefined, format_cl: 75, ...attendu });
}

describe('décision de l\'application (#209)', () => {
  it('évalue la décision rendue, pas des seuils sur la confiance', () => {
    // Cas du constat : Valbuena 5° confirmé à tort (Ribera del Duero lue, millésime non lu), confiance 70.
    const valbuena = evaluerPhoto(
      verite('a1'),
      predictionApplication({ vin_id: 'vega-sicilia-valbuena-5', cuvee: 'Vega Sicilia Valbuena 5º', millesime: null, confiance: 70 }),
    );
    assert.equal(valbuena.decision, 'confirmer', 'les seuils 80/50 auraient dit « corriger »');
    assert.equal(valbuena.erreurGrave, true);
    assert.equal(valbuena.methode, METHODES.application);
    assert.equal(valbuena.regle, 'cuvee-exacte');

    // Proposition de l'application à confiance 30 : « corriger », pas une abstention.
    const proposition = evaluerPhoto(verite('a2'), predictionApplication({ decision: 'corriger', regle: 'producteur-multi-cuvees', vin_id: null, candidats: ['vega-sicilia-valbuena-5', 'vega-sicilia-unico'], confiance: 30 }));
    assert.deepEqual([proposition.decision, proposition.bonVinPropose, proposition.erreurGrave], ['corriger', true, false]);

    // Confiance 90 mais l'application s'abstient : abstention.
    const abstention = evaluerPhoto(verite('a3'), predictionApplication({ decision: 'abstention', vin_id: null, confiance: 90 }));
    assert.deepEqual([abstention.decision, abstention.erreurGrave], ['abstention', false]);
  });

  it('erreur grave : mauvais vin ou millésime lu faux confirmé ; millésime non lu = à saisir, pas grave', () => {
    const millesimeFaux = evaluerPhoto(verite('g1'), predictionApplication({ millesime: 2002 }));
    const millesimeNonLu = evaluerPhoto(verite('g2'), predictionApplication({ millesime: null }));
    const juste = evaluerPhoto(verite('g3'), predictionApplication());
    const mauvaisVin = evaluerPhoto(verite('g4'), predictionApplication({ vin_id: 'pingus' }));
    // NV : un millésime lu et confirmé est faux, donc grave.
    const nvLu = evaluerPhoto(verite('g5', { millesime: 'NV' }), predictionApplication({ millesime: 2015 }));
    const nvNonLu = evaluerPhoto(verite('g6', { millesime: 'NV' }), predictionApplication({ millesime: null }));
    assert.deepEqual(
      [millesimeFaux, millesimeNonLu, juste, mauvaisVin, nvLu, nvNonLu].map((item) => item.erreurGrave),
      [true, false, false, true, true, false],
    );
    assert.deepEqual([millesimeNonLu.vinEtMillesime, juste.vinEtMillesime, nvLu.vinEtMillesime, nvNonLu.vinEtMillesime], [false, true, false, true]);
    const g = agreger([millesimeFaux, millesimeNonLu, juste, mauvaisVin, nvLu, nvNonLu]);
    assert.deepEqual([g.erreursGraves.k, g.erreursGraves.n], [3, 6]);
    // Objectif des seuils de décision : le seul mauvais vin, pas les millésimes lus faux.
    assert.deepEqual([g.mauvaisConfirmes.k, g.mauvaisConfirmes.n], [1, 6]);
    assert.deepEqual([g.justesseConfirmes.k, g.justesseConfirmes.n], [2, 6]);
  });

  it('compare le format lu (volumeMl / 10) à format_cl', () => {
    const format = (format_cl, attendu = '75') => evaluerPhoto(verite('f', { format_cl: attendu }), predictionApplication({ format_cl })).champs.format;
    assert.equal(format(75), true);
    assert.equal(format(150), false);
    assert.equal(format(null), false, 'format non lu : faux');
    assert.equal(format(37.5, '37,5'), true);
    assert.equal(format(75, ''), null, 'contenance absente de la vérité : non mesuré');
    assert.equal(format(undefined), null, 'version sans format : non mesuré');
    const g = agreger([evaluerPhoto(verite('f1'), predictionApplication()), evaluerPhoto(verite('f2'), predictionApplication({ format_cl: null }))]);
    assert.deepEqual([g.champs.format.k, g.champs.format.n], [1, 2]);
  });

  it('bon vin proposé parmi les « corriger », par règle', () => {
    const hors = verite('r5', { vin_id: 'bodega-inconnue-crianza', producteur: 'Bodega Inconnue', cuvee: 'Crianza', millesime: '2019' });
    const evaluations = [
      evaluerPhoto(verite('r1'), predictionApplication()),
      evaluerPhoto(verite('r2'), predictionApplication({ vin_id: 'pingus', regle: 'cuvee-exacte' })),
      evaluerPhoto(verite('r3'), predictionApplication({ decision: 'corriger', regle: 'lecture-approchee', vin_id: null, candidats: ['pingus'] })),
      evaluerPhoto(verite('r4'), predictionApplication({ decision: 'corriger', regle: 'producteur-multi-cuvees', vin_id: null, candidats: ['vega-sicilia-unico', 'pingus'] })),
      // Hors référentiel : aucun bon vin à proposer, la photo n'entre pas dans « bon vin proposé ».
      evaluerPhoto(hors, predictionApplication({ decision: 'corriger', regle: 'producteur-multi-cuvees', vin_id: null, candidats: ['pingus'] }), undefined, { auReferentiel: false }),
    ];
    const g = agreger(evaluations);
    assert.deepEqual([g.propositionsUtiles.k, g.propositionsUtiles.n], [1, 2]);
    // Mauvais vins parmi les seules photos confirmées (r1, r2).
    assert.deepEqual([g.mauvaisConfirmes.k, g.mauvaisConfirmes.n], [1, 2]);
    const regles = parRegle(evaluations);
    assert.deepEqual(regles.map((r) => r.regle), ['cuvee-exacte', 'lecture-approchee', 'producteur-multi-cuvees']);
    assert.deepEqual([regles[0].mauvaisConfirmes.k, regles[0].mauvaisConfirmes.n], [1, 2]);
    assert.deepEqual([regles[2].photos, regles[2].bonVinPropose.k, regles[2].bonVinPropose.n], [2, 1, 1]);
  });

  it('hors référentiel : « corriger » sans vin du référentiel n\'est pas une erreur, une cuvée proposée l\'est', () => {
    const hors = verite('h', { vin_id: 'bodega-inconnue-crianza', producteur: 'Bodega Inconnue', cuvee: 'Crianza', millesime: '2019' });
    const sansVin = evaluerPhoto(hors, predictionApplication({ decision: 'corriger', regle: 'hors-referentiel', vin_id: null, candidats: [], producteur: 'Bodega Inconnue' }), undefined, { auReferentiel: false });
    const avecVin = evaluerPhoto(hors, predictionApplication({ decision: 'corriger', regle: 'lecture-approchee', vin_id: 'pingus', candidats: ['pingus'] }), undefined, { auReferentiel: false });
    assert.deepEqual(piresErreurs([sansVin, avecVin]).map((item) => item.regle), ['lecture-approchee']);
  });

  it('dit quelle décision a été mesurée', () => {
    const application = evaluerPhoto(verite('m1'), predictionApplication());
    const repli = evaluerPhoto(verite('m2'), prediction());
    const echec = evaluerPhoto(verite('m3'), predictionEchec());
    assert.equal(methodeDuPassage([application, echec]), METHODES.application);
    assert.equal(methodeDuPassage([repli, echec]), METHODES.seuils);
    assert.equal(methodeDuPassage([application, repli]), 'mixte');
    assert.equal(methodeDuPassage([echec]), 'aucune');
  });
});

describe('modèles Tesseract', () => {
  it('exige chaque langue, en .traineddata ou .traineddata.gz', () => {
    const presents = new Set(['/m/spa.traineddata.gz', '/m/fra.traineddata']);
    const existe = (chemin) => presents.has(chemin);
    assert.deepEqual(modelesTesseractManquants('/m', ['spa', 'fra', 'eng'], existe), ['eng']);
    assert.deepEqual(modelesTesseractManquants('/m', ['spa', 'fra'], existe), []);
  });

  it('sur le disque : un fichier vide (téléchargement interrompu) ne compte pas', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'mesure-scan-modeles-'));
    try {
      writeFileSync(join(dossier, 'spa.traineddata'), 'modele');
      writeFileSync(join(dossier, 'fra.traineddata.gz'), 'modele');
      writeFileSync(join(dossier, 'eng.traineddata'), '');
      writeFileSync(join(dossier, 'cat.traineddata.gz'), '');
      assert.deepEqual(modelesTesseractManquants(dossier, ['spa', 'fra', 'eng', 'cat', 'por']), ['eng', 'cat', 'por']);
      assert.deepEqual(modelesTesseractManquants(join(dossier, 'absent'), ['spa']), ['spa']);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('contrôle EXIF', () => {
  it('détecte le segment Exif d\'un JPEG et le bloc eXIf d\'un PNG', () => {
    const app1 = Buffer.from([0xff, 0xe1, 0x00, 0x08, ...Buffer.from('Exif\0\0', 'latin1')]);
    const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
    const sos = Buffer.from([0xff, 0xda, 0x00, 0x02]);
    const soi = Buffer.from([0xff, 0xd8]);
    assert.equal(contientExif(Buffer.concat([soi, app0, app1, sos])), true);
    assert.equal(contientExif(Buffer.concat([soi, app0, sos])), false);

    const chunk = (type, data = Buffer.alloc(0)) => {
      const taille = Buffer.alloc(4);
      taille.writeUInt32BE(data.length);
      return Buffer.concat([taille, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
    };
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(contientExif(Buffer.concat([signature, chunk('IHDR', Buffer.alloc(13)), chunk('eXIf', Buffer.alloc(6)), chunk('IEND')])), true);
    assert.equal(contientExif(Buffer.concat([signature, chunk('IHDR', Buffer.alloc(13)), chunk('IEND')])), false);
  });
});
