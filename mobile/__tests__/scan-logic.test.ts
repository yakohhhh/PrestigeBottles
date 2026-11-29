import {
  DECISION_DISPLAY,
  buildBottleInput,
  displayedValuation,
  draftComplete,
  draftCorrected,
  formatLabel,
  identificationLabel,
  initialDraftFrom,
  insufficientExplanation,
  millesimeValid,
  parseDeclaredValue,
  parseQuantity,
  quoteKey,
  quotedRange,
  scanQuoteKey,
  valuationExplanation,
  vintageHint,
  vintageMandatory,
} from '../src/features/scan/logic';
import { abstainScan, ambiguousScan, confirmedScan, insufficientValuation, quotedValuation } from './fixtures/scan';

const nbsp = (s: string) => s.replace(/[  ]/g, ' ');

describe('valeur déclarée et quantité', () => {
  it.each([
    ['', 0],
    ['  ', 0],
    ['25', 25],
    ['25,50', 25.5],
    ['1 250', 1250],
    ['12.345', 12.35],
  ])('« %s » → %s', (raw, expected) => {
    expect(parseDeclaredValue(raw)).toBe(expected);
  });

  it.each(['-3', 'abc', '20000000', '1,2,3'])('refuse « %s »', (raw) => {
    expect(parseDeclaredValue(raw)).toBeNull();
  });

  it('borne la quantité entre 1 et 999', () => {
    expect(parseQuantity('6')).toBe(6);
    expect(parseQuantity('0')).toBe(1);
    expect(parseQuantity('')).toBe(1);
    expect(parseQuantity('5000')).toBe(999);
  });
});

describe('proposition initiale', () => {
  it('pré-remplit nom, appellation et millésime lus', () => {
    expect(initialDraftFrom(confirmedScan())).toEqual({ nom: 'Château Margaux', appellation: 'Margaux', millesime: '2015' });
  });

  it("ne pré-remplit rien quand le scan s'abstient", () => {
    expect(initialDraftFrom(abstainScan())).toEqual({ nom: '', appellation: '', millesime: '' });
  });

  it('ignore « Domaine Inconnu » et « Inconnu »', () => {
    const scan = confirmedScan({ decision: undefined, detectedDomain: 'Domaine Inconnu', detectedAppellation: 'Inconnu', detectedVintage: null });
    expect(initialDraftFrom(scan)).toEqual({ nom: '', appellation: '', millesime: '' });
  });

  it('détecte une correction (casse et espaces ignorés)', () => {
    const initial = { nom: 'Château Margaux', appellation: 'Margaux', millesime: '2015' };
    expect(draftCorrected(initial, { nom: ' château margaux ', appellation: 'MARGAUX', millesime: '2015' })).toBe(false);
    expect(draftCorrected(initial, { ...initial, millesime: '2016' })).toBe(true);
  });
});

describe('millésime', () => {
  it('accepte une année ou NV pour un vin ordinaire', () => {
    expect(millesimeValid('2015', false)).toBe(true);
    expect(millesimeValid('nv', false)).toBe(true);
    expect(millesimeValid('15', false)).toBe(false);
  });

  it('exige une année pour Crianza, Reserva, Gran Reserva (« NV » refusé)', () => {
    const scan = ambiguousScan();
    expect(vintageMandatory(scan)).toBe(true);
    expect(millesimeValid('NV', true)).toBe(false);
    expect(millesimeValid('2016', true)).toBe(true);
    expect(vintageHint(scan)).toContain('« Reserva »');
    expect(vintageHint(scan)).toContain('« NV » impossible');
  });

  it("n'affiche aucune consigne quand le millésime a été lu", () => {
    expect(vintageHint(confirmedScan())).toBeNull();
    expect(vintageHint(abstainScan())).toContain('ou « NV »');
  });
});

describe('fiche complète', () => {
  it('exige un nom, un millésime valide et une valeur déclarée valide', () => {
    const scan = confirmedScan();
    const draft = initialDraftFrom(scan);
    expect(draftComplete(scan, draft, '')).toBe(true);
    expect(draftComplete(scan, { ...draft, nom: ' ' }, '')).toBe(false);
    expect(draftComplete(scan, { ...draft, millesime: '20' }, '')).toBe(false);
    expect(draftComplete(scan, draft, '-5')).toBe(false);
  });

  it('refuse un spiritueux', () => {
    const scan = confirmedScan({ outOfScope: true });
    expect(draftComplete(scan, initialDraftFrom(scan), '')).toBe(false);
  });
});

describe('cote affichée (#209)', () => {
  it('reprend la cote du scan quand la cuvée est confirmée et le millésime lu', () => {
    const scan = confirmedScan();
    expect(scanQuoteKey(scan)).toBe('chateau-margaux|2015');
    const { valuation, pendingReason } = displayedValuation(scan, 'chateau-margaux', '2015', null);
    expect(valuation).toBe(quotedValuation);
    expect(pendingReason).toBeNull();
  });

  it('écarte la cote du scan si le millésime est modifié, en attendant la nouvelle', () => {
    const scan = confirmedScan();
    const loading = { key: 'chateau-margaux|2016', valuation: null, loading: true };
    expect(displayedValuation(scan, 'chateau-margaux', '2016', loading)).toEqual({ valuation: null, pendingReason: 'Calcul de la cote…' });
    const done = { key: 'chateau-margaux|2016', valuation: insufficientValuation, loading: false };
    expect(displayedValuation(scan, 'chateau-margaux', '2016', done).valuation).toBe(insufficientValuation);
    const failed = { key: 'chateau-margaux|2016', valuation: null, loading: false, error: 'Cote indisponible' };
    expect(displayedValuation(scan, 'chateau-margaux', '2016', failed).pendingReason).toBe('Cote indisponible');
  });

  it("ne donne aucune cote avant le choix de la cuvée, puis avant le millésime", () => {
    const scan = ambiguousScan();
    expect(displayedValuation(scan, null, '', null).pendingReason).toBe('Choisissez la cuvée pour obtenir la cote.');
    expect(displayedValuation(scan, 'vega-sicilia-unico', '', null).pendingReason).toBe('Saisissez le millésime pour obtenir la cote.');
    // Reserva : « NV » n'est pas un millésime valide, aucune cote n'est demandée.
    expect(quoteKey('vega-sicilia-unico', 'NV', true)).toBeNull();
    expect(quoteKey('vega-sicilia-unico', '2012', true)).toBe('vega-sicilia-unico|2012');
  });

  it("n'affiche un montant qu'avec des ventes comparables", () => {
    expect(quotedRange(quotedValuation)).toEqual({ low: 420, mid: 485, high: 540 });
    expect(quotedRange(insufficientValuation)).toBeNull();
    expect(quotedRange(null)).toBeNull();
  });

  it('explique la cote et son absence', () => {
    expect(valuationExplanation(quotedValuation)).toBe('Médiane de 7 ventes comparables conclues (Christie’s, iDealwine).');
    expect(nbsp(valuationExplanation({ ...quotedValuation, format: 'magnum', formatFactor: 2 }))).toContain('Cote du format magnum (2 × l');
    expect(valuationExplanation({ ...quotedValuation, formatAssumed: true })).toContain('75 cl');
    expect(insufficientExplanation(insufficientValuation)).toEqual({
      title: 'Cote de marché : données insuffisantes (1 vente comparable, 3 minimum)',
      detail: 'Une seule vente conclue connue pour ce millésime.',
    });
    expect(insufficientExplanation({ ...insufficientValuation, comparablesCount: 0 }).title).toContain('aucune vente comparable');
  });
});

describe('affichage', () => {
  it('libelle les décisions', () => {
    expect(DECISION_DISPLAY.confirmer.label).toBe('Vin identifié');
    expect(DECISION_DISPLAY.corriger.label).toBe('À vérifier');
    expect(DECISION_DISPLAY["s'abstenir"].label).toBe('Non identifié');
  });

  it('dit comment la bouteille a été identifiée', () => {
    expect(identificationLabel(confirmedScan())).toBe("Code-barres 3500610033407 inconnu : identification par lecture de l'étiquette");
    expect(identificationLabel(confirmedScan({ identifiedBy: 'code-barres', productName: 'Margaux 2015' }))).toBe(
      'Identifiée par code-barres 3500610033407 (Open Food Facts : Margaux 2015)',
    );
    expect(identificationLabel(abstainScan())).toBe("Identification par lecture de l'étiquette");
  });

  it('formate les contenances', () => {
    expect(nbsp(formatLabel(750))).toBe('75 cl');
    expect(nbsp(formatLabel(375))).toBe('37,5 cl');
    expect(formatLabel(1500)).toBe('Magnum 1,5 L');
    expect(nbsp(formatLabel(3000))).toBe('3 L');
  });
});

describe('fiche envoyée au serveur', () => {
  it('reprend exactement les champs du site, valeur déclarée et trace du scan', () => {
    const scan = confirmedScan();
    const draft = initialDraftFrom(scan);
    const input = buildBottleInput({ result: scan, draft, initialDraft: draft, quantite: 6, declaredValue: 380, selectedWineId: 'chateau-margaux', selectedCandidate: null });
    expect(input).toEqual({
      nom: 'Château Margaux',
      appellation: 'Margaux',
      region: 'Bordeaux',
      millesime: '2015',
      barcode: '3500610033407',
      quantite: 6,
      valeurUnitaire: 380,
      confiance: 0,
      liquidite: 0,
      tendance12m: 0,
      scanDecision: 'confirmer',
      scanDecisionReason: 'Nom et millésime lus, cuvée unique du référentiel.',
      scanWineId: 'chateau-margaux',
      scanEngine: 'tesseract',
      scanCorrected: false,
    });
  });

  it("n'utilise jamais la cote comme valeur en cave, prend la région de la cuvée choisie et note la correction", () => {
    const scan = ambiguousScan();
    const initial = initialDraftFrom(scan);
    const candidate = scan.scanData.candidates![0];
    const draft = { nom: candidate.name, appellation: candidate.appellation!, millesime: 'nv' };
    const input = buildBottleInput({ result: scan, draft, initialDraft: initial, quantite: 1, declaredValue: 0, selectedWineId: candidate.wineId, selectedCandidate: candidate });
    expect(input.valeurUnitaire).toBe(0);
    expect(input.region).toBe('RiberaDelDuero');
    expect(input.millesime).toBe('NV');
    expect(input.scanCorrected).toBe(true);
    expect(input).not.toHaveProperty('barcode');
  });

  it("reprend le nom quand l'appellation est vide, et tronque la raison à 500 caractères", () => {
    const scan = abstainScan();
    scan.scanData.decision!.reason = 'x'.repeat(800);
    const input = buildBottleInput({
      result: scan,
      draft: { nom: 'Mon vin', appellation: '  ', millesime: '2019' },
      initialDraft: initialDraftFrom(scan),
      quantite: 2,
      declaredValue: 12.5,
      selectedWineId: null,
      selectedCandidate: null,
    });
    expect(input.appellation).toBe('Mon vin');
    expect(input.region).toBe('Autre');
    expect(input.scanDecisionReason).toHaveLength(500);
    expect(input).not.toHaveProperty('scanWineId');
    expect(input).not.toHaveProperty('scanEngine');
  });
});
