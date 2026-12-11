-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — filtres du rapport parent en trois langues.
-- ---------------------------------------------------------
-- `_student_activity_scopes` rend, pour chaque piste, `labels: {fr, en, ar}` pris du
-- parcours ; `label` (français) reste pour les clients qui ne lisent pas `labels`.
-- Fixtures : préfixe `5d5c…`.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(6);

INSERT INTO auth.users (id, email)
VALUES ('5d5c0000-0000-4000-8000-000000000001', '5d5c-parent-filtres@test.local');

UPDATE public.profiles
   SET current_grade_id = (SELECT grade_id FROM public.parcours WHERE id = 'ecole-1ere-base')
 WHERE id = '5d5c0000-0000-4000-8000-000000000001';

INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, theme_id, grade_id)
VALUES
  ('5d5c-maths-1re', 'Maths 1re', 'logique', 'primary', 'calculator', 'ecole-tn',
   (SELECT grade_id FROM public.parcours WHERE id = 'ecole-1ere-base')),
  ('5d5c-culture', 'Culture', 'culture', 'primary', 'globe', 'culture-generale', NULL);

INSERT INTO public.learning_pulses (user_id, surface, active_seconds, subject_id)
VALUES
  ('5d5c0000-0000-4000-8000-000000000001', 'lesson', 60, '5d5c-maths-1re'),
  ('5d5c0000-0000-4000-8000-000000000001', 'lesson', 60, '5d5c-culture');

CREATE TEMP TABLE scopes AS
SELECT s FROM jsonb_array_elements(
  public._student_activity_scopes('5d5c0000-0000-4000-8000-000000000001')) s;

SELECT is((SELECT count(*)::int FROM scopes), 2, 'deux pistes : la classe et le thème libre');

SELECT is(
  (SELECT s -> 'labels' FROM scopes WHERE s ->> 'kind' = 'grade'),
  (SELECT jsonb_build_object('fr', name_fr, 'en', name_en, 'ar', name_ar)
     FROM public.parcours WHERE id = 'ecole-1ere-base'),
  '⭐ la classe est nommée dans les trois langues, par son parcours'
);
SELECT is(
  (SELECT s -> 'labels' ->> 'ar' FROM scopes WHERE s ->> 'kind' = 'theme'),
  (SELECT name_ar FROM public.parcours WHERE id = 'culture-generale'),
  '⭐ le thème libre est nommé en arabe par son parcours (plus de « Culture générale »)'
);
SELECT is(
  (SELECT s -> 'labels' ->> 'en' FROM scopes WHERE s ->> 'kind' = 'theme'),
  (SELECT name_en FROM public.parcours WHERE id = 'culture-generale'),
  'le thème libre est nommé en anglais'
);
SELECT is(
  (SELECT s ->> 'label' FROM scopes WHERE s ->> 'kind' = 'grade'),
  (SELECT s -> 'labels' ->> 'fr' FROM scopes WHERE s ->> 'kind' = 'grade'),
  '`label` reste le français : un ancien client voit ce qu''il voyait'
);
SELECT ok(
  (SELECT (s ->> 'isCurrent')::boolean FROM scopes WHERE s ->> 'kind' = 'grade'),
  'la classe de l''élève reste marquée courante'
);

SELECT * FROM finish();
ROLLBACK;
