import { QualityTier, Region } from '../models/Bottle';

interface AppellationData {
  base: number;
  tier: 1 | 2 | 3;
  region: Region;
}

export const APPELLATIONS: Record<string, AppellationData> = {
  'Margaux': { base: 150, tier: 3, region: 'Bordeaux' },
  'Pauillac': { base: 180, tier: 3, region: 'Bordeaux' },
  'Saint-Julien': { base: 120, tier: 3, region: 'Bordeaux' },
  'Saint-Estephe': { base: 100, tier: 2, region: 'Bordeaux' },
  'Pessac-Leognan': { base: 90, tier: 2, region: 'Bordeaux' },
  'Pomerol': { base: 200, tier: 3, region: 'Bordeaux' },
  'Saint-Emilion Grand Cru': { base: 120, tier: 3, region: 'Bordeaux' },
  'Saint-Emilion': { base: 45, tier: 2, region: 'Bordeaux' },
  'Haut-Medoc': { base: 30, tier: 1, region: 'Bordeaux' },
  'Medoc': { base: 20, tier: 1, region: 'Bordeaux' },
  'Graves': { base: 25, tier: 1, region: 'Bordeaux' },
  'Sauternes': { base: 80, tier: 3, region: 'Bordeaux' },
  'Barsac': { base: 60, tier: 2, region: 'Bordeaux' },
  'Fronsac': { base: 20, tier: 1, region: 'Bordeaux' },
  'Lalande-de-Pomerol': { base: 30, tier: 1, region: 'Bordeaux' },
  'Moulis': { base: 25, tier: 1, region: 'Bordeaux' },
  'Listrac-Medoc': { base: 20, tier: 1, region: 'Bordeaux' },
  'Gevrey-Chambertin': { base: 100, tier: 2, region: 'Bourgogne' },
  'Chambolle-Musigny': { base: 120, tier: 3, region: 'Bourgogne' },
  'Vosne-Romanee': { base: 150, tier: 3, region: 'Bourgogne' },
  'Vosne-Romanee Grand Cru': { base: 800, tier: 3, region: 'Bourgogne' },
  'Nuits-Saint-Georges': { base: 80, tier: 2, region: 'Bourgogne' },
  'Pommard': { base: 70, tier: 2, region: 'Bourgogne' },
  'Volnay': { base: 65, tier: 2, region: 'Bourgogne' },
  'Meursault': { base: 70, tier: 2, region: 'Bourgogne' },
  'Puligny-Montrachet': { base: 90, tier: 3, region: 'Bourgogne' },
  'Chassagne-Montrachet': { base: 80, tier: 2, region: 'Bourgogne' },
  'Chablis': { base: 25, tier: 1, region: 'Bourgogne' },
  'Chablis Grand Cru': { base: 80, tier: 3, region: 'Bourgogne' },
  'Corton': { base: 90, tier: 3, region: 'Bourgogne' },
  'Corton-Charlemagne': { base: 120, tier: 3, region: 'Bourgogne' },
  'Musigny': { base: 500, tier: 3, region: 'Bourgogne' },
  'Echezeaux': { base: 200, tier: 3, region: 'Bourgogne' },
  'Clos de Vougeot': { base: 150, tier: 3, region: 'Bourgogne' },
  'Richebourg': { base: 400, tier: 3, region: 'Bourgogne' },
  'Romanee-Saint-Vivant': { base: 350, tier: 3, region: 'Bourgogne' },
  'Beaune': { base: 35, tier: 1, region: 'Bourgogne' },
  'Bourgogne': { base: 15, tier: 1, region: 'Bourgogne' },
  'Champagne': { base: 40, tier: 2, region: 'Champagne' },
  'Champagne Grand Cru': { base: 80, tier: 3, region: 'Champagne' },
  'Champagne Premier Cru': { base: 55, tier: 2, region: 'Champagne' },
  'Cote-Rotie': { base: 80, tier: 2, region: 'Rhone' },
  'Hermitage': { base: 90, tier: 3, region: 'Rhone' },
  'Chateauneuf-du-Pape': { base: 50, tier: 2, region: 'Rhone' },
  'Condrieu': { base: 45, tier: 2, region: 'Rhone' },
  'Saint-Joseph': { base: 25, tier: 1, region: 'Rhone' },
  'Crozes-Hermitage': { base: 20, tier: 1, region: 'Rhone' },
  'Cotes du Rhone': { base: 10, tier: 1, region: 'Rhone' },
  'Gigondas': { base: 25, tier: 1, region: 'Rhone' },
  'Vacqueyras': { base: 18, tier: 1, region: 'Rhone' },
  'Sancerre': { base: 25, tier: 1, region: 'Loire' },
  'Vouvray': { base: 20, tier: 1, region: 'Loire' },
  'Chinon': { base: 18, tier: 1, region: 'Loire' },
  'Muscadet': { base: 10, tier: 1, region: 'Loire' },
  'Savennieres': { base: 30, tier: 2, region: 'Loire' },
  'Alsace Grand Cru': { base: 35, tier: 2, region: 'Alsace' },
  'Alsace': { base: 15, tier: 1, region: 'Alsace' },
  'Bandol': { base: 25, tier: 1, region: 'Provence' },
  'Provence': { base: 15, tier: 1, region: 'Provence' },
  'Languedoc': { base: 10, tier: 1, region: 'Languedoc' },
  'Minervois': { base: 12, tier: 1, region: 'Languedoc' },
  'Corbieres': { base: 10, tier: 1, region: 'Languedoc' },
};

export const EXCEPTIONAL_VINTAGES: Record<number, number> = {
  1945: 8.0, 1947: 7.0, 1961: 5.0, 1982: 4.0,
  1990: 3.0, 1995: 2.2, 2000: 2.5, 2005: 2.8,
  2009: 2.5, 2010: 2.7, 2015: 2.0, 2016: 2.2,
  2018: 1.8, 2019: 1.6, 2020: 1.4,
};

export const WEAK_VINTAGES: number[] = [1991, 1992, 1993, 1997, 2002, 2007, 2013];

export const DOMAIN_KEYWORDS = ['Chateau', 'Château', 'Domaine', 'Clos', 'Maison', 'Cave', 'Mas'];

export const QUALITY_KEYWORDS: Record<string, QualityTier> = {
  'Grand Cru Classe': 'Grand Cru Classe',
  'Grand Cru Classé': 'Grand Cru Classe',
  'Premier Grand Cru': 'Grand Cru Classe',
  'Grand Cru': 'Grand Cru',
  'Premier Cru': 'Premier Cru',
  '1er Cru': '1er Cru',
  'Cru Bourgeois': 'Village',
  'Village': 'Village',
  'Villages': 'Village',
};

interface KnownDomain {
  appellation: string;
  base: number;
  region: Region;
}

export const KNOWN_DOMAINS: Record<string, KnownDomain> = {
  'Chateau Margaux': { appellation: 'Margaux', base: 450, region: 'Bordeaux' },
  'Chateau Latour': { appellation: 'Pauillac', base: 500, region: 'Bordeaux' },
  'Chateau Lafite Rothschild': { appellation: 'Pauillac', base: 550, region: 'Bordeaux' },
  'Chateau Mouton Rothschild': { appellation: 'Pauillac', base: 400, region: 'Bordeaux' },
  'Chateau Haut-Brion': { appellation: 'Pessac-Leognan', base: 420, region: 'Bordeaux' },
  'Petrus': { appellation: 'Pomerol', base: 3500, region: 'Bordeaux' },
  'Chateau Cheval Blanc': { appellation: 'Saint-Emilion Grand Cru', base: 380, region: 'Bordeaux' },
  'Chateau Ausone': { appellation: 'Saint-Emilion Grand Cru', base: 400, region: 'Bordeaux' },
  'Chateau Angelus': { appellation: 'Saint-Emilion Grand Cru', base: 250, region: 'Bordeaux' },
  'Chateau Pavie': { appellation: 'Saint-Emilion Grand Cru', base: 200, region: 'Bordeaux' },
  'Chateau d\'Yquem': { appellation: 'Sauternes', base: 350, region: 'Bordeaux' },
  'Chateau Palmer': { appellation: 'Margaux', base: 250, region: 'Bordeaux' },
  'Chateau Lynch-Bages': { appellation: 'Pauillac', base: 120, region: 'Bordeaux' },
  'Chateau Pichon Baron': { appellation: 'Pauillac', base: 150, region: 'Bordeaux' },
  'Chateau Ducru-Beaucaillou': { appellation: 'Saint-Julien', base: 150, region: 'Bordeaux' },
  'Chateau Leoville Las Cases': { appellation: 'Saint-Julien', base: 160, region: 'Bordeaux' },
  'Chateau Cos d\'Estournel': { appellation: 'Saint-Estephe', base: 140, region: 'Bordeaux' },
  'Vieux Chateau Certan': { appellation: 'Pomerol', base: 250, region: 'Bordeaux' },
  'Le Pin': { appellation: 'Pomerol', base: 2800, region: 'Bordeaux' },
  'Romanee-Conti': { appellation: 'Vosne-Romanee Grand Cru', base: 12000, region: 'Bourgogne' },
  'Domaine de la Romanee-Conti': { appellation: 'Vosne-Romanee Grand Cru', base: 5000, region: 'Bourgogne' },
  'Domaine Leroy': { appellation: 'Musigny', base: 4000, region: 'Bourgogne' },
  'Domaine Armand Rousseau': { appellation: 'Gevrey-Chambertin', base: 800, region: 'Bourgogne' },
  'Domaine Comte Georges de Vogue': { appellation: 'Musigny', base: 600, region: 'Bourgogne' },
  'Domaine Coche-Dury': { appellation: 'Meursault', base: 500, region: 'Bourgogne' },
  'Domaine Leflaive': { appellation: 'Puligny-Montrachet', base: 300, region: 'Bourgogne' },
  'Domaine Raveneau': { appellation: 'Chablis Grand Cru', base: 200, region: 'Bourgogne' },
  'Dom Perignon': { appellation: 'Champagne Grand Cru', base: 180, region: 'Champagne' },
  'Krug': { appellation: 'Champagne Grand Cru', base: 200, region: 'Champagne' },
  'Louis Roederer Cristal': { appellation: 'Champagne Grand Cru', base: 250, region: 'Champagne' },
  'Salon': { appellation: 'Champagne Grand Cru', base: 350, region: 'Champagne' },
  'Bollinger': { appellation: 'Champagne', base: 60, region: 'Champagne' },
  'Ruinart': { appellation: 'Champagne', base: 50, region: 'Champagne' },
  'Taittinger Comtes de Champagne': { appellation: 'Champagne Grand Cru', base: 150, region: 'Champagne' },
  'Guigal La Mouline': { appellation: 'Cote-Rotie', base: 300, region: 'Rhone' },
  'Guigal La Landonne': { appellation: 'Cote-Rotie', base: 280, region: 'Rhone' },
  'Guigal La Turque': { appellation: 'Cote-Rotie', base: 320, region: 'Rhone' },
  'Chapoutier Ermitage': { appellation: 'Hermitage', base: 150, region: 'Rhone' },
  'Chateau Rayas': { appellation: 'Chateauneuf-du-Pape', base: 400, region: 'Rhone' },
  'Opus One': { appellation: 'Margaux', base: 350, region: 'Autre' },
};
