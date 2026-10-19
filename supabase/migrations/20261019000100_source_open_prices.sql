-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — source Open Prices (Open Food Facts)
--
-- Prix relevés en rayon et sur tickets de caisse par les contributeurs
-- d'Open Food Facts (https://prices.openfoodfacts.org) : API publique sans
-- clé, base sous licence ODbL. Ingérés en `prix_marchand` (contexte
-- marchand), jamais comptés comme des ventes conclues. Vins et champagnes
-- uniquement, ≥ 50 € l'équivalent 75 cl (voir docs/market-data.md).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

insert into public.market_sources (id, name, kind, access, homepage, required_env, produces, license_note, sync_interval_minutes) values
  ('open-prices', 'Open Prices (Open Food Facts)', 'agregateur_prix', 'public', 'https://prices.openfoodfacts.org', '{}', '{prix_marchand}',
   'Prix relevés en rayon et sur tickets par les contributeurs (base ODbL, API publique sans clé) : contexte marchand, jamais une vente conclue.', 720)
on conflict (id) do update set
  name = excluded.name, kind = excluded.kind, access = excluded.access, homepage = excluded.homepage,
  required_env = excluded.required_env, produces = excluded.produces, license_note = excluded.license_note;
