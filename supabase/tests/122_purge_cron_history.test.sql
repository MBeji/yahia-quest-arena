-- =========================================================
-- Purge de l'historique de pg_cron — stabilisation 2026-12, R-5
-- (migration 20261206160000_purge_cron_history.sql)
-- ---------------------------------------------------------
--   ⭐ seules les exécutions TERMINÉES depuis plus de 7 jours partent ; les récentes et
--      celles en cours restent ;
--   ⭐ idempotente : un second passage ne supprime rien ;
--   ⭐ par lots, et bornée par appel ;
--   ⭐ aucun rôle client ne l'exécute ;
--   ⭐ là où pg_cron est installé, la tâche quotidienne existe et appelle la fonction.
-- Là où pg_cron manque (cluster local), le test pose une table de même forme, le temps de
-- la transaction : la fonction ne lit que `runid` et `end_time`.
-- Marqueur des fixtures : command = 'f122…'.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

CREATE SCHEMA IF NOT EXISTS cron;
CREATE TABLE IF NOT EXISTS cron.job_run_details (
  jobid BIGINT, runid BIGSERIAL PRIMARY KEY, job_pid INT, database TEXT, username TEXT,
  command TEXT, status TEXT, return_message TEXT,
  start_time TIMESTAMPTZ, end_time TIMESTAMPTZ
);

-- Le reste de l'historique ne doit pas fausser les comptes : on part de nos seules lignes.
DELETE FROM cron.job_run_details;

INSERT INTO cron.job_run_details (jobid, command, status, start_time, end_time) VALUES
  (1, 'f122-vieux',   'succeeded', now() - interval '9 days', now() - interval '9 days'),
  (1, 'f122-vieux',   'succeeded', now() - interval '8 days', now() - interval '8 days'),
  (1, 'f122-vieux',   'failed',    now() - interval '30 days', now() - interval '30 days'),
  (1, 'f122-recent',  'succeeded', now() - interval '1 day',  now() - interval '1 day'),
  (1, 'f122-recent',  'succeeded', now() - interval '6 days', now() - interval '6 days'),
  (1, 'f122-en-cours','running',   now() - interval '10 days', NULL);

SELECT ok(
  NOT has_function_privilege('anon', 'public.purge_cron_history(interval,integer,integer)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.purge_cron_history(interval,integer,integer)', 'EXECUTE'),
  'aucun rôle client n''exécute la purge'
);

SELECT is(public.purge_cron_history(), 3, '⭐ les trois exécutions terminées depuis plus de 7 jours partent');
SELECT is(
  (SELECT string_agg(command, ',' ORDER BY command) FROM cron.job_run_details),
  'f122-en-cours,f122-recent,f122-recent',
  '⭐ les récentes et celle en cours restent'
);
SELECT is(public.purge_cron_history(), 0, '⭐ idempotente : un second passage ne supprime rien');

-- Par lots : 5 vieilles lignes, lots de 2 → trois lots, tout part.
INSERT INTO cron.job_run_details (jobid, command, status, start_time, end_time)
SELECT 1, 'f122-lot', 'succeeded', now() - interval '20 days', now() - interval '20 days'
  FROM generate_series(1, 5);
SELECT is(public.purge_cron_history(interval '7 days', 2, 1000), 5, 'par lots de 2 : les cinq partent');

-- Bornée : 5 vieilles lignes, lots de 2, plafond 3 → s'arrête au lot qui franchit le plafond.
INSERT INTO cron.job_run_details (jobid, command, status, start_time, end_time)
SELECT 1, 'f122-plafond', 'succeeded', now() - interval '20 days', now() - interval '20 days'
  FROM generate_series(1, 5);
SELECT is(public.purge_cron_history(interval '7 days', 2, 3), 4, '⭐ bornée par appel : arrêt au lot qui franchit le plafond');
SELECT is(public.purge_cron_history(interval '7 days', 2, 3), 1, 'le reste part au passage suivant');

-- La tâche quotidienne, là où pg_cron est installé (requête dynamique : cron.job peut manquer).
CREATE FUNCTION pg_temp.purge_job_command() RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN 'sans pg_cron'; END IF;
  EXECUTE $q$SELECT schedule || ' ' || command FROM cron.job WHERE jobname = 'purge-cron-history'$q$ INTO v;
  RETURN coalesce(v, 'absente');
END $$;
SELECT ok(
  pg_temp.purge_job_command() IN ('sans pg_cron', '23 3 * * * SELECT public.purge_cron_history();'),
  '⭐ avec pg_cron, la tâche purge-cron-history tourne chaque nuit et appelle la fonction (vu : '
    || pg_temp.purge_job_command() || ')'
);
SELECT is(
  (SELECT count(*)::int FROM pg_proc WHERE proname = 'purge_cron_history'
     AND 'search_path=public' = ANY (proconfig)),
  1,
  'search_path fixé (cliquet de pgTAP 119)'
);

SELECT * FROM finish();
ROLLBACK;
