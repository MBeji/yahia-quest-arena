-- =========================================================
-- Hygiène du schéma public — stabilisation 2026-12, S3
-- (migration 20261206100000_function_search_path_and_extension_schema.sql ;
--  docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
--   ⭐ CLIQUET : toute fonction de `public` (hors extensions) fixe son `search_path` ;
--   ⭐ aucune extension d'application ne vit dans `public` (btree_gist → extensions) ;
--   ⭐ CLIQUET : les tables à RLS activée SANS politique sont exactement la liste ci-dessous
--      — des tables du serveur seul (RLS sans politique = aucun client ne les atteint).
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(4);

SELECT is(
  (SELECT string_agg(p.proname, ', ' ORDER BY p.proname)
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c
                       WHERE c LIKE 'search_path=%')),
  NULL,
  '⭐ CLIQUET : chaque fonction de public fixe son search_path'
);

SELECT isnt(
  (SELECT extnamespace::regnamespace::text FROM pg_extension WHERE extname = 'btree_gist'),
  'public',
  '⭐ btree_gist n''est plus dans public'
);

SELECT ok(
  EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'app_events_no_overlap' AND contype = 'x'),
  'la contrainte d''exclusion qui s''appuie sur btree_gist est toujours là'
);

-- Serveur seul : la clé service (ou une fonction SECURITY DEFINER) lit et écrit ; aucun
-- client. RLS activée sans politique = refus pour anon et authenticated, voulu.
SELECT set_eq(
  $$
  SELECT c.relname::text
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace
     AND c.relkind = 'r'
     AND c.relrowsecurity
     AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
  $$,
  ARRAY[
    -- IA : clés chiffrées, quiz forgés, verdicts, cache du tuteur — servis par des RPC.
    'ai_credentials', 'ai_forged_quizzes', 'ai_open_answer_verdicts',
    'tutor_explanations', 'tutor_explanation_servings',
    -- Télémétrie et bornes : écrites par le serveur ou par des fonctions internes.
    'client_errors', 'rate_limit_events', 'rpc_rate_limit_policies',
    -- Notifications : abonnements et preuves de consentement, passent par des RPC.
    'push_subscriptions', 'push_consent_events',
    -- Donjon : l'état d'une partie est tenu par les RPC du donjon (anti-triche).
    'dungeon_runs', 'dungeon_run_questions',
    -- Contenu : journal des livraisons, éligibilité au Rappel (calculée).
    'content_releases', 'question_recall_eligibility',
    -- Exploitation : battements des crons, écrits par le serveur, lus par les gardes.
    'cron_heartbeats'
  ],
  '⭐ CLIQUET : les tables RLS sans politique sont exactement les tables du serveur seul'
);

SELECT * FROM finish();
ROLLBACK;
