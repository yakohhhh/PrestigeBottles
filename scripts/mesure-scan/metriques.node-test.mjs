import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  agreger,
  agregerPar,
  calibrerSeuils,
  comparer,
  contientExif,
  decision,
  evaluerPhoto,
  indexerReferentiel,
  lireVerite,
  parseCsv,
  partitionParBouteille,
  piresErreurs,
  quantile,
  rendreMarkdown,
  resoudreVin,
  slugify,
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

  it('projette ScanData sur les champs de la vérité', () => {
    const resultat = {
      scanData: { detectedDomain: 'Pingus', detectedVintage: 2015, detectedAppellation: 'Inconnu', barcode: null, confidence: 75, productName: null },
      valuation: { estimatedMid: null },
    };
    assert.deepEqual(versPrediction(resultat, referentiel), {
      vin_id: 'pingus',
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
