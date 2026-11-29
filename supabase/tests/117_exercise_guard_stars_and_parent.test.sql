-- =========================================================
-- GARDE D'EXERCICE, TROISIÈME TEMPS (20261129130000).
-- ---------------------------------------------------------
-- Ce fichier prouve, contre le vrai SQL, que :
--
--   1. une tentative retient les sorties de fenêtre de sa partie ;
--   2. sous le seuil (2 sorties), la mission réussie compte pour une étoile ;
--   3. au seuil (3 sorties), elle ne compte plus, et aucune étoile n'est inscrite ;
--   4. un quiz de compréhension réussi avec 3 sorties ne franchit pas la porte ;
--      réussi avec 2, il la franchit ;
--   5. le suivi quotidien du parent porte, ligne par ligne, le nombre de sorties.
--
-- Espace de noms des fixtures : préfixe `9a7de1…`, réservé à cette suite.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(11);

-- ---------------------------------------------------------
-- Décor : une matière SCOLAIRE (une classe : le quiz garde le chapitre), un
-- chapitre avec un quiz et une mission ⭐ de 4 questions (bonne réponse 'a').
-- ---------------------------------------------------------
INSERT INTO public.themes (id, name_fr, icon, color_token, has_grades, display_order)
VALUES ('guard3-theme', 'Guard 3', 'Brain', 'subject-math', true, 998);

INSERT INTO public.grades (id, theme_id, slug, name_fr, display_order)
VALUES ('9a7de100-0000-0000-0000-0000000000e9', 'guard3-theme', 'guard3-9', '9ème', 9);

INSERT INTO public.subjects (id, theme_id, grade_id, name_fr, attribute, color_token, icon)
VALUES ('guard3-subj', 'guard3-theme', '9a7de100-0000-0000-0000-0000000000e9',
        'Guard 3 Subject', 'Esprit', 'subject-math', 'Brain');

INSERT INTO public.chapters (id, subject_id, title)
VALUES ('9a7de101-0000-0000-0000-000000000001', 'guard3-subj', 'Guard 3 Chapter');

INSERT INTO public.exercises (id, chapter_id, subject_id, title, xp_reward, reward_coins, mode, source, difficulty, display_order) VALUES
  ('9a7de102-0000-0000-0000-000000000001', '9a7de101-0000-0000-0000-000000000001',
   'guard3-subj', 'Guard 3 Mission', 100, 20, 'practice', 'admin', 1, 1),
  ('9a7de102-0000-0000-0000-000000000009', '9a7de101-0000-0000-0000-000000000001',
   'guard3-subj', 'Guard 3 Quiz', 0, 0, 'quiz', 'admin', 1, 0);

INSERT INTO public.questions (id, exercise_id, prompt, options, correct_option, display_order)
SELECT
  ('9a7de103-0000-0000-0000-00000000000' || g)::uuid,
  '9a7de102-0000-0000-0000-000000000001',
  'Q' || g,
  '[{"id":"a","text":"right"},{"id":"b","text":"wrong"},{"id":"c","text":"x"},{"id":"d","text":"y"}]'::jsonb,
  'a',
  g
FROM generate_series(1, 4) AS g;

INSERT INTO auth.users (id, email) VALUES
  ('9a7de104-0000-0000-0000-000000000001', 'guard3-a@test.local'),
  ('9a7de104-0000-0000-0000-000000000002', 'guard3-b@test.local');

-- Les deux élèves ont franchi le quiz proprement : seule la MISSION est en jeu
-- pour les étoiles. (Insertion directe, superuser, datée dans le passé.)
INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count, score_pct, duration_seconds, xp_earned, variant, completed_at) VALUES
  ('9a7de104-0000-0000-0000-000000000001', '9a7de102-0000-0000-0000-000000000009', 'guard3-subj', 10, 10, 100, 120, 0, 'classic', now() - INTERVAL '1 day');
INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count, score_pct, duration_seconds, xp_earned, variant, completed_at) VALUES
  ('9a7de104-0000-0000-0000-000000000002', '9a7de102-0000-0000-0000-000000000009', 'guard3-subj', 10, 10, 100, 120, 0, 'classic', now() - INTERVAL '1 day');

-- Une partie de la mission, jouée par `p_user` avec `p_departures` sorties, réussie à 100 %.
CREATE FUNCTION pg_temp.play_mission(p_user UUID, p_departures INT) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_session UUID;
  v_result JSONB;
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT s.session_id INTO v_session
    FROM public.start_exercise_session('9a7de102-0000-0000-0000-000000000001') s;
  RESET ROLE;
  -- Deux minutes passent : la partie n'est pas « trop rapide ».
  UPDATE public.exercise_sessions
     SET started_at = clock_timestamp() - INTERVAL '2 minutes'
   WHERE id = v_session;
  SET LOCAL ROLE authenticated;
  FOR i IN 1..p_departures LOOP
    PERFORM public.record_session_departure(v_session, 5);
  END LOOP;
  v_result := public.submit_exercise_attempt(
    v_session,
    '9a7de102-0000-0000-0000-000000000001',
    '[{"questionId":"9a7de103-0000-0000-0000-000000000001","choice":"a"},
      {"questionId":"9a7de103-0000-0000-0000-000000000002","choice":"a"},
      {"questionId":"9a7de103-0000-0000-0000-000000000003","choice":"a"},
      {"questionId":"9a7de103-0000-0000-0000-000000000004","choice":"a"}]'::jsonb
  );
  RESET ROLE;
  RETURN v_result;
END;
$$;

SELECT pg_temp.play_mission('9a7de104-0000-0000-0000-000000000001', 2);
SELECT pg_temp.play_mission('9a7de104-0000-0000-0000-000000000002', 3);

-- =========================================================
-- 1. La tentative retient les sorties de sa partie.
-- =========================================================
SELECT is(
  (SELECT focus_losses FROM public.attempts
    WHERE user_id = '9a7de104-0000-0000-0000-000000000001'
      AND exercise_id = '9a7de102-0000-0000-0000-000000000001'),
  2,
  '1. la tentative de A retient ses 2 sorties'
);

SELECT is(
  (SELECT focus_losses FROM public.attempts
    WHERE user_id = '9a7de104-0000-0000-0000-000000000002'
      AND exercise_id = '9a7de102-0000-0000-0000-000000000001'),
  3,
  '1. la tentative de B retient ses 3 sorties'
);

-- =========================================================
-- 2-3. Les étoiles.
-- =========================================================
SELECT ok(
  public.mission_is_counted('9a7de104-0000-0000-0000-000000000001', '9a7de102-0000-0000-0000-000000000001'),
  '2. deux sorties : la mission réussie compte'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.user_chapter_stars
           WHERE user_id = '9a7de104-0000-0000-0000-000000000001'
             AND chapter_id = '9a7de101-0000-0000-0000-000000000001'),
  '2. deux sorties : l''étoile du chapitre est inscrite'
);

SELECT ok(
  NOT public.mission_is_counted('9a7de104-0000-0000-0000-000000000002', '9a7de102-0000-0000-0000-000000000001'),
  '3. trois sorties : la mission réussie ne compte pas'
);

SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.user_chapter_stars
               WHERE user_id = '9a7de104-0000-0000-0000-000000000002'
                 AND chapter_id = '9a7de101-0000-0000-0000-000000000001'),
  '3. trois sorties : aucune étoile n''est inscrite'
);

SELECT is(
  (SELECT ROUND(score_pct)::INT FROM public.attempts
    WHERE user_id = '9a7de104-0000-0000-0000-000000000002'
      AND exercise_id = '9a7de102-0000-0000-0000-000000000001'),
  100,
  '3. le score, lui, ne bouge pas'
);

-- =========================================================
-- 4. La porte du quiz.
-- =========================================================
INSERT INTO auth.users (id, email) VALUES
  ('9a7de104-0000-0000-0000-000000000003', 'guard3-c@test.local'),
  ('9a7de104-0000-0000-0000-000000000004', 'guard3-d@test.local');
INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count, score_pct, duration_seconds, xp_earned, variant, focus_losses, completed_at) VALUES
  ('9a7de104-0000-0000-0000-000000000003', '9a7de102-0000-0000-0000-000000000009', 'guard3-subj', 10, 10, 100, 120, 0, 'classic', 3, now() - INTERVAL '1 hour');
INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count, score_pct, duration_seconds, xp_earned, variant, focus_losses, completed_at) VALUES
  ('9a7de104-0000-0000-0000-000000000004', '9a7de102-0000-0000-0000-000000000009', 'guard3-subj', 10, 10, 100, 120, 0, 'classic', 2, now() - INTERVAL '1 hour');

SELECT ok(
  NOT public.chapter_quiz_cleared('9a7de104-0000-0000-0000-000000000003', '9a7de101-0000-0000-0000-000000000001'),
  '4. un quiz réussi avec 3 sorties ne franchit pas la porte'
);

SELECT ok(
  public.chapter_quiz_cleared('9a7de104-0000-0000-0000-000000000004', '9a7de101-0000-0000-0000-000000000001'),
  '4. un quiz réussi avec 2 sorties la franchit'
);

-- =========================================================
-- 5. Le suivi quotidien du parent.
-- =========================================================
SELECT is(
  (SELECT (e ->> 'focusLosses')::INT
     FROM jsonb_array_elements(
            public._student_daily_report_json(
              '9a7de104-0000-0000-0000-000000000002'::uuid,
              (now() - INTERVAL '7 days')::date, now()::date, NULL) -> 'exercises') e
    WHERE e ->> 'exerciseId' = '9a7de102-0000-0000-0000-000000000001'),
  3,
  '5. le parent lit les 3 sorties de la partie'
);

SELECT is(
  (SELECT (e ->> 'focusLosses')::INT
     FROM jsonb_array_elements(
            public._student_daily_report_json(
              '9a7de104-0000-0000-0000-000000000002'::uuid,
              (now() - INTERVAL '7 days')::date, now()::date, NULL) -> 'exercises') e
    WHERE e ->> 'exerciseId' = '9a7de102-0000-0000-0000-000000000009'),
  0,
  '5. une partie sans sortie porte 0'
);

SELECT * FROM finish();
ROLLBACK;
