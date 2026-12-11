-- =========================================================
-- Battements des crons — stabilisation 2026-12, R1f
-- (migration 20261211200000_cron_heartbeats.sql)
-- ---------------------------------------------------------
--   ⭐ aucun rôle client ne lit la table ni n'appelle l'écriture ;
--   ⭐ un premier passage crée la ligne ; un succès pose last_ok_at ;
--   ⭐ un échec met à jour le dernier passage SANS effacer le dernier succès ;
--   ⭐ un nom de cron hors format est refusé.
-- Marqueur des fixtures : job = 'f125-…'.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(8);

SELECT ok(
  NOT has_table_privilege('anon', 'public.cron_heartbeats', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.cron_heartbeats', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.cron_heartbeats', 'INSERT'),
  '⭐ aucun rôle client ne lit ni n''écrit les battements'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.record_cron_heartbeat(text,integer,jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.record_cron_heartbeat(text,integer,jsonb)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.record_cron_heartbeat(text,integer,jsonb)', 'EXECUTE'),
  '⭐ seul service_role enregistre un battement'
);

SELECT public.record_cron_heartbeat('f125-push', 200, '{"sent": 3}'::jsonb);
SELECT is(
  (SELECT last_status FROM public.cron_heartbeats WHERE job = 'f125-push'), 200,
  'un premier passage crée la ligne'
);
SELECT ok(
  (SELECT last_ok_at IS NOT NULL AND last_ok_at = last_run_at FROM public.cron_heartbeats WHERE job = 'f125-push'),
  'un succès pose last_ok_at'
);

-- Le succès vieillit d'un jour, puis un échec arrive.
UPDATE public.cron_heartbeats
   SET last_run_at = now() - interval '1 day', last_ok_at = now() - interval '1 day'
 WHERE job = 'f125-push';
SELECT public.record_cron_heartbeat('f125-push', 500, '{"error": "audiences"}'::jsonb);
SELECT is(
  (SELECT last_status FROM public.cron_heartbeats WHERE job = 'f125-push'), 500,
  'un échec met à jour le dernier statut'
);
SELECT ok(
  (SELECT last_run_at > last_ok_at AND last_ok_at <= now() - interval '23 hours'
     FROM public.cron_heartbeats WHERE job = 'f125-push'),
  '⭐ un échec n''efface pas la date du dernier succès'
);
SELECT is(
  (SELECT last_summary->>'error' FROM public.cron_heartbeats WHERE job = 'f125-push'), 'audiences',
  'le résumé du dernier passage est gardé'
);

SELECT throws_ok(
  $$SELECT public.record_cron_heartbeat('F125 Mauvais', 200)$$,
  '23514', NULL,
  'un nom de cron hors format est refusé'
);

SELECT * FROM finish();
ROLLBACK;
