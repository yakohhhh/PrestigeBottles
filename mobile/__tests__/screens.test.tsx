import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { mockApi, navigationMock, resetMockApi, sessionStore } from './helpers/mock-services';
import { cellar } from './fixtures/cellar';
import { useAppStore } from '../src/store';
import type { BottleInsight, PortfolioAnalytics } from '../src/api/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock est remonté avant les imports
jest.mock('../src/services', () => require('./helpers/mock-services').servicesModule);

import { CaveScreen } from '../src/screens/bottles/CaveScreen';
import { DashboardScreen } from '../src/screens/dashboard/DashboardScreen';
import { BottleDetailScreen, marketMatchView } from '../src/screens/bottles/BottleDetailScreen';
import { RecommendationsScreen } from '../src/screens/insights/RecommendationsScreen';
import { ReportsScreen } from '../src/screens/reports/ReportsScreen';
import { MarketScreen } from '../src/screens/market/MarketScreen';

const user = { id: 'u1', email: 'membre@exemple.fr', name: 'Marie Curie', role: 'user' as const };

const analytics: PortfolioAnalytics = {
  asOf: '2026-11-29',
  coverage: { bottlesWithMarketValue: 6, bottlesWithoutMarketValue: 6, referencesWithMarketValue: 1, referencesWithoutMarketValue: 3 },
  roi: { caveValueEur: 3200, marketValueEur: 2910, comparedCaveValueEur: 2280, comparedMarketValueEur: 2910, latentGainEur: 630, latentGainPct: 27.6, topGainers: [], topLosers: [] },
  volatility: { weightedStdDevPct: null, level: null, explanation: '' },
  liquidity: { weightedScore: 77, breakdownPct: null, referencesWithoutLiquidity: 2 },
  confidence: { averageScore: 82, level: 'eleve' },
  diversification: { byRegionPct: {}, byColorPct: {}, byDecadePct: {}, score: 50, level: 'moyenne', weighting: 'valeur-declaree' },
};

function insight(overrides: Partial<BottleInsight> = {}): BottleInsight {
  return {
    bottle: cellar[0],
    marketMatch: { wineId: 'chateau-margaux', wineVintageId: 'wv-1', wineName: 'Château Margaux', vintage: '2015', method: 'exact', confidence: 1, status: 'certain' },
    valuation: {
      basis: 'ventes-comparables', status: 'valide', currency: 'EUR', estimatedLow: 420, estimatedMid: 485, estimatedHigh: 540,
      sources: ['iDealwine'], asOf: '2026-11-20', comparablesUsed: [{ source: 'iDealwine', priceEur: 480, normalizedPriceEur: 490, saleDate: '2026-10-01', format: 'bouteille', weight: 1 }],
      stats: { comparablesCount: 7, sourcesCount: 2, dispersionRatio: 0.1, medianAgeDays: 40 },
    },
    confidence: { score: 88, level: 'eleve', reasons: ['7 ventes comparables récentes'] },
    authenticity: { verdict: 'ok', riskScore: 5, flags: [] },
    recommendation: { action: 'garder', horizon: 'long-terme', reasons: ['Avant son apogée'] },
    ...overrides,
  };
}

beforeEach(async () => {
  resetMockApi();
  useAppStore.getState().resetCellarFilter();
  mockApi.marketWine.mockResolvedValue({ wine: { wineName: 'Château Margaux', vintage: '2015', producerName: 'Château Margaux', trend12mPct: 4.2, lastSaleEur: 500, lastSaleAt: '2026-10-01', retailMinEur: 520, retailMaxEur: 690, lwin7: '1012781' }, sales: [], offers: [], listings: [], valuationHistory: [] } as never);
  mockApi.valuationHistory.mockResolvedValue([]);
  await sessionStore.getState().signOut();
});

describe('cave', () => {
  it('liste les bouteilles réelles, recherche et ouvre la fiche', async () => {
    mockApi.listBottles.mockResolvedValue(cellar);
    const navigation = navigationMock();
    render(<CaveScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('bottle-row-b1')).toBeTruthy());
    expect(screen.getByText(/12 bouteilles · 4 références/)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('cave-search'), 'cote rotie');
    expect(screen.queryByTestId('bottle-row-b1')).toBeNull();
    fireEvent.press(screen.getByTestId('bottle-row-b2'));
    expect(navigation.navigate).toHaveBeenCalledWith('BottleDetail', { bottleId: 'b2' });
  });

  it('filtre par pays (#197)', async () => {
    mockApi.listBottles.mockResolvedValue(cellar);
    render(<CaveScreen navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText('Espagne')).toBeTruthy());
    fireEvent.press(screen.getByText('Espagne'));
    expect(screen.getByTestId('bottle-row-b4')).toBeTruthy();
    expect(screen.queryByTestId('bottle-row-b1')).toBeNull();
  });

  it('cave vide : invite à scanner', async () => {
    mockApi.listBottles.mockResolvedValue([]);
    const navigation = navigationMock();
    render(<CaveScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByText('Votre cave est vide')).toBeTruthy());
    fireEvent.press(screen.getAllByText('Scanner une étiquette').slice(-1)[0]);
    expect(navigation.navigate).toHaveBeenCalledWith('ScanTab');
  });

  it('erreur de chargement : message et nouvel essai', async () => {
    mockApi.listBottles.mockRejectedValueOnce(new Error('Impossible de contacter le serveur')).mockResolvedValueOnce(cellar);
    render(<CaveScreen navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText('Impossible de contacter le serveur')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByText('Réessayer'));
    });
    await waitFor(() => expect(screen.getByTestId('bottle-row-b1')).toBeTruthy());
  });
});

describe('tableau de bord', () => {
  it('affiche la valeur de marché, la plus-value latente, les alertes et la répartition', async () => {
    await sessionStore.getState().setUser(user, 'jwt');
    mockApi.listBottles.mockResolvedValue(cellar);
    mockApi.portfolioAnalytics.mockResolvedValue(analytics);
    mockApi.alerts.mockResolvedValue({
      asOf: 'x', summary: { critique: 0, attention: 1, opportunite: 0, info: 0 },
      items: [{ id: 'a1', type: 'apogee-atteinte', severity: 'attention', bottleId: 'b3', nom: 'Dom Pérignon', millesime: 'NV', message: 'À son apogée', suggestedAction: 'À boire cette année' }],
    });
    const navigation = navigationMock();
    render(<DashboardScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByText(/^2\s910\s€$/)).toBeTruthy());
    expect(screen.getByText('Bonjour Marie')).toBeTruthy();
    expect(screen.getByText('+27,6 %')).toBeTruthy();
    expect(screen.getByText('82/100')).toBeTruthy();
    expect(screen.getByText('77/100')).toBeTruthy();
    expect(screen.getByText(/6 bouteilles sans cote/)).toBeTruthy();
    expect(screen.getByText('Bordeaux')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('À son apogée')).toBeTruthy());
    fireEvent.press(screen.getByText('À son apogée'));
    expect(navigation.navigate).toHaveBeenCalledWith('BottleDetail', { bottleId: 'b3' });
  });

  it('cave vide', async () => {
    mockApi.listBottles.mockResolvedValue([]);
    mockApi.portfolioAnalytics.mockResolvedValue(analytics);
    mockApi.alerts.mockResolvedValue({ asOf: 'x', summary: { critique: 0, attention: 0, opportunite: 0, info: 0 }, items: [] });
    render(<DashboardScreen navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText('Votre cave est vide')).toBeTruthy());
  });
});

describe('fiche bouteille', () => {
  it('affiche la cote issue des ventes comparables, la confiance et la recommandation', async () => {
    mockApi.bottleInsight.mockResolvedValue(insight());
    render(<BottleDetailScreen route={{ params: { bottleId: 'b1' } }} navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByTestId('bottle-quote')).toBeTruthy());
    expect(screen.getByText(/^485\s€$/)).toBeTruthy();
    expect(screen.getByText(/Basé sur 7 ventes comparables conclues/)).toBeTruthy();
    expect(screen.getByText('• 7 ventes comparables récentes')).toBeTruthy();
    expect(screen.getByText('À garder')).toBeTruthy();
    expect(mockApi.marketWine).toHaveBeenCalledWith('wv-1');
    await waitFor(() => expect(screen.getByText(/Liv-ex/)).toBeTruthy());
  });

  it("données insuffisantes : aucun montant inventé", async () => {
    mockApi.bottleInsight.mockResolvedValue(
      insight({
        marketMatch: null,
        valuation: { ...insight().valuation, basis: 'donnees-insuffisantes', status: 'donnees-insuffisantes', estimatedLow: null, estimatedMid: null, estimatedHigh: null, comparablesUsed: [], insufficientReason: 'Moins de 3 ventes comparables.' },
      }),
    );
    render(<BottleDetailScreen route={{ params: { bottleId: 'b1' } }} navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText('Moins de 3 ventes comparables.')).toBeTruthy());
    expect(screen.queryByTestId('bottle-quote')).toBeNull();
    expect(mockApi.marketWine).not.toHaveBeenCalled();
  });

  it("rapprochement approché : cote masquée jusqu'à confirmation (#220)", async () => {
    mockApi.bottleInsight.mockResolvedValue(
      insight({ marketMatch: { wineId: 'w', wineVintageId: 'wv-2', wineName: 'Château Margau', vintage: '2015', method: 'trigram', confidence: 0.82, status: 'a-confirmer' } }),
    );
    render(<BottleDetailScreen route={{ params: { bottleId: 'b1' } }} navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText('Rapprochement à confirmer')).toBeTruthy());
    expect(screen.getByText(/similarité 82 %/)).toBeTruthy();
    expect(screen.queryByTestId('bottle-quote')).toBeNull();
    expect(mockApi.marketWine).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('confirm-match'));
    await waitFor(() => expect(screen.getByTestId('bottle-quote')).toBeTruthy());
    expect(mockApi.marketWine).toHaveBeenCalledWith('wv-2');
    expect(marketMatchView(null, false)).toEqual({ wineVintageId: null, pending: false });
  });

  it('modifie la quantité et la valeur déclarée', async () => {
    mockApi.bottleInsight.mockResolvedValue(insight());
    mockApi.updateBottle.mockResolvedValue({ ...cellar[0], quantite: 4 });
    render(<BottleDetailScreen route={{ params: { bottleId: 'b1' } }} navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByTestId('edit-start')).toBeTruthy());
    fireEvent.press(screen.getByTestId('edit-start'));
    fireEvent.changeText(screen.getByTestId('edit-quantity'), '4');
    fireEvent.changeText(screen.getByTestId('edit-declared'), '395,50');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-save'));
    });
    expect(mockApi.updateBottle).toHaveBeenCalledWith('b1', { quantite: 4, valeurUnitaire: 395.5 });
  });

  it('retire la bouteille après confirmation', async () => {
    mockApi.bottleInsight.mockResolvedValue(insight());
    mockApi.deleteBottle.mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      void buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    const navigation = navigationMock();
    render(<BottleDetailScreen route={{ params: { bottleId: 'b1' } }} navigation={navigation} />);
    await waitFor(() => expect(screen.getByText('Retirer')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByText('Retirer'));
    });
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(mockApi.deleteBottle).toHaveBeenCalledWith('b1');
    alert.mockRestore();
  });
});

describe('recommandations, rapports, marché', () => {
  it('liste les actions recommandées et filtre', async () => {
    mockApi.recommendations.mockResolvedValue({
      asOf: 'x',
      summary: { boire: 1, garder: 1, vendre: 0, produitVenteEstime: null, ventesSansCote: 0 },
      items: [
        { bottleId: 'b3', nom: 'Dom Pérignon', millesime: 'NV', region: 'Champagne', quantite: 3, valeurUnitaire: 0, marketMidEur: null, action: 'boire', horizon: 'ce-trimestre', reasons: ['À son apogée'] },
        { bottleId: 'b1', nom: 'Château Margaux', millesime: '2015', region: 'Bordeaux', quantite: 6, valeurUnitaire: 380, marketMidEur: 485, action: 'garder', horizon: 'long-terme', reasons: ['Avant son apogée'] },
      ],
    });
    render(<RecommendationsScreen navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByTestId('reco-b3')).toBeTruthy());
    fireEvent.press(screen.getAllByText('À boire')[1]);
    expect(screen.queryByTestId('reco-b1')).toBeNull();
  });

  it('génère un rapport de valorisation', async () => {
    mockApi.reports.mockResolvedValueOnce([]).mockResolvedValue([
      { id: 'r1', createdAt: '2026-11-29T10:00:00Z', requestedById: 'u1', requestedByEmail: 'm@e.fr', lines: [], totalMarketValue: 2910, expertThreshold: 15000, status: 'auto' },
    ]);
    mockApi.createReport.mockResolvedValue({} as never);
    render(<ReportsScreen navigation={navigationMock()} />);
    await waitFor(() => expect(screen.getByText(/Aucun rapport/)).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByTestId('report-create'));
    });
    await waitFor(() => expect(screen.getByText('Rapport automatique')).toBeTruthy());
  });

  it('cherche dans le référentiel du marché', async () => {
    jest.useFakeTimers();
    mockApi.marketOverview.mockResolvedValue({ databaseConfigured: true, storage: 'supabase', asOf: 'x', totals: { wines: 10, vintages: 42, eligibleVintages: 30, observations: 500, auctionResults12m: 120, sourcesConfigured: 3, sourcesTotal: 5 }, indices: [], topMovers: { up: [], down: [] }, latestAuctions: [], latestPrices: [], sources: [] } as never);
    mockApi.marketWines.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 });
    render(<MarketScreen navigation={navigationMock()} />);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.changeText(screen.getByTestId('market-search'), 'margaux');
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockApi.marketWines).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'margaux', sortBy: 'wineName' }));
    jest.useRealTimers();
  });
});
