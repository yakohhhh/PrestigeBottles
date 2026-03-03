import { Bottle, MarketTrend, Region, QualityTier, WineColor } from '../models/Bottle';

export const MOCK_BOTTLES: Bottle[] = [
  {
    id: 'b1', domain: 'Chateau Margaux', appellation: 'Margaux', region: 'Bordeaux',
    vintage: 2015, color: 'Rouge', qualityTier: 'Grand Cru Classe', quantity: 2,
    estimatedLow: 590, estimatedHigh: 850, estimatedMid: 720,
    trustScore: 94, liquidityScore: 88, marketTrend: 'up',
    addedAt: '2025-01-15T10:00:00Z',
  },
  {
    id: 'b2', domain: 'Dom Perignon', appellation: 'Champagne Grand Cru', region: 'Champagne',
    vintage: 2012, color: 'Effervescent', qualityTier: 'Grand Cru', quantity: 3,
    estimatedLow: 160, estimatedHigh: 230, estimatedMid: 195,
    trustScore: 88, liquidityScore: 92, marketTrend: 'stable',
    addedAt: '2025-01-20T14:30:00Z',
  },
  {
    id: 'b3', domain: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux',
    vintage: 2010, color: 'Rouge', qualityTier: 'Grand Cru', quantity: 1,
    estimatedLow: 4200, estimatedHigh: 5800, estimatedMid: 5000,
    trustScore: 96, liquidityScore: 85, marketTrend: 'up',
    addedAt: '2025-02-01T09:00:00Z',
  },
  {
    id: 'b4', domain: 'Domaine de la Romanee-Conti', appellation: 'Vosne-Romanee Grand Cru', region: 'Bourgogne',
    vintage: 2018, color: 'Rouge', qualityTier: 'Grand Cru', quantity: 1,
    estimatedLow: 10500, estimatedHigh: 14500, estimatedMid: 12800,
    trustScore: 97, liquidityScore: 78, marketTrend: 'up',
    addedAt: '2025-02-05T11:00:00Z',
  },
  {
    id: 'b5', domain: 'Chateau Lafite Rothschild', appellation: 'Pauillac', region: 'Bordeaux',
    vintage: 2016, color: 'Rouge', qualityTier: 'Grand Cru Classe', quantity: 3,
    estimatedLow: 480, estimatedHigh: 680, estimatedMid: 580,
    trustScore: 92, liquidityScore: 90, marketTrend: 'up',
    addedAt: '2025-02-10T16:00:00Z',
  },
  {
    id: 'b6', domain: 'Krug', appellation: 'Champagne Grand Cru', region: 'Champagne',
    vintage: 2008, color: 'Effervescent', qualityTier: 'Grand Cru', quantity: 2,
    estimatedLow: 220, estimatedHigh: 320, estimatedMid: 270,
    trustScore: 86, liquidityScore: 91, marketTrend: 'stable',
    addedAt: '2025-02-12T15:00:00Z',
  },
  {
    id: 'b7', domain: 'Guigal La Mouline', appellation: 'Cote-Rotie', region: 'Rhone',
    vintage: 2017, color: 'Rouge', qualityTier: 'Grand Cru', quantity: 2,
    estimatedLow: 280, estimatedHigh: 400, estimatedMid: 340,
    trustScore: 84, liquidityScore: 72, marketTrend: 'up',
    addedAt: '2025-02-15T10:00:00Z',
  },
  {
    id: 'b8', domain: 'Chateau d\'Yquem', appellation: 'Sauternes', region: 'Bordeaux',
    vintage: 2009, color: 'Blanc', qualityTier: 'Grand Cru Classe', quantity: 1,
    estimatedLow: 350, estimatedHigh: 480, estimatedMid: 420,
    trustScore: 91, liquidityScore: 68, marketTrend: 'stable',
    addedAt: '2025-02-18T13:00:00Z',
  },
  {
    id: 'b9', domain: 'Chateau Lynch-Bages', appellation: 'Pauillac', region: 'Bordeaux',
    vintage: 2019, color: 'Rouge', qualityTier: 'Grand Cru Classe', quantity: 6,
    estimatedLow: 85, estimatedHigh: 120, estimatedMid: 105,
    trustScore: 79, liquidityScore: 82, marketTrend: 'up',
    addedAt: '2025-02-20T09:00:00Z',
  },
  {
    id: 'b10', domain: 'Domaine Armand Rousseau', appellation: 'Gevrey-Chambertin', region: 'Bourgogne',
    vintage: 2019, color: 'Rouge', qualityTier: 'Premier Cru', quantity: 2,
    estimatedLow: 350, estimatedHigh: 500, estimatedMid: 430,
    trustScore: 82, liquidityScore: 65, marketTrend: 'stable',
    addedAt: '2025-02-22T17:00:00Z',
  },
  {
    id: 'b11', domain: 'Louis Roederer Cristal', appellation: 'Champagne Grand Cru', region: 'Champagne',
    vintage: 2014, color: 'Effervescent', qualityTier: 'Grand Cru', quantity: 2,
    estimatedLow: 220, estimatedHigh: 310, estimatedMid: 265,
    trustScore: 87, liquidityScore: 89, marketTrend: 'stable',
    addedAt: '2025-02-25T11:00:00Z',
  },
  {
    id: 'b12', domain: 'Chateau Palmer', appellation: 'Margaux', region: 'Bordeaux',
    vintage: 2018, color: 'Rouge', qualityTier: 'Grand Cru Classe', quantity: 3,
    estimatedLow: 210, estimatedHigh: 300, estimatedMid: 260,
    trustScore: 85, liquidityScore: 80, marketTrend: 'up',
    addedAt: '2025-03-01T08:00:00Z',
  },
];

export const VALUATION_HISTORY_6M = [
  { month: 'Sep', value: 44200 }, { month: 'Oct', value: 44800 },
  { month: 'Nov', value: 45100 }, { month: 'Dec', value: 46200 },
  { month: 'Jan', value: 47100 }, { month: 'Fev', value: 48750 },
];

export const VALUATION_HISTORY_1Y = [
  { month: 'Mar', value: 42100 }, { month: 'Avr', value: 42500 },
  { month: 'Mai', value: 42800 }, { month: 'Jun', value: 43200 },
  { month: 'Jul', value: 43600 }, { month: 'Aou', value: 43900 },
  { month: 'Sep', value: 44200 }, { month: 'Oct', value: 44800 },
  { month: 'Nov', value: 45100 }, { month: 'Dec', value: 46200 },
  { month: 'Jan', value: 47100 }, { month: 'Fev', value: 48750 },
];

export const VALUATION_HISTORY_5Y = [
  { month: '2021', value: 32000 }, { month: '2022', value: 36500 },
  { month: '2023', value: 40200 }, { month: '2024', value: 44800 },
  { month: '2025', value: 48750 },
];

export const PORTFOLIO_DISTRIBUTION = [
  { name: 'Bordeaux', value: 48, color: '#722F37' },
  { name: 'Champagne', value: 22, color: '#B8963E' },
  { name: 'Bourgogne', value: 18, color: '#6F7D4E' },
  { name: 'Rhone', value: 8, color: '#8B3A43' },
  { name: 'Autres', value: 4, color: '#9CA3AF' },
];

export const ACTIVITY_FEED = [
  { type: 'hausse' as const, label: 'Chateau Margaux 2015', detail: '+4.2% ce mois', time: '2h' },
  { type: 'ajout' as const, label: 'Chateau Palmer 2018', detail: '3 bouteilles ajoutees', time: '1j' },
  { type: 'valorisation' as const, label: 'Cave revalorisee', detail: '+1 250 EUR', time: '3j' },
  { type: 'alerte' as const, label: 'Millesime 2010', detail: 'Forte demande detectee', time: '5j' },
];
