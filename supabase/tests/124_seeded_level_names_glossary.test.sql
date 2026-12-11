-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — noms de niveaux semés selon le glossaire.
-- ---------------------------------------------------------
-- La migration 20261211110000 réécrit les noms de parcours et de classes. Les gardes
-- du gate ne lisent que les catalogues : ce test tient les DONNÉES aux mêmes règles,
-- pour tout parcours ou classe ajouté plus tard.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(7);

SELECT is(
  (SELECT count(*)::int FROM public.parcours WHERE name_fr ~ '[0-9](ère|ème)\M'),
  0, 'FR : aucun « 1ère » / « 8ème » dans un nom de parcours (glossaire : 1re, 8e)'
);
SELECT is(
  (SELECT count(*)::int FROM public.grades WHERE name_fr ~ '[0-9](ère|ème)\M'),
  0, 'FR : aucun « 1ère » / « 8ème » dans un nom de classe'
);
SELECT is(
  (SELECT count(*)::int FROM public.parcours
    WHERE name_en ~* '(grade|basic education|[0-9](st|nd|rd|th) year)'),
  0, 'EN : ni « grade » ni « 1st year of basic education » (glossaire : Year 1, Year 6 exam)'
);
SELECT is(
  (SELECT count(*)::int FROM public.parcours WHERE name_ar ~ 'البكالوريا'),
  0, 'AR : « الباكالوريا », jamais « البكالوريا »'
);
SELECT is(
  (SELECT name_fr FROM public.parcours WHERE id = 'ecole-1ere-base'), '1re année de base',
  'FR : 1re année de base'
);
SELECT is(
  (SELECT name_en FROM public.parcours WHERE id = 'concours-6eme'), 'Year 6 exam prep',
  'EN : Year 6 exam prep'
);
SELECT is(
  (SELECT name_ar FROM public.parcours WHERE id = 'ib'), 'الباكالوريا الدولية IB',
  'AR : الباكالوريا الدولية IB'
);

SELECT * FROM finish();
ROLLBACK;
