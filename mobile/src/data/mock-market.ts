import { MarketIndex, AuctionResult, MarketMovement } from '../models/MarketData';

export const MARKET_INDICES: MarketIndex[] = [
  { label: 'Liv-ex Fine Wine 100', region: 'Global', value: 362, unit: 'pts', change: 2.4, trend: 'up', period: '12 mois' },
  { label: 'Bordeaux Grands Crus', region: 'Bordeaux', value: 418, unit: 'pts', change: 3.1, trend: 'up', period: '12 mois' },
  { label: 'Bourgogne Index', region: 'Bourgogne', value: 545, unit: 'pts', change: -1.2, trend: 'down', period: '12 mois' },
  { label: 'Champagne 50', region: 'Champagne', value: 289, unit: 'pts', change: 1.8, trend: 'up', period: '12 mois' },
];

export const RECENT_AUCTIONS: AuctionResult[] = [
  { date: '28/02/2025', house: 'Christie\'s', wine: 'Romanee-Conti 2017', vintage: 2017, price: 18500, variance: 12, positive: true },
  { date: '25/02/2025', house: 'Sotheby\'s', wine: 'Petrus 2010', vintage: 2010, price: 5200, variance: 8, positive: true },
  { date: '22/02/2025', house: 'iDealwine', wine: 'Chateau Margaux 2015', vintage: 2015, price: 750, variance: -3, positive: false },
  { date: '20/02/2025', house: 'Christie\'s', wine: 'Dom Perignon 2008', vintage: 2008, price: 320, variance: 5, positive: true },
  { date: '18/02/2025', house: 'Sotheby\'s', wine: 'Krug 2004', vintage: 2004, price: 380, variance: 15, positive: true },
  { date: '15/02/2025', house: 'Artcurial', wine: 'Chateau Lafite 2016', vintage: 2016, price: 620, variance: 2, positive: true },
];

export const MARKET_MOVEMENTS: MarketMovement[] = [
  { title: 'Bordeaux 2015 en forte hausse', time: '2h', type: 'hausse' },
  { title: 'Record pour un Romanee-Conti 2017', time: '5h', type: 'record' },
  { title: 'Baisse des Bourgognes blancs', time: '1j', type: 'baisse' },
  { title: 'Champagne prestige stable', time: '2j', type: 'vente' },
  { title: 'Alerte liquidite: Cote-Rotie 2017', time: '3j', type: 'alerte' },
];
