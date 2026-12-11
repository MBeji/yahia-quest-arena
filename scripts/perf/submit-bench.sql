-- Banc de `submit_exercise_attempt` — base JETABLE seulement (stabilisation S2b, R-2).
--
-- Pourquoi : valider un exercice est le geste le plus fréquent de l'élève, et la fonction
-- ÉCRIT (tentative, télémétrie par question, XP, pièces, badges, missions du jour, file de
-- révision, étoiles par trigger). Elle ne se mesure donc jamais en production. Ce script
-- prépare, sur la chaîne rejouée + `synthetic-corpus.sql`, ce qui manque au corpus pour que
-- les écritures coûtent ce qu'elles coûtent en prod, puis N sessions prêtes à rendre :
--
--   • `question_attempts` : 6 lignes par tentative existante (prod 2026-12-11 : 2 161 pour
--     578 tentatives ; le corpus ×1 en porte 2 350 → ≈ 14 000 lignes, un majorant) ;
--   • compétences : 200 compétences, et TOUTES les questions des matières de l'élève du banc
--     reliées à 1 ou 2 d'entre elles (prod : 9 % des questions reliées) — chaque réponse
--     déclenche donc les deux triggers de maîtrise : le pire cas ;
--   • N sessions `classic` ouvertes par `start_exercise_session` (la vraie porte), reculées
--     de 3 min pour passer la garde « trop rapide » (le chemin complet des récompenses).
--
-- Usage (cluster de `PGTAP_KEEP=1 npm run db:test:local`, corpus déjà chargé) :
--   psql -v n=300 -f scripts/perf/submit-bench.sql
--   pgbench -n -c 1 -t 200 -r -f scripts/perf/submit-bench.pgbench postgres     # latence unitaire
--   pgbench -n -c 4 -j 4 -t 25 -f scripts/perf/submit-bench.pgbench postgres    # 4 élèves… (voir doc)
-- Résultats et lecture : docs/stabilisation-2026-12/performance.md §4.5.

\if :{?n}
\else
  \set n 300
\endif
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id LIKE 'synth-%') THEN
    RAISE EXCEPTION 'submit-bench: charger d''abord scripts/perf/synthetic-corpus.sql';
  END IF;
  IF (SELECT count(*) FROM public.profiles) > 5000 THEN
    RAISE EXCEPTION 'submit-bench: base trop peuplée pour un banc jetable';
  END IF;
END $$;

SELECT setseed(0.17);

-- Télémétrie existante (une fois).
INSERT INTO public.question_attempts
  (user_id, question_id, chapter_id, session_id, choice, is_correct, source, created_at)
SELECT a.user_id, q.id, e.chapter_id, COALESCE(a.session_id, gen_random_uuid()),
       'a', random() < 0.7, 'exercise', a.completed_at
FROM public.attempts a
JOIN public.exercises e ON e.id = a.exercise_id
JOIN LATERAL (SELECT id FROM public.questions WHERE exercise_id = a.exercise_id
              ORDER BY display_order LIMIT 6) q ON true
WHERE NOT EXISTS (SELECT 1 FROM public.question_attempts);

-- L'élève du banc : le plus actif (≈ l'élève à 361 tentatives de la prod).
DROP TABLE IF EXISTS perf_bench_student;
CREATE TABLE perf_bench_student AS
SELECT user_id FROM public.attempts GROUP BY user_id ORDER BY count(*) DESC LIMIT 1;

INSERT INTO public.competencies (id, slug, family, label_fr, label_en, label_ar)
SELECT gen_random_uuid(), 'synth-c' || c, 'synth', 'C' || c, 'C' || c, 'C' || c
FROM generate_series(1, 200) c
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.question_competencies (question_id, competency_id, is_primary)
SELECT q.id, c.id, k = 1
FROM public.questions q
JOIN public.exercises e ON e.id = q.exercise_id
CROSS JOIN LATERAL generate_series(1, CASE WHEN random() < 0.4 THEN 2 ELSE 1 END) k
CROSS JOIN LATERAL (SELECT id FROM public.competencies WHERE slug LIKE 'synth-c%'
                    ORDER BY md5(q.id::text || k) LIMIT 1) c
WHERE e.subject_id IN (SELECT DISTINCT subject_id FROM public.attempts
                       WHERE user_id = (SELECT user_id FROM perf_bench_student))
ON CONFLICT DO NOTHING;

-- Les sessions prêtes à rendre, et leurs réponses (70 % justes, comme un élève moyen).
DROP TABLE IF EXISTS perf_bench_sessions;
CREATE TABLE perf_bench_sessions (
  n serial PRIMARY KEY, user_id uuid, session_id uuid, exercise_id uuid, answers jsonb
);
DROP SEQUENCE IF EXISTS perf_bench_seq;
CREATE SEQUENCE perf_bench_seq;
SELECT set_config('perf.n', :'n', false) AS perf_n \gset

DO $$
DECLARE
  v_user uuid := (SELECT user_id FROM perf_bench_student);
  v_ex record;
  v_session uuid;
  v_made int := 0;
  v_target int := current_setting('perf.n')::int;
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
  FOR v_ex IN
    SELECT e.id FROM public.exercises e
    WHERE e.subject_id IN (SELECT DISTINCT subject_id FROM public.attempts WHERE user_id = v_user)
      AND e.mode IS DISTINCT FROM 'quiz'
      AND EXISTS (SELECT 1 FROM public.questions q WHERE q.exercise_id = e.id)
    ORDER BY md5(e.id::text)
  LOOP
    EXIT WHEN v_made >= v_target;
    BEGIN
      SELECT s.session_id INTO v_session FROM public.start_exercise_session(v_ex.id, 'classic') s;
    EXCEPTION WHEN OTHERS THEN
      CONTINUE;  -- porte (quiz du chapitre, parcours) : on prend la mission suivante
    END;
    INSERT INTO perf_bench_sessions (user_id, session_id, exercise_id, answers)
    SELECT v_user, v_session, v_ex.id,
           jsonb_agg(jsonb_build_object('questionId', q.id,
             'choice', CASE WHEN random() < 0.7 THEN q.correct_option ELSE 'z' END))
    FROM public.questions q WHERE q.exercise_id = v_ex.id;
    v_made := v_made + 1;
  END LOOP;
  IF v_made < v_target THEN
    RAISE NOTICE 'submit-bench: % sessions seulement (portes de quiz)', v_made;
  END IF;
END $$;

UPDATE public.exercise_sessions SET started_at = started_at - interval '3 minutes'
WHERE id IN (SELECT session_id FROM perf_bench_sessions);

-- Une soumission = un appel, sous l'identité de l'élève, comme PostgREST le ferait.
CREATE OR REPLACE FUNCTION perf_bench_submit_next() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r perf_bench_sessions; v_n int := nextval('perf_bench_seq');
BEGIN
  -- `nextval` hors du WHERE : volatile, il y serait évalué à chaque ligne parcourue.
  SELECT * INTO r FROM perf_bench_sessions WHERE n = v_n;
  IF NOT FOUND THEN RAISE EXCEPTION 'submit-bench: plus de session prête'; END IF;
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', r.user_id, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', r.user_id::text, true);
  RETURN public.submit_exercise_attempt(r.session_id, r.exercise_id, r.answers);
END $$;

ANALYZE;
SELECT count(*) AS sessions_pretes FROM perf_bench_sessions;
