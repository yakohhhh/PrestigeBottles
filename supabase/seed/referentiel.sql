-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — référentiel de départ (gabarit, AUCUN prix)
--
-- Appellations, producteurs et cuvées notoires qui s'échangent habituellement
-- au-dessus de 50 € la bouteille. Uniquement des faits publics : nom, région,
-- pays, type, classement officiel quand il existe. Aucun prix, aucune note,
-- aucun code LWIN (renseigné ensuite par l'import LWIN officiel), aucun
-- identifiant Wikidata (renseigné par le connecteur Wikidata).
--
-- FICHIER GÉNÉRÉ depuis backend/src/market-data/referentiel.data.ts
-- (`node scripts/generate-referentiel-seed.mjs`) : ne pas éditer à la main.
--
-- Idempotent : `on conflict do nothing` partout ; rejouable sans effet de bord.
-- Application : `psql "$DATABASE_URL" -f supabase/seed/referentiel.sql`
-- (ou SQL editor Supabase), après les migrations.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Appellations ───────────────────────────────────────────────────────────

insert into public.appellations (name, slug, region, country, designation)
select v.name, public.slugify(v.name), v.region::public.wine_region, v.country, v.designation
from (values
  -- Bordeaux
  ('Pauillac', 'Bordeaux', 'FR', 'AOC'),
  ('Margaux', 'Bordeaux', 'FR', 'AOC'),
  ('Saint-Julien', 'Bordeaux', 'FR', 'AOC'),
  ('Saint-Estèphe', 'Bordeaux', 'FR', 'AOC'),
  ('Pessac-Léognan', 'Bordeaux', 'FR', 'AOC'),
  ('Pomerol', 'Bordeaux', 'FR', 'AOC'),
  ('Saint-Émilion Grand Cru', 'Bordeaux', 'FR', 'AOC'),
  ('Sauternes', 'Bordeaux', 'FR', 'AOC'),
  ('Barsac', 'Bordeaux', 'FR', 'AOC'),
  -- Bourgogne
  ('Romanée-Conti', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('La Tâche', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Richebourg', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Romanée-Saint-Vivant', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Échezeaux', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Grands-Échezeaux', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Musigny', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Bonnes-Mares', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Chambertin', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Chambertin-Clos de Bèze', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Clos de Tart', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Clos des Lambrays', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Clos de la Roche', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Corton-Charlemagne', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Montrachet', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Chevalier-Montrachet', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Bâtard-Montrachet', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Chablis Grand Cru', 'Bourgogne', 'FR', 'AOC Grand Cru'),
  ('Vosne-Romanée', 'Bourgogne', 'FR', 'AOC'),
  ('Gevrey-Chambertin', 'Bourgogne', 'FR', 'AOC'),
  ('Chambolle-Musigny', 'Bourgogne', 'FR', 'AOC'),
  ('Meursault', 'Bourgogne', 'FR', 'AOC'),
  -- Champagne
  ('Champagne', 'Champagne', 'FR', 'AOC'),
  -- Rhône
  ('Côte-Rôtie', 'Rhone', 'FR', 'AOC'),
  ('Hermitage', 'Rhone', 'FR', 'AOC'),
  ('Châteauneuf-du-Pape', 'Rhone', 'FR', 'AOC'),
  ('Cornas', 'Rhone', 'FR', 'AOC'),
  ('Château-Grillet', 'Rhone', 'FR', 'AOC'),
  -- Loire
  ('Pouilly-Fumé', 'Loire', 'FR', 'AOC'),
  ('Saumur-Champigny', 'Loire', 'FR', 'AOC'),
  ('Vouvray', 'Loire', 'FR', 'AOC'),
  ('Coulée de Serrant', 'Loire', 'FR', 'AOC'),
  -- Alsace
  ('Alsace', 'Alsace', 'FR', 'AOC'),
  ('Alsace Grand Cru', 'Alsace', 'FR', 'AOC Grand Cru'),
  -- Languedoc & Provence
  ('Pays d''Hérault', 'Languedoc', 'FR', 'IGP'),
  ('Palette', 'Provence', 'FR', 'AOC'),
  -- Étranger
  ('Napa Valley', 'Autre', 'US', 'AVA'),
  ('Oakville', 'Autre', 'US', 'AVA'),
  ('Santa Cruz Mountains', 'Autre', 'US', 'AVA'),
  ('Bolgheri Sassicaia', 'Autre', 'IT', 'DOC'),
  ('Bolgheri Superiore', 'Autre', 'IT', 'DOC'),
  ('Toscana', 'Autre', 'IT', 'IGT'),
  ('Barolo', 'Autre', 'IT', 'DOCG'),
  ('Barbaresco', 'Autre', 'IT', 'DOCG'),
  ('Brunello di Montalcino', 'Autre', 'IT', 'DOCG'),
  ('Ribera del Duero', 'Autre', 'ES', 'DO'),
  ('Barossa Valley', 'Autre', 'AU', 'GI'),
  ('Eden Valley', 'Autre', 'AU', 'GI'),
  ('South Australia', 'Autre', 'AU', 'GI'),
  ('Mosel', 'Autre', 'DE', 'Anbaugebiet'),
  ('Puente Alto', 'Autre', 'CL', 'DO')
) as v(name, region, country, designation)
on conflict do nothing;

-- ─── Producteurs ────────────────────────────────────────────────────────────

insert into public.producers (name, slug, kind, region, country)
select v.name, public.slugify(v.name), v.kind::public.producer_kind, v.region::public.wine_region, v.country
from (values
  -- Bordeaux
  ('Château Lafite Rothschild', 'chateau', 'Bordeaux', 'FR'),
  ('Château Latour', 'chateau', 'Bordeaux', 'FR'),
  ('Château Mouton Rothschild', 'chateau', 'Bordeaux', 'FR'),
  ('Château Margaux', 'chateau', 'Bordeaux', 'FR'),
  ('Château Haut-Brion', 'chateau', 'Bordeaux', 'FR'),
  ('Château La Mission Haut-Brion', 'chateau', 'Bordeaux', 'FR'),
  ('Château Smith Haut Lafitte', 'chateau', 'Bordeaux', 'FR'),
  ('Château Léoville Las Cases', 'chateau', 'Bordeaux', 'FR'),
  ('Château Ducru-Beaucaillou', 'chateau', 'Bordeaux', 'FR'),
  ('Château Léoville Barton', 'chateau', 'Bordeaux', 'FR'),
  ('Château Pichon Longueville Comtesse de Lalande', 'chateau', 'Bordeaux', 'FR'),
  ('Château Pichon Baron', 'chateau', 'Bordeaux', 'FR'),
  ('Château Cos d''Estournel', 'chateau', 'Bordeaux', 'FR'),
  ('Château Montrose', 'chateau', 'Bordeaux', 'FR'),
  ('Château Palmer', 'chateau', 'Bordeaux', 'FR'),
  ('Château Lynch-Bages', 'chateau', 'Bordeaux', 'FR'),
  ('Petrus', 'chateau', 'Bordeaux', 'FR'),
  ('Château Lafleur', 'chateau', 'Bordeaux', 'FR'),
  ('Le Pin', 'chateau', 'Bordeaux', 'FR'),
  ('Château Trotanoy', 'chateau', 'Bordeaux', 'FR'),
  ('Vieux Château Certan', 'chateau', 'Bordeaux', 'FR'),
  ('Château La Conseillante', 'chateau', 'Bordeaux', 'FR'),
  ('Château Cheval Blanc', 'chateau', 'Bordeaux', 'FR'),
  ('Château Ausone', 'chateau', 'Bordeaux', 'FR'),
  ('Château Figeac', 'chateau', 'Bordeaux', 'FR'),
  ('Château Pavie', 'chateau', 'Bordeaux', 'FR'),
  ('Château Angélus', 'chateau', 'Bordeaux', 'FR'),
  ('Château d''Yquem', 'chateau', 'Bordeaux', 'FR'),
  ('Château Climens', 'chateau', 'Bordeaux', 'FR'),
  -- Bourgogne
  ('Domaine de la Romanée-Conti', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Leroy', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Armand Rousseau', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Comte Georges de Vogüé', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Georges Roumier', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Méo-Camuzet', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Emmanuel Rouget', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Anne Gros', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Sylvain Cathiard', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Jacques-Frédéric Mugnier', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine du Clos de Tart', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine des Lambrays', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Ponsot', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Dujac', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Bonneau du Martray', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Coche-Dury', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine des Comtes Lafon', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Leflaive', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Ramonet', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine François Raveneau', 'domaine', 'Bourgogne', 'FR'),
  ('Domaine Vincent Dauvissat', 'domaine', 'Bourgogne', 'FR'),
  -- Champagne
  ('Krug', 'maison_champagne', 'Champagne', 'FR'),
  ('Moët & Chandon', 'maison_champagne', 'Champagne', 'FR'),
  ('Louis Roederer', 'maison_champagne', 'Champagne', 'FR'),
  ('Salon', 'maison_champagne', 'Champagne', 'FR'),
  ('Bollinger', 'maison_champagne', 'Champagne', 'FR'),
  ('Taittinger', 'maison_champagne', 'Champagne', 'FR'),
  ('Pol Roger', 'maison_champagne', 'Champagne', 'FR'),
  ('Perrier-Jouët', 'maison_champagne', 'Champagne', 'FR'),
  ('Laurent-Perrier', 'maison_champagne', 'Champagne', 'FR'),
  ('Veuve Clicquot Ponsardin', 'maison_champagne', 'Champagne', 'FR'),
  ('Ruinart', 'maison_champagne', 'Champagne', 'FR'),
  ('Philipponnat', 'maison_champagne', 'Champagne', 'FR'),
  ('Billecart-Salmon', 'maison_champagne', 'Champagne', 'FR'),
  ('Charles Heidsieck', 'maison_champagne', 'Champagne', 'FR'),
  ('Jacques Selosse', 'maison_champagne', 'Champagne', 'FR'),
  -- Rhône
  ('E. Guigal', 'negociant', 'Rhone', 'FR'),
  ('Paul Jaboulet Aîné', 'negociant', 'Rhone', 'FR'),
  ('M. Chapoutier', 'negociant', 'Rhone', 'FR'),
  ('Domaine Jean-Louis Chave', 'domaine', 'Rhone', 'FR'),
  ('Château Rayas', 'chateau', 'Rhone', 'FR'),
  ('Château de Beaucastel', 'chateau', 'Rhone', 'FR'),
  ('Domaine Henri Bonneau', 'domaine', 'Rhone', 'FR'),
  ('Domaine Auguste Clape', 'domaine', 'Rhone', 'FR'),
  ('Château-Grillet', 'chateau', 'Rhone', 'FR'),
  -- Loire
  ('Domaine Didier Dagueneau', 'domaine', 'Loire', 'FR'),
  ('Clos Rougeard', 'domaine', 'Loire', 'FR'),
  ('Domaine Huet', 'domaine', 'Loire', 'FR'),
  ('Nicolas Joly', 'domaine', 'Loire', 'FR'),
  -- Alsace
  ('Trimbach', 'negociant', 'Alsace', 'FR'),
  ('Domaine Zind-Humbrecht', 'domaine', 'Alsace', 'FR'),
  ('Domaine Weinbach', 'domaine', 'Alsace', 'FR'),
  -- Languedoc & Provence
  ('Domaine de la Grange des Pères', 'domaine', 'Languedoc', 'FR'),
  ('Château Simone', 'chateau', 'Provence', 'FR'),
  -- États-Unis
  ('Screaming Eagle', 'domaine', 'Autre', 'US'),
  ('Harlan Estate', 'domaine', 'Autre', 'US'),
  ('Opus One', 'domaine', 'Autre', 'US'),
  ('Dominus Estate', 'domaine', 'Autre', 'US'),
  ('Ridge Vineyards', 'domaine', 'Autre', 'US'),
  -- Italie
  ('Tenuta San Guido', 'domaine', 'Autre', 'IT'),
  ('Tenuta dell''Ornellaia', 'domaine', 'Autre', 'IT'),
  ('Marchesi Antinori', 'negociant', 'Autre', 'IT'),
  ('Giacomo Conterno', 'domaine', 'Autre', 'IT'),
  ('Gaja', 'domaine', 'Autre', 'IT'),
  ('Biondi-Santi', 'domaine', 'Autre', 'IT'),
  -- Espagne
  ('Vega Sicilia', 'domaine', 'Autre', 'ES'),
  ('Dominio de Pingus', 'domaine', 'Autre', 'ES'),
  -- Australie, Allemagne, Chili
  ('Penfolds', 'negociant', 'Autre', 'AU'),
  ('Henschke', 'domaine', 'Autre', 'AU'),
  ('Torbreck', 'domaine', 'Autre', 'AU'),
  ('Egon Müller', 'domaine', 'Autre', 'DE'),
  ('Viña Almaviva', 'domaine', 'Autre', 'CL')
) as v(name, kind, region, country)
on conflict do nothing;

-- ─── Vins (cuvées) ──────────────────────────────────────────────────────────
-- `aliases` : libellés usuels des catalogues de ventes, utilisés par
-- l'appariement exact du pipeline d'ingestion (wines.metadata.aliases).

insert into public.wines (producer_id, appellation_id, name, slug, wine_type, region, country, classification, metadata)
select p.id, a.id, v.name, public.slugify(v.name), v.wine_type::public.wine_type, v.region::public.wine_region,
       v.country, v.classification, jsonb_build_object('aliases', v.aliases, 'source', 'seed-referentiel')
from (values
  -- Bordeaux, rive gauche
  ('Château Lafite Rothschild', 'Château Lafite Rothschild', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé en 1855', array['Lafite Rothschild', 'Château Lafite']),
  ('Château Lafite Rothschild', 'Carruades de Lafite', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', null, array['Carruades de Lafite Rothschild']),
  ('Château Latour', 'Château Latour', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé en 1855', array['Latour']),
  ('Château Latour', 'Les Forts de Latour', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', null, array[]::text[]),
  ('Château Mouton Rothschild', 'Château Mouton Rothschild', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé en 1855 (promu en 1973)', array['Mouton Rothschild']),
  ('Château Mouton Rothschild', 'Le Petit Mouton de Mouton Rothschild', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', null, array['Le Petit Mouton']),
  ('Château Margaux', 'Château Margaux', 'Margaux', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé en 1855', array[]::text[]),
  ('Château Margaux', 'Pavillon Rouge du Château Margaux', 'Margaux', 'vin_rouge', 'Bordeaux', 'FR', null, array['Pavillon Rouge']),
  ('Château Haut-Brion', 'Château Haut-Brion', 'Pessac-Léognan', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé en 1855', array['Haut-Brion']),
  ('Château La Mission Haut-Brion', 'Château La Mission Haut-Brion', 'Pessac-Léognan', 'vin_rouge', 'Bordeaux', 'FR', 'Cru Classé de Graves', array['La Mission Haut-Brion']),
  ('Château Smith Haut Lafitte', 'Château Smith Haut Lafitte', 'Pessac-Léognan', 'vin_rouge', 'Bordeaux', 'FR', 'Cru Classé de Graves', array[]::text[]),
  ('Château Léoville Las Cases', 'Château Léoville Las Cases', 'Saint-Julien', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Léoville Las Cases', 'Léoville-Las Cases']),
  ('Château Ducru-Beaucaillou', 'Château Ducru-Beaucaillou', 'Saint-Julien', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Ducru-Beaucaillou']),
  ('Château Léoville Barton', 'Château Léoville Barton', 'Saint-Julien', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Léoville Barton']),
  ('Château Pichon Longueville Comtesse de Lalande', 'Château Pichon Longueville Comtesse de Lalande', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Pichon Comtesse', 'Pichon Lalande']),
  ('Château Pichon Baron', 'Château Pichon Baron', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Pichon Longueville Baron', 'Château Pichon-Longueville Baron']),
  ('Château Cos d''Estournel', 'Château Cos d''Estournel', 'Saint-Estèphe', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array['Cos d''Estournel']),
  ('Château Montrose', 'Château Montrose', 'Saint-Estèphe', 'vin_rouge', 'Bordeaux', 'FR', 'Deuxième Grand Cru Classé en 1855', array[]::text[]),
  ('Château Palmer', 'Château Palmer', 'Margaux', 'vin_rouge', 'Bordeaux', 'FR', 'Troisième Grand Cru Classé en 1855', array[]::text[]),
  ('Château Lynch-Bages', 'Château Lynch-Bages', 'Pauillac', 'vin_rouge', 'Bordeaux', 'FR', 'Cinquième Grand Cru Classé en 1855', array['Lynch Bages']),
  ('Château d''Yquem', 'Château d''Yquem', 'Sauternes', 'vin_liquoreux', 'Bordeaux', 'FR', 'Premier Cru Supérieur en 1855', array['Yquem', 'd''Yquem']),
  ('Château Climens', 'Château Climens', 'Barsac', 'vin_liquoreux', 'Bordeaux', 'FR', 'Premier Cru Classé en 1855', array[]::text[]),
  -- Bordeaux, rive droite
  ('Petrus', 'Petrus', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array['Pétrus', 'Château Petrus', 'Château Pétrus']),
  ('Château Lafleur', 'Château Lafleur', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array[]::text[]),
  ('Le Pin', 'Le Pin', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array['Château Le Pin']),
  ('Château Trotanoy', 'Château Trotanoy', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array['Trotanoy']),
  ('Vieux Château Certan', 'Vieux Château Certan', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array['VCC']),
  ('Château La Conseillante', 'Château La Conseillante', 'Pomerol', 'vin_rouge', 'Bordeaux', 'FR', null, array['La Conseillante']),
  ('Château Cheval Blanc', 'Château Cheval Blanc', 'Saint-Émilion Grand Cru', 'vin_rouge', 'Bordeaux', 'FR', null, array['Cheval Blanc']),
  ('Château Ausone', 'Château Ausone', 'Saint-Émilion Grand Cru', 'vin_rouge', 'Bordeaux', 'FR', null, array['Ausone']),
  ('Château Figeac', 'Château Figeac', 'Saint-Émilion Grand Cru', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé A (classement 2022)', array['Figeac']),
  ('Château Pavie', 'Château Pavie', 'Saint-Émilion Grand Cru', 'vin_rouge', 'Bordeaux', 'FR', 'Premier Grand Cru Classé A (classement 2022)', array[]::text[]),
  ('Château Angélus', 'Château Angélus', 'Saint-Émilion Grand Cru', 'vin_rouge', 'Bordeaux', 'FR', null, array['Angélus']),
  -- Bourgogne
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Romanée-Conti', 'Romanée-Conti', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Romanée-Conti', 'DRC Romanée-Conti']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti La Tâche', 'La Tâche', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['La Tâche', 'DRC La Tâche']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Richebourg', 'Richebourg', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['DRC Richebourg']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Romanée-Saint-Vivant', 'Romanée-Saint-Vivant', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['DRC Romanée-Saint-Vivant']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Grands-Échezeaux', 'Grands-Échezeaux', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['DRC Grands-Échezeaux']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Échezeaux', 'Échezeaux', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['DRC Échezeaux']),
  ('Domaine de la Romanée-Conti', 'Domaine de la Romanée-Conti Montrachet', 'Montrachet', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['DRC Montrachet']),
  ('Domaine Leroy', 'Domaine Leroy Chambertin', 'Chambertin', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array[]::text[]),
  ('Domaine Leroy', 'Domaine Leroy Musigny', 'Musigny', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array[]::text[]),
  ('Domaine Armand Rousseau', 'Domaine Armand Rousseau Chambertin', 'Chambertin', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Armand Rousseau Chambertin']),
  ('Domaine Armand Rousseau', 'Domaine Armand Rousseau Chambertin-Clos de Bèze', 'Chambertin-Clos de Bèze', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Armand Rousseau Clos de Bèze']),
  ('Domaine Armand Rousseau', 'Domaine Armand Rousseau Gevrey-Chambertin Premier Cru Clos Saint-Jacques', 'Gevrey-Chambertin', 'vin_rouge', 'Bourgogne', 'FR', 'Premier Cru', array['Armand Rousseau Clos Saint-Jacques']),
  ('Domaine Comte Georges de Vogüé', 'Domaine Comte Georges de Vogüé Musigny Vieilles Vignes', 'Musigny', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['de Vogüé Musigny']),
  ('Domaine Comte Georges de Vogüé', 'Domaine Comte Georges de Vogüé Bonnes-Mares', 'Bonnes-Mares', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['de Vogüé Bonnes-Mares']),
  ('Domaine Georges Roumier', 'Domaine Georges Roumier Bonnes-Mares', 'Bonnes-Mares', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Roumier Bonnes-Mares']),
  ('Domaine Georges Roumier', 'Domaine Georges Roumier Chambolle-Musigny Premier Cru Les Amoureuses', 'Chambolle-Musigny', 'vin_rouge', 'Bourgogne', 'FR', 'Premier Cru', array['Roumier Les Amoureuses']),
  ('Domaine Méo-Camuzet', 'Domaine Méo-Camuzet Richebourg', 'Richebourg', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Méo-Camuzet Richebourg']),
  ('Domaine Emmanuel Rouget', 'Domaine Emmanuel Rouget Vosne-Romanée Premier Cru Cros Parantoux', 'Vosne-Romanée', 'vin_rouge', 'Bourgogne', 'FR', 'Premier Cru', array['Emmanuel Rouget Cros Parantoux']),
  ('Domaine Anne Gros', 'Domaine Anne Gros Richebourg', 'Richebourg', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Anne Gros Richebourg']),
  ('Domaine Sylvain Cathiard', 'Domaine Sylvain Cathiard Vosne-Romanée Premier Cru Aux Malconsorts', 'Vosne-Romanée', 'vin_rouge', 'Bourgogne', 'FR', 'Premier Cru', array['Cathiard Malconsorts']),
  ('Domaine Jacques-Frédéric Mugnier', 'Domaine Jacques-Frédéric Mugnier Musigny', 'Musigny', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Mugnier Musigny']),
  ('Domaine du Clos de Tart', 'Clos de Tart', 'Clos de Tart', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru (monopole)', array['Domaine du Clos de Tart']),
  ('Domaine des Lambrays', 'Clos des Lambrays', 'Clos des Lambrays', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Domaine des Lambrays Clos des Lambrays']),
  ('Domaine Ponsot', 'Domaine Ponsot Clos de la Roche Vieilles Vignes', 'Clos de la Roche', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Ponsot Clos de la Roche']),
  ('Domaine Dujac', 'Domaine Dujac Clos de la Roche', 'Clos de la Roche', 'vin_rouge', 'Bourgogne', 'FR', 'Grand Cru', array['Dujac Clos de la Roche']),
  ('Domaine Bonneau du Martray', 'Domaine Bonneau du Martray Corton-Charlemagne', 'Corton-Charlemagne', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Bonneau du Martray Corton-Charlemagne']),
  ('Domaine Coche-Dury', 'Domaine Coche-Dury Corton-Charlemagne', 'Corton-Charlemagne', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Coche-Dury Corton-Charlemagne']),
  ('Domaine Coche-Dury', 'Domaine Coche-Dury Meursault', 'Meursault', 'vin_blanc', 'Bourgogne', 'FR', null, array['Coche-Dury Meursault']),
  ('Domaine des Comtes Lafon', 'Domaine des Comtes Lafon Montrachet', 'Montrachet', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Comtes Lafon Montrachet']),
  ('Domaine des Comtes Lafon', 'Domaine des Comtes Lafon Meursault Premier Cru Les Perrières', 'Meursault', 'vin_blanc', 'Bourgogne', 'FR', 'Premier Cru', array['Comtes Lafon Meursault Perrières']),
  ('Domaine Leflaive', 'Domaine Leflaive Chevalier-Montrachet', 'Chevalier-Montrachet', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Leflaive Chevalier-Montrachet']),
  ('Domaine Leflaive', 'Domaine Leflaive Bâtard-Montrachet', 'Bâtard-Montrachet', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Leflaive Bâtard-Montrachet']),
  ('Domaine Ramonet', 'Domaine Ramonet Montrachet', 'Montrachet', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Ramonet Montrachet']),
  ('Domaine François Raveneau', 'Domaine François Raveneau Chablis Grand Cru Les Clos', 'Chablis Grand Cru', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Raveneau Les Clos']),
  ('Domaine Vincent Dauvissat', 'Domaine Vincent Dauvissat Chablis Grand Cru Les Clos', 'Chablis Grand Cru', 'vin_blanc', 'Bourgogne', 'FR', 'Grand Cru', array['Dauvissat Les Clos']),
  -- Champagne
  ('Krug', 'Krug Grande Cuvée', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Krug Grande Cuvee']),
  ('Krug', 'Krug Vintage', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Krug Millésimé']),
  ('Krug', 'Krug Clos du Mesnil', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array[]::text[]),
  ('Moët & Chandon', 'Dom Pérignon', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Dom Perignon', 'Moët & Chandon Dom Pérignon']),
  ('Moët & Chandon', 'Dom Pérignon Rosé', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Dom Perignon Rose']),
  ('Moët & Chandon', 'Dom Pérignon P2', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Dom Perignon P2']),
  ('Louis Roederer', 'Louis Roederer Cristal', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Cristal', 'Roederer Cristal']),
  ('Louis Roederer', 'Louis Roederer Cristal Rosé', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Cristal Rosé']),
  ('Salon', 'Salon Blanc de Blancs Le Mesnil', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Salon Le Mesnil', 'Champagne Salon']),
  ('Bollinger', 'Bollinger La Grande Année', 'Champagne', 'champagne', 'Champagne', 'FR', null, array[]::text[]),
  ('Bollinger', 'Bollinger R.D.', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Bollinger RD']),
  ('Taittinger', 'Taittinger Comtes de Champagne Blanc de Blancs', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Comtes de Champagne']),
  ('Pol Roger', 'Pol Roger Cuvée Sir Winston Churchill', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Sir Winston Churchill']),
  ('Perrier-Jouët', 'Perrier-Jouët Belle Époque', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Belle Epoque']),
  ('Laurent-Perrier', 'Laurent-Perrier Grand Siècle', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Grand Siècle']),
  ('Veuve Clicquot Ponsardin', 'Veuve Clicquot La Grande Dame', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['La Grande Dame']),
  ('Ruinart', 'Dom Ruinart Blanc de Blancs', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Dom Ruinart']),
  ('Philipponnat', 'Philipponnat Clos des Goisses', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Clos des Goisses']),
  ('Billecart-Salmon', 'Billecart-Salmon Cuvée Nicolas François', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Cuvée Nicolas François Billecart']),
  ('Billecart-Salmon', 'Billecart-Salmon Clos Saint-Hilaire', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array[]::text[]),
  ('Charles Heidsieck', 'Charles Heidsieck Blanc des Millénaires', 'Champagne', 'champagne', 'Champagne', 'FR', 'Cuvée de prestige', array['Blanc des Millénaires']),
  ('Jacques Selosse', 'Jacques Selosse Substance', 'Champagne', 'champagne', 'Champagne', 'FR', null, array['Selosse Substance']),
  -- Rhône
  ('E. Guigal', 'Guigal Côte-Rôtie La Mouline', 'Côte-Rôtie', 'vin_rouge', 'Rhone', 'FR', null, array['Guigal La Mouline', 'La Mouline']),
  ('E. Guigal', 'Guigal Côte-Rôtie La Landonne', 'Côte-Rôtie', 'vin_rouge', 'Rhone', 'FR', null, array['Guigal La Landonne', 'La Landonne']),
  ('E. Guigal', 'Guigal Côte-Rôtie La Turque', 'Côte-Rôtie', 'vin_rouge', 'Rhone', 'FR', null, array['Guigal La Turque', 'La Turque']),
  ('E. Guigal', 'Guigal Ermitage Ex-Voto', 'Hermitage', 'vin_rouge', 'Rhone', 'FR', null, array['Guigal Ex-Voto']),
  ('Paul Jaboulet Aîné', 'Paul Jaboulet Aîné Hermitage La Chapelle', 'Hermitage', 'vin_rouge', 'Rhone', 'FR', null, array['Hermitage La Chapelle', 'Jaboulet La Chapelle']),
  ('M. Chapoutier', 'M. Chapoutier Ermitage Le Pavillon', 'Hermitage', 'vin_rouge', 'Rhone', 'FR', null, array['Chapoutier Le Pavillon']),
  ('Domaine Jean-Louis Chave', 'Domaine Jean-Louis Chave Hermitage', 'Hermitage', 'vin_rouge', 'Rhone', 'FR', null, array['Chave Hermitage']),
  ('Château Rayas', 'Château Rayas Châteauneuf-du-Pape', 'Châteauneuf-du-Pape', 'vin_rouge', 'Rhone', 'FR', null, array['Rayas']),
  ('Château de Beaucastel', 'Château de Beaucastel Hommage à Jacques Perrin', 'Châteauneuf-du-Pape', 'vin_rouge', 'Rhone', 'FR', null, array['Hommage à Jacques Perrin']),
  ('Domaine Henri Bonneau', 'Henri Bonneau Châteauneuf-du-Pape Réserve des Célestins', 'Châteauneuf-du-Pape', 'vin_rouge', 'Rhone', 'FR', null, array['Réserve des Célestins']),
  ('Domaine Auguste Clape', 'Domaine Auguste Clape Cornas', 'Cornas', 'vin_rouge', 'Rhone', 'FR', null, array['Clape Cornas']),
  ('Château-Grillet', 'Château-Grillet', 'Château-Grillet', 'vin_blanc', 'Rhone', 'FR', null, array['Chateau Grillet']),
  -- Loire
  ('Domaine Didier Dagueneau', 'Didier Dagueneau Pouilly-Fumé Silex', 'Pouilly-Fumé', 'vin_blanc', 'Loire', 'FR', null, array['Dagueneau Silex']),
  ('Clos Rougeard', 'Clos Rougeard Les Poyeux', 'Saumur-Champigny', 'vin_rouge', 'Loire', 'FR', null, array[]::text[]),
  ('Domaine Huet', 'Domaine Huet Vouvray Cuvée Constance', 'Vouvray', 'vin_liquoreux', 'Loire', 'FR', null, array['Huet Cuvée Constance']),
  ('Nicolas Joly', 'Nicolas Joly Clos de la Coulée de Serrant', 'Coulée de Serrant', 'vin_blanc', 'Loire', 'FR', null, array['Coulée de Serrant']),
  -- Alsace
  ('Trimbach', 'Trimbach Riesling Clos Sainte Hune', 'Alsace', 'vin_blanc', 'Alsace', 'FR', null, array['Clos Sainte Hune']),
  ('Domaine Zind-Humbrecht', 'Zind-Humbrecht Riesling Rangen de Thann Clos Saint Urbain', 'Alsace Grand Cru', 'vin_blanc', 'Alsace', 'FR', 'Grand Cru', array[]::text[]),
  ('Domaine Weinbach', 'Domaine Weinbach Riesling Schlossberg Cuvée Sainte Catherine', 'Alsace Grand Cru', 'vin_blanc', 'Alsace', 'FR', 'Grand Cru', array[]::text[]),
  -- Languedoc & Provence
  ('Domaine de la Grange des Pères', 'Domaine de la Grange des Pères Rouge', 'Pays d''Hérault', 'vin_rouge', 'Languedoc', 'FR', null, array['Grange des Pères']),
  ('Château Simone', 'Château Simone Palette Rouge', 'Palette', 'vin_rouge', 'Provence', 'FR', null, array[]::text[]),
  -- États-Unis
  ('Screaming Eagle', 'Screaming Eagle Cabernet Sauvignon', 'Oakville', 'vin_rouge', 'Autre', 'US', null, array['Screaming Eagle']),
  ('Harlan Estate', 'Harlan Estate', 'Napa Valley', 'vin_rouge', 'Autre', 'US', null, array[]::text[]),
  ('Opus One', 'Opus One', 'Oakville', 'vin_rouge', 'Autre', 'US', null, array[]::text[]),
  ('Dominus Estate', 'Dominus', 'Napa Valley', 'vin_rouge', 'Autre', 'US', null, array['Dominus Estate']),
  ('Ridge Vineyards', 'Ridge Monte Bello', 'Santa Cruz Mountains', 'vin_rouge', 'Autre', 'US', null, array['Ridge Vineyards Monte Bello']),
  -- Italie
  ('Tenuta San Guido', 'Sassicaia', 'Bolgheri Sassicaia', 'vin_rouge', 'Autre', 'IT', null, array['Tenuta San Guido Sassicaia']),
  ('Tenuta dell''Ornellaia', 'Ornellaia', 'Bolgheri Superiore', 'vin_rouge', 'Autre', 'IT', null, array['Tenuta dell''Ornellaia Ornellaia']),
  ('Tenuta dell''Ornellaia', 'Masseto', 'Toscana', 'vin_rouge', 'Autre', 'IT', null, array[]::text[]),
  ('Marchesi Antinori', 'Antinori Tignanello', 'Toscana', 'vin_rouge', 'Autre', 'IT', null, array['Tignanello']),
  ('Marchesi Antinori', 'Antinori Solaia', 'Toscana', 'vin_rouge', 'Autre', 'IT', null, array['Solaia']),
  ('Giacomo Conterno', 'Giacomo Conterno Barolo Monfortino Riserva', 'Barolo', 'vin_rouge', 'Autre', 'IT', null, array['Monfortino']),
  ('Gaja', 'Gaja Barbaresco', 'Barbaresco', 'vin_rouge', 'Autre', 'IT', null, array[]::text[]),
  ('Biondi-Santi', 'Biondi-Santi Brunello di Montalcino', 'Brunello di Montalcino', 'vin_rouge', 'Autre', 'IT', null, array[]::text[]),
  -- Espagne
  ('Vega Sicilia', 'Vega Sicilia Único', 'Ribera del Duero', 'vin_rouge', 'Autre', 'ES', null, array['Vega Sicilia Unico', 'Unico']),
  ('Dominio de Pingus', 'Pingus', 'Ribera del Duero', 'vin_rouge', 'Autre', 'ES', null, array['Dominio de Pingus']),
  -- Australie, Allemagne, Chili
  ('Penfolds', 'Penfolds Grange', 'South Australia', 'vin_rouge', 'Autre', 'AU', null, array['Grange']),
  ('Henschke', 'Henschke Hill of Grace', 'Eden Valley', 'vin_rouge', 'Autre', 'AU', null, array['Hill of Grace']),
  ('Torbreck', 'Torbreck RunRig', 'Barossa Valley', 'vin_rouge', 'Autre', 'AU', null, array['RunRig']),
  ('Egon Müller', 'Egon Müller Scharzhofberger Riesling Spätlese', 'Mosel', 'vin_blanc', 'Autre', 'DE', null, array[]::text[]),
  ('Viña Almaviva', 'Almaviva', 'Puente Alto', 'vin_rouge', 'Autre', 'CL', null, array[]::text[])
) as v(producer, name, appellation, wine_type, region, country, classification, aliases)
join public.producers p on p.slug = public.slugify(v.producer)
left join public.appellations a on a.slug = public.slugify(v.appellation)
on conflict do nothing;
