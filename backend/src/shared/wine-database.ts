import { QualityTier, Region } from './types';

interface AppellationData {
  tier: 1 | 2 | 3;
  region: Region;
}

/**
 * AOC françaises et DO espagnoles (#197) : contrôle d'authenticité et lecture
 * des étiquettes pour les appellations que le référentiel du marché ne couvre
 * pas encore (Saint-Joseph, Sancerre, Jerez…). Le référentiel prime quand il
 * les connaît ; le pays se déduit de la région (shared/regions.ts).
 */
export const APPELLATIONS: Record<string, AppellationData> = {
  'Margaux': { tier: 3, region: 'Bordeaux' },
  'Pauillac': { tier: 3, region: 'Bordeaux' },
  'Saint-Julien': { tier: 3, region: 'Bordeaux' },
  'Saint-Estephe': { tier: 2, region: 'Bordeaux' },
  'Pessac-Leognan': { tier: 2, region: 'Bordeaux' },
  'Pomerol': { tier: 3, region: 'Bordeaux' },
  'Saint-Emilion Grand Cru': { tier: 3, region: 'Bordeaux' },
  'Saint-Emilion': { tier: 2, region: 'Bordeaux' },
  'Haut-Medoc': { tier: 1, region: 'Bordeaux' },
  'Medoc': { tier: 1, region: 'Bordeaux' },
  'Graves': { tier: 1, region: 'Bordeaux' },
  'Sauternes': { tier: 3, region: 'Bordeaux' },
  'Barsac': { tier: 2, region: 'Bordeaux' },
  'Fronsac': { tier: 1, region: 'Bordeaux' },
  'Lalande-de-Pomerol': { tier: 1, region: 'Bordeaux' },
  'Moulis': { tier: 1, region: 'Bordeaux' },
  'Listrac-Medoc': { tier: 1, region: 'Bordeaux' },
  'Gevrey-Chambertin': { tier: 2, region: 'Bourgogne' },
  'Chambolle-Musigny': { tier: 3, region: 'Bourgogne' },
  'Vosne-Romanee': { tier: 3, region: 'Bourgogne' },
  'Vosne-Romanee Grand Cru': { tier: 3, region: 'Bourgogne' },
  'Nuits-Saint-Georges': { tier: 2, region: 'Bourgogne' },
  'Pommard': { tier: 2, region: 'Bourgogne' },
  'Volnay': { tier: 2, region: 'Bourgogne' },
  'Meursault': { tier: 2, region: 'Bourgogne' },
  'Puligny-Montrachet': { tier: 3, region: 'Bourgogne' },
  'Chassagne-Montrachet': { tier: 2, region: 'Bourgogne' },
  'Chablis': { tier: 1, region: 'Bourgogne' },
  'Chablis Grand Cru': { tier: 3, region: 'Bourgogne' },
  'Corton': { tier: 3, region: 'Bourgogne' },
  'Corton-Charlemagne': { tier: 3, region: 'Bourgogne' },
  'Musigny': { tier: 3, region: 'Bourgogne' },
  'Echezeaux': { tier: 3, region: 'Bourgogne' },
  'Clos de Vougeot': { tier: 3, region: 'Bourgogne' },
  'Richebourg': { tier: 3, region: 'Bourgogne' },
  'Romanee-Saint-Vivant': { tier: 3, region: 'Bourgogne' },
  'Beaune': { tier: 1, region: 'Bourgogne' },
  'Bourgogne': { tier: 1, region: 'Bourgogne' },
  'Champagne': { tier: 2, region: 'Champagne' },
  'Champagne Grand Cru': { tier: 3, region: 'Champagne' },
  'Champagne Premier Cru': { tier: 2, region: 'Champagne' },
  'Cote-Rotie': { tier: 2, region: 'Rhone' },
  'Hermitage': { tier: 3, region: 'Rhone' },
  'Chateauneuf-du-Pape': { tier: 2, region: 'Rhone' },
  'Condrieu': { tier: 2, region: 'Rhone' },
  'Saint-Joseph': { tier: 1, region: 'Rhone' },
  'Crozes-Hermitage': { tier: 1, region: 'Rhone' },
  'Cotes du Rhone': { tier: 1, region: 'Rhone' },
  'Gigondas': { tier: 1, region: 'Rhone' },
  'Vacqueyras': { tier: 1, region: 'Rhone' },
  'Sancerre': { tier: 1, region: 'Loire' },
  'Vouvray': { tier: 1, region: 'Loire' },
  'Chinon': { tier: 1, region: 'Loire' },
  'Muscadet': { tier: 1, region: 'Loire' },
  'Savennieres': { tier: 2, region: 'Loire' },
  'Alsace Grand Cru': { tier: 2, region: 'Alsace' },
  'Alsace': { tier: 1, region: 'Alsace' },
  'Bandol': { tier: 1, region: 'Provence' },
  'Provence': { tier: 1, region: 'Provence' },
  'Languedoc': { tier: 1, region: 'Languedoc' },
  'Minervois': { tier: 1, region: 'Languedoc' },
  'Corbieres': { tier: 1, region: 'Languedoc' },
  'Rioja': { tier: 2, region: 'Rioja' },
  'Ribera del Duero': { tier: 2, region: 'RiberaDelDuero' },
  'Priorat': { tier: 3, region: 'Priorat' },
  'Toro': { tier: 1, region: 'Toro' },
  'Castilla y Leon': { tier: 1, region: 'CastillaYLeon' },
  'Jerez': { tier: 1, region: 'Jerez' },
  'Penedes': { tier: 1, region: 'Penedes' },
  'Cava': { tier: 1, region: 'Cava' },
  'Bierzo': { tier: 1, region: 'Bierzo' },
  'Rias Baixas': { tier: 1, region: 'RiasBaixas' },
};

/**
 * Millésimes réputés exceptionnels : repère qualitatif pour les
 * recommandations de garde, jamais un multiplicateur de prix.
 */
export const EXCEPTIONAL_VINTAGES: ReadonlySet<number> = new Set([
  1945, 1947, 1961, 1982, 1990, 1995, 2000, 2005, 2009, 2010, 2015, 2016, 2018, 2019, 2020,
]);

export const WEAK_VINTAGES: number[] = [1991, 1992, 1993, 1997, 2002, 2007, 2013];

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
  region: Region;
}

/**
 * Domaines contrôlés par l'analyse d'authenticité (`market/authenticity.ts`) :
 * cohérence domaine / région / appellation déclarées. Le scan ne s'en sert
 * plus : il reconnaît les vins sur l'index du référentiel du marché
 * (`shared/label-recognition.ts`, #209).
 */
export const KNOWN_DOMAINS: Record<string, KnownDomain> = {
  'Chateau Margaux': { appellation: 'Margaux', region: 'Bordeaux' },
  'Chateau Latour': { appellation: 'Pauillac', region: 'Bordeaux' },
  'Chateau Lafite Rothschild': { appellation: 'Pauillac', region: 'Bordeaux' },
  'Chateau Mouton Rothschild': { appellation: 'Pauillac', region: 'Bordeaux' },
  'Chateau Haut-Brion': { appellation: 'Pessac-Leognan', region: 'Bordeaux' },
  'Petrus': { appellation: 'Pomerol', region: 'Bordeaux' },
  'Chateau Cheval Blanc': { appellation: 'Saint-Emilion Grand Cru', region: 'Bordeaux' },
  'Chateau Ausone': { appellation: 'Saint-Emilion Grand Cru', region: 'Bordeaux' },
  'Chateau Angelus': { appellation: 'Saint-Emilion Grand Cru', region: 'Bordeaux' },
  'Chateau Pavie': { appellation: 'Saint-Emilion Grand Cru', region: 'Bordeaux' },
  "Chateau d'Yquem": { appellation: 'Sauternes', region: 'Bordeaux' },
  'Chateau Palmer': { appellation: 'Margaux', region: 'Bordeaux' },
  'Chateau Lynch-Bages': { appellation: 'Pauillac', region: 'Bordeaux' },
  'Chateau Pichon Baron': { appellation: 'Pauillac', region: 'Bordeaux' },
  'Chateau Ducru-Beaucaillou': { appellation: 'Saint-Julien', region: 'Bordeaux' },
  'Chateau Leoville Las Cases': { appellation: 'Saint-Julien', region: 'Bordeaux' },
  "Chateau Cos d'Estournel": { appellation: 'Saint-Estephe', region: 'Bordeaux' },
  'Vieux Chateau Certan': { appellation: 'Pomerol', region: 'Bordeaux' },
  'Le Pin': { appellation: 'Pomerol', region: 'Bordeaux' },
  'Romanee-Conti': { appellation: 'Vosne-Romanee Grand Cru', region: 'Bourgogne' },
  'Domaine de la Romanee-Conti': { appellation: 'Vosne-Romanee Grand Cru', region: 'Bourgogne' },
  'Domaine Leroy': { appellation: 'Musigny', region: 'Bourgogne' },
  'Domaine Armand Rousseau': { appellation: 'Gevrey-Chambertin', region: 'Bourgogne' },
  'Domaine Comte Georges de Vogue': { appellation: 'Musigny', region: 'Bourgogne' },
  'Domaine Coche-Dury': { appellation: 'Meursault', region: 'Bourgogne' },
  'Domaine Leflaive': { appellation: 'Puligny-Montrachet', region: 'Bourgogne' },
  'Domaine Raveneau': { appellation: 'Chablis Grand Cru', region: 'Bourgogne' },
  'Dom Perignon': { appellation: 'Champagne Grand Cru', region: 'Champagne' },
  'Krug': { appellation: 'Champagne Grand Cru', region: 'Champagne' },
  'Louis Roederer Cristal': { appellation: 'Champagne Grand Cru', region: 'Champagne' },
  'Salon': { appellation: 'Champagne Grand Cru', region: 'Champagne' },
  'Bollinger': { appellation: 'Champagne', region: 'Champagne' },
  'Ruinart': { appellation: 'Champagne', region: 'Champagne' },
  'Taittinger Comtes de Champagne': { appellation: 'Champagne Grand Cru', region: 'Champagne' },
  'Guigal La Mouline': { appellation: 'Cote-Rotie', region: 'Rhone' },
  'Guigal La Landonne': { appellation: 'Cote-Rotie', region: 'Rhone' },
  'Guigal La Turque': { appellation: 'Cote-Rotie', region: 'Rhone' },
  'Chapoutier Ermitage': { appellation: 'Hermitage', region: 'Rhone' },
  'Chateau Rayas': { appellation: 'Chateauneuf-du-Pape', region: 'Rhone' },
  // Opus One est un vin de Napa Valley (AVA Oakville), pas de Margaux (#209).
  'Opus One': { appellation: 'Oakville', region: 'Autre' },
  // Espagne (référentiel). Noms complets quand le nom court est un mot courant
  // (« alto », « contador ») : la reconnaissance approchée le confondrait.
  'Vega Sicilia': { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' },
  'Pingus': { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' },
  'Bodegas y Vinedos Alion': { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' },
  'Tinto Pesquera': { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' },
  'Bodegas Aalto': { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' },
  'Bodegas Mauro': { appellation: 'Castilla y Leon', region: 'CastillaYLeon' },
  'Teso La Monja': { appellation: 'Toro', region: 'Toro' },
  'Numanthia': { appellation: 'Toro', region: 'Toro' },
  'Alvaro Palacios': { appellation: 'Priorat', region: 'Priorat' },
  'Clos i Terrasses': { appellation: 'Priorat', region: 'Priorat' },
  'Clos Mogador': { appellation: 'Priorat', region: 'Priorat' },
  'Bodega Contador': { appellation: 'Rioja', region: 'Rioja' },
  'Marques de Murrieta': { appellation: 'Rioja', region: 'Rioja' },
  'La Rioja Alta': { appellation: 'Rioja', region: 'Rioja' },
  'Lopez de Heredia': { appellation: 'Rioja', region: 'Rioja' },
  'Bodegas Roda': { appellation: 'Rioja', region: 'Rioja' },
  'Bodegas Muga': { appellation: 'Rioja', region: 'Rioja' },
  'Remirez de Ganuza': { appellation: 'Rioja', region: 'Rioja' },
  'CVNE': { appellation: 'Rioja', region: 'Rioja' },
};
