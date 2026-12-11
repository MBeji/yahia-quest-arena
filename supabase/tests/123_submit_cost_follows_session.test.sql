-- =========================================================
-- Valider un exercice ne relit pas l'historique de l'élève — stabilisation 2026-12, S2b
-- (migration 20261211150000_perf_question_attempts_session_index.sql)
-- ---------------------------------------------------------
--   ⭐ un index de `question_attempts` commence par `session_id` ;
--   ⭐ le trigger `record_competency_belief` cherche toujours par session (sinon l'index
--      ne sert à rien et la garde ment) ;
--   ⭐ cette recherche, sur un élève à 3 000 réponses, ne lit que sa session.
-- Mesures : docs/stabilisation-2026-12/performance.md §4.5. Rouge sans l'index (1 et 3).
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(3);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.question_attempts'::regclass
      AND a.attname = 'session_id'
  ),
  'un index de question_attempts commence par session_id'
);

SELECT ok(
  pg_get_functiondef('public.record_competency_belief()'::regprocedure)
    ~ 'qa\.session_id\s*=\s*NEW\.session_id',
  'record_competency_belief cherche les réponses par session'
);

-- Un élève à 3 000 réponses réparties sur 500 sessions : la recherche du trigger ne doit
-- lire que les lignes de la session demandée (6), pas les 3 000. Triggers et contraintes
-- hors jeu le temps de poser l'historique (l'élève n'existe que dans cette transaction).
SET LOCAL session_replication_role = replica;
INSERT INTO public.question_attempts
  (user_id, question_id, chapter_id, session_id, choice, is_correct, source)
SELECT 'f1230000-0000-4000-8000-000000000001'::uuid,
       gen_random_uuid(), gen_random_uuid(),
       ('f1230000-0000-4000-8000-' || lpad((g / 6)::text, 12, '0'))::uuid,
       'a', true, 'exercise'
FROM generate_series(0, 2999) g;
SET LOCAL session_replication_role = origin;
ANALYZE public.question_attempts;

CREATE FUNCTION pg_temp.rows_read() RETURNS bigint LANGUAGE plpgsql AS $t$
DECLARE v_plan json;
BEGIN
  EXECUTE $q$
    EXPLAIN (ANALYZE, FORMAT JSON)
    SELECT 1 FROM public.question_attempts qa
    WHERE qa.user_id = 'f1230000-0000-4000-8000-000000000001'
      AND qa.session_id = 'f1230000-0000-4000-8000-000000000042'
      AND qa.id < 9223372036854775807
  $q$ INTO v_plan;
  -- Lignes rendues + lignes écartées par le filtre, sur le nœud qui lit la table.
  RETURN (SELECT COALESCE((n->>'Actual Rows')::bigint, 0)
               + COALESCE((n->>'Rows Removed by Filter')::bigint, 0)
               + COALESCE((n->>'Rows Removed by Index Recheck')::bigint, 0)
          FROM json_array_elements(v_plan) p,
               LATERAL (SELECT p->'Plan' AS n) x);
END $t$;

SELECT cmp_ok(
  pg_temp.rows_read(), '<=', 50::bigint,
  'la recherche par session lit sa session, pas tout l''historique de l''élève'
);

SELECT * FROM finish();
ROLLBACK;
