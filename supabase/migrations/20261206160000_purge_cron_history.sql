-- =========================================================
-- Purge quotidienne de l'historique de pg_cron (stabilisation 2026-12, reste R-5 de
-- docs/stabilisation-2026-12/performance.md § 10)
-- ---------------------------------------------------------
-- `cron.job_run_details` n'était jamais purgée : ≈ 155 000 lignes, 32 Mo, +5 Mo par mois,
-- dans une base plafonnée à 500 Mo par l'offre gratuite (relevé du 2026-12-02).
--
-- Ce que pose cette migration (ADDITIVE : une fonction, une tâche pg_cron) :
--  1. `purge_cron_history(keep, batch, max)` — supprime les exécutions TERMINÉES depuis plus
--     de `keep` (7 jours par défaut), par lots de `batch` lignes, au plus `max` par appel :
--     le premier passage (≈ 150 000 lignes) tient en une nuit sans longue transaction
--     d'un bloc, et une exécution en cours (`end_time` nul) n'est jamais touchée.
--     SQL dynamique : la fonction se crée là où pg_cron manque (base locale, projet TEST)
--     et y rend 0. `DELETE` ne prend qu'un verrou ROW EXCLUSIVE : pg_cron continue
--     d'écrire pendant la purge. Aucune table chaude n'est touchée.
--  2. La tâche `purge-cron-history`, chaque nuit à 03:23 UTC, enveloppée comme les autres
--     tâches du dépôt pour que la migration passe là où pg_cron manque.
-- pgTAP : supabase/tests/122_purge_cron_history.test.sql.
-- =========================================================

CREATE OR REPLACE FUNCTION public.purge_cron_history(
  p_keep  INTERVAL DEFAULT interval '7 days',
  p_batch INT      DEFAULT 10000,
  p_max   INT      DEFAULT 200000
)
RETURNS INT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_total INT := 0;
  v_count INT;
BEGIN
  IF to_regclass('cron.job_run_details') IS NULL THEN
    RETURN 0;
  END IF;

  LOOP
    EXECUTE
      'DELETE FROM cron.job_run_details
        WHERE runid IN (SELECT runid FROM cron.job_run_details
                         WHERE end_time < now() - $1
                         LIMIT $2)'
      USING p_keep, p_batch;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_total := v_total + v_count;
    EXIT WHEN v_count < p_batch OR v_total >= p_max;
  END LOOP;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION public.purge_cron_history(INTERVAL, INT, INT) IS
  'Supprime les exécutions pg_cron terminées depuis plus de p_keep, par lots, au plus p_max par appel. Appelée chaque nuit par la tâche purge-cron-history.';

REVOKE ALL ON FUNCTION public.purge_cron_history(INTERVAL, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_cron_history(INTERVAL, INT, INT) TO service_role;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;

  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname = 'purge-cron-history';

  PERFORM cron.schedule(
    'purge-cron-history',
    '23 3 * * *',
    $cron$SELECT public.purge_cron_history();$cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE
    'pg_cron indisponible (%). L''historique de pg_cron ne sera PAS purgé tant que pg_cron n''est pas activé et que ce bloc n''est pas rejoué.',
    SQLERRM;
END $$;
