-- =========================================================
-- GARDE D'EXERCICE (20261129100000) — les sorties de fenêtre sont comptées au serveur.
-- ---------------------------------------------------------
-- Le geste visé : copier l'énoncé dans un assistant IA, ou ouvrir une autre
-- fenêtre pour y chercher la réponse, puis revenir la saisir. Le lecteur déclare
-- chaque sortie à son retour ; ce fichier prouve, contre le vrai SQL, que :
--
--   1. une partie neuve part de zéro ;
--   2. une sortie déclarée est comptée, et sa durée bornée à l'horloge du serveur ;
--   3. sous le seuil (2 sorties), la partie réussie garde ses récompenses ;
--   4. au seuil (3 sorties), elle n'en rapporte plus — le score, lui, ne bouge pas ;
--   5. les portes : propriétaire seul, partie ouverte seule, aucune écriture
--      directe du client, rien sans compte.
--
-- Espace de noms des fixtures : préfixe `9a7de0…`, réservé à cette suite.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(20);

-- ---------------------------------------------------------
-- Décor : un thème isolé (aucun parcours → accès libre), une matière sans
-- classe (aucune porte de quiz), une mission de 4 questions (bonne réponse 'a').
-- ---------------------------------------------------------
INSERT INTO public.themes (id, name_fr, icon, color_token, has_grades, display_order)
VALUES ('guard-theme', 'Guard Test', 'Brain', 'subject-math', false, 999);

INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, theme_id)
VALUES ('guard-subj', 'Guard Subject', 'Esprit', 'subject-math', 'Brain', 'guard-theme');

INSERT INTO public.chapters (id, subject_id, title)
VALUES ('9a7de001-0000-0000-0000-000000000001', 'guard-subj', 'Guard Chapter');

INSERT INTO public.exercises (id, chapter_id, subject_id, title, xp_reward, reward_coins, mode)
VALUES ('9a7de002-0000-0000-0000-000000000001', '9a7de001-0000-0000-0000-000000000001',
        'guard-subj', 'Guard Mission', 100, 20, 'practice');

INSERT INTO public.questions (id, exercise_id, prompt, options, correct_option, display_order)
SELECT
  ('9a7de003-0000-0000-0000-00000000000' || g)::uuid,
  '9a7de002-0000-0000-0000-000000000001',
  'Q' || g,
  '[{"id":"a","text":"right"},{"id":"b","text":"wrong"},{"id":"c","text":"x"},{"id":"d","text":"y"}]'::jsonb,
  'a',
  g
FROM generate_series(1, 4) AS g;

INSERT INTO auth.users (id, email) VALUES
  ('9a7de004-0000-0000-0000-000000000001', 'guard-a@test.local'),
  ('9a7de004-0000-0000-0000-000000000002', 'guard-b@test.local');

-- =========================================================
-- ÉLÈVE A — deux sorties : sous le seuil, la récompense tient.
-- =========================================================
SET LOCAL "request.jwt.claims" = '{"sub":"9a7de004-0000-0000-0000-000000000001","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT set_config('test.a1', (
  SELECT s.session_id::text
    FROM public.start_exercise_session('9a7de002-0000-0000-0000-000000000001') s
), true);

SELECT results_eq(
  $$ SELECT focus_losses, away_seconds FROM public.exercise_sessions
      WHERE id = current_setting('test.a1')::uuid $$,
  $$ VALUES (0, 0) $$,
  '1. une partie neuve part de zéro sortie, zéro seconde'
);

-- Première sortie, déclarée « une heure » sur une partie ouverte à l'instant :
-- la durée est bornée au temps réellement écoulé (quelques secondes au plus).
SELECT is(
  (SELECT d.focus_losses FROM public.record_session_departure(current_setting('test.a1')::uuid, 3600) d),
  1,
  '2. une sortie déclarée est comptée'
);

SELECT cmp_ok(
  (SELECT away_seconds FROM public.exercise_sessions WHERE id = current_setting('test.a1')::uuid),
  '<=', 5,
  '2. une durée déclarée plus longue que la partie est bornée à l''horloge du serveur'
);

-- Les portes, côté élève : aucune écriture directe sur la table.
SELECT throws_ok(
  $$ UPDATE public.exercise_sessions SET focus_losses = 0
      WHERE id = current_setting('test.a1')::uuid $$,
  '42501', NULL,
  '5. le client ne peut pas remettre son compteur à zéro'
);

-- Deux minutes passent (on vieillit la partie en superuser) : la suite n'est
-- plus « trop rapide », et une sortie de 30 s tient dans le temps écoulé.
RESET ROLE;
UPDATE public.exercise_sessions
   SET started_at = clock_timestamp() - INTERVAL '2 minutes', away_seconds = 0
 WHERE id = current_setting('test.a1')::uuid;
SET LOCAL ROLE authenticated;

SELECT results_eq(
  $$ SELECT d.focus_losses, d.away_seconds
       FROM public.record_session_departure(current_setting('test.a1')::uuid, 30) d $$,
  $$ VALUES (2, 30) $$,
  '2. une sortie plausible est comptée avec sa durée'
);

-- Le total cumulé est celui des sorties comptées, pas celui des durées déclarées.
SELECT is(
  (SELECT away_seconds FROM public.exercise_sessions WHERE id = current_setting('test.a1')::uuid),
  30,
  '2. le total de secondes est celui des sorties comptées'
);

SELECT set_config('test.submit_a', (
  SELECT public.submit_exercise_attempt(
    current_setting('test.a1')::uuid,
    '9a7de002-0000-0000-0000-000000000001',
    '[{"questionId":"9a7de003-0000-0000-0000-000000000001","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000002","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000003","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000004","choice":"a"}]'::jsonb
  )::text
), true);

SELECT is(
  (current_setting('test.submit_a')::jsonb ->> 'leftWindow')::boolean,
  false,
  '3. deux sorties : la partie n''est pas sanctionnée'
);

SELECT is(
  (current_setting('test.submit_a')::jsonb ->> 'focusLosses')::int,
  2,
  '3. le résultat dit combien de sorties ont été comptées'
);

SELECT cmp_ok(
  (current_setting('test.submit_a')::jsonb ->> 'xpEarned')::int,
  '>', 0,
  '3. sous le seuil, la partie réussie rapporte ses XP'
);

-- Une partie RENDUE n'accepte plus de sortie : aucune ligne, rien d'écrit.
SELECT is_empty(
  $$ SELECT * FROM public.record_session_departure(current_setting('test.a1')::uuid, 10) $$,
  '5. une partie rendue ne compte plus de sortie'
);

SELECT is(
  (SELECT focus_losses FROM public.exercise_sessions WHERE id = current_setting('test.a1')::uuid),
  2,
  '5. le compteur d''une partie rendue est figé'
);

-- =========================================================
-- ÉLÈVE B — trois sorties : la partie réussie ne rapporte plus rien.
-- =========================================================
RESET ROLE;
SET LOCAL "request.jwt.claims" = '{"sub":"9a7de004-0000-0000-0000-000000000002","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT set_config('test.b1', (
  SELECT s.session_id::text
    FROM public.start_exercise_session('9a7de002-0000-0000-0000-000000000001') s
), true);

-- B ne peut pas déclarer une sortie sur la partie de A… ni A sur celle de B.
SELECT is_empty(
  $$ SELECT * FROM public.record_session_departure(current_setting('test.a1')::uuid, 10) $$,
  '5. la partie d''un autre élève est hors de portée'
);

RESET ROLE;
UPDATE public.exercise_sessions
   SET started_at = clock_timestamp() - INTERVAL '2 minutes'
 WHERE id = current_setting('test.b1')::uuid;
SET LOCAL ROLE authenticated;

SELECT public.record_session_departure(current_setting('test.b1')::uuid, 10);
SELECT public.record_session_departure(current_setting('test.b1')::uuid, NULL);

SELECT results_eq(
  $$ SELECT d.focus_losses, d.away_seconds
       FROM public.record_session_departure(current_setting('test.b1')::uuid, -40) d $$,
  $$ VALUES (3, 10) $$,
  '2. une durée absente ou négative vaut zéro seconde, la sortie reste comptée'
);

SELECT set_config('test.submit_b', (
  SELECT public.submit_exercise_attempt(
    current_setting('test.b1')::uuid,
    '9a7de002-0000-0000-0000-000000000001',
    '[{"questionId":"9a7de003-0000-0000-0000-000000000001","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000002","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000003","choice":"a"},
      {"questionId":"9a7de003-0000-0000-0000-000000000004","choice":"a"}]'::jsonb
  )::text
), true);

SELECT is(
  (current_setting('test.submit_b')::jsonb ->> 'leftWindow')::boolean,
  true,
  '4. trois sorties : la partie est marquée'
);

SELECT is(
  (current_setting('test.submit_b')::jsonb ->> 'xpEarned')::int,
  0,
  '4. au seuil, la partie ne rapporte aucune XP'
);

SELECT is(
  (current_setting('test.submit_b')::jsonb ->> 'coinsEarned')::int,
  0,
  '4. … ni aucune pièce'
);

SELECT is(
  (current_setting('test.submit_b')::jsonb ->> 'scorePct')::numeric,
  100::numeric,
  '4. le score, lui, reste celui des réponses'
);

SELECT is(
  (current_setting('test.submit_b')::jsonb ->> 'tooFast')::boolean,
  false,
  '4. la sanction ne se confond pas avec « trop rapide »'
);

-- =========================================================
-- Les portes de la RPC.
-- =========================================================
RESET ROLE;

SELECT ok(
  has_function_privilege('authenticated', 'public.record_session_departure(uuid, int)', 'EXECUTE'),
  '5. un élève connecté peut déclarer ses sorties'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.record_session_departure(uuid, int)', 'EXECUTE'),
  '5. rien n''est déclarable sans compte'
);

SELECT * FROM finish();
ROLLBACK;
