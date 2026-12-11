-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — la boutique en trois langues.
-- ---------------------------------------------------------
-- `shop_items.name` / `description` étaient monolingues (français sans accents par
-- endroits). La migration 20261211100000 ajoute les colonnes anglaises et arabes et
-- remplit les 19 articles semés. Ce test tient :
--   1. les colonnes existent et sont lisibles par un élève connecté ;
--   2. ⭐ AUCUN article actif n'est sans traduction — un article ajouté par une
--      migration future doit arriver avec ses trois langues, ou ce test le dit ;
--   3. la typographie des données (le gate des catalogues ne voit pas la base) :
--      pas de « x2 » latin, pas de lettre latine dans un nom arabe (hors « XP »),
--      pas de guillemet français sans insécable.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

SELECT has_column('public', 'shop_items', 'name_en', 'shop_items.name_en existe');
SELECT has_column('public', 'shop_items', 'name_ar', 'shop_items.name_ar existe');
SELECT has_column('public', 'shop_items', 'description_en', 'shop_items.description_en existe');
SELECT has_column('public', 'shop_items', 'description_ar', 'shop_items.description_ar existe');

SELECT ok(
  has_column_privilege('authenticated', 'public.shop_items', 'name_ar', 'SELECT')
    AND has_column_privilege('authenticated', 'public.shop_items', 'description_en', 'SELECT'),
  'un élève connecté lit les colonnes traduites'
);

SELECT is(
  (SELECT count(*)::int FROM public.shop_items
    WHERE is_active
      AND (coalesce(btrim(name_en), '') = '' OR coalesce(btrim(name_ar), '') = ''
        OR coalesce(btrim(description_en), '') = '' OR coalesce(btrim(description_ar), '') = '')),
  0,
  '⭐ chaque article actif a son nom et sa description en anglais et en arabe'
);

SELECT is(
  (SELECT count(*)::int FROM public.shop_items
    WHERE name ~ ' x[0-9]' OR name_en ~ ' x[0-9]' OR name_ar ~ ' x[0-9]'),
  0,
  'un multiplicateur s''écrit « × », jamais « x »'
);

SELECT is(
  (SELECT count(*)::int FROM public.shop_items
    WHERE replace(coalesce(name_ar, '') || coalesce(description_ar, ''), 'XP', '') ~ '[A-Za-z]'),
  0,
  'aucune lettre latine dans un texte arabe (hors « XP »)'
);

SELECT is(
  (SELECT count(*)::int FROM public.shop_items
    WHERE coalesce(name, '') || coalesce(description, '') ~ '(« | »)'),
  0,
  'le français met une espace insécable à l''intérieur des guillemets'
);

SELECT * FROM finish();
ROLLBACK;
