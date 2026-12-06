-- =========================================================
-- La correction et le score publics passent par le serveur — stabilisation 2026-12, S3
-- (migration 20261206170000_public_correction_server_only.sql ;
--  docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
--   ⭐ `anon` n'exécute ni check_answers ni score_quiz (le visiteur est servi par notre
--      serveur, compté par visiteur — pgTAP 120) ;
--   ⭐ un compte connecté et la clé service les exécutent toujours ;
--   ⭐ CLIQUET : aucune fonction TRIGGER SECURITY DEFINER n'est exécutable par un client.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(6);

SELECT ok(
  NOT has_function_privilege('anon', 'public.check_answers(uuid,jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.score_quiz(uuid,jsonb)', 'EXECUTE'),
  '⭐ anon n''exécute ni check_answers ni score_quiz'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.check_answers(uuid,jsonb)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.score_quiz(uuid,jsonb)', 'EXECUTE'),
  'un compte connecté les exécute toujours'
);
SELECT ok(
  has_function_privilege('service_role', 'public.check_answers(uuid,jsonb)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.score_quiz(uuid,jsonb)', 'EXECUTE'),
  'la clé service (le serveur, pour un visiteur) les exécute toujours'
);

-- Tel que PostgREST le ferait avec la clé publique.
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" = '';
SELECT throws_ok(
  $$SELECT * FROM public.check_answers(gen_random_uuid(), '[]'::jsonb)$$,
  '42501', NULL,
  '⭐ un appel anonyme direct de check_answers est refusé'
);
SELECT throws_ok(
  $$SELECT * FROM public.score_quiz(gen_random_uuid(), '[]'::jsonb)$$,
  '42501', NULL,
  '⭐ un appel anonyme direct de score_quiz est refusé'
);
RESET ROLE;

SELECT is(
  (SELECT string_agg(p.proname, ', ' ORDER BY p.proname)
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prosecdef
      AND p.prorettype = 'trigger'::regtype
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND (has_function_privilege('anon', p.oid, 'EXECUTE')
           OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  NULL,
  '⭐ CLIQUET : aucune fonction trigger SECURITY DEFINER n''est exécutable par un client'
);

SELECT * FROM finish();
ROLLBACK;
