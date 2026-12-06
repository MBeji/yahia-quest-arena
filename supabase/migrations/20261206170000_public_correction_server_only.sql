-- =========================================================
-- La correction et le score publics ne s'appellent plus que par le serveur
-- (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- DESTRUCTIF (REVOKE), donc seul dans son merge (AGENTS.md, Definition of Done §7), APRÈS
-- 20261206110000 et le code qui va avec : depuis lors, `checkAnswersPublic` et
-- `scoreQuizPublic` servent le visiteur sans compte par la clé service (palier par
-- visiteur). Plus aucun appelant de l'application n'exécute ces deux RPC sous le rôle
-- `anon` — vérifié sur `main` : leurs seuls `.rpc()` sont dans quest.practice.server.ts.
--
--  1. `check_answers`, `score_quiz` : plus exécutables par `anon` (ni par PUBLIC, dont
--     `authenticated` pouvait hériter : il reçoit donc un GRANT explicite). Les comptes
--     connectés et `reveal_session_answer` (SECURITY DEFINER, propriétaire) ne changent pas.
--  2. Trois fonctions TRIGGER SECURITY DEFINER perdent l'EXECUTE des rôles clients. Un
--     trigger qui se déclenche ne vérifie pas ce droit (seul `CREATE TRIGGER` le vérifie) :
--     rien ne change à leur fonctionnement ; le conseiller de Supabase cesse de les citer.
-- pgTAP : supabase/tests/121_public_correction_server_only.test.sql.
-- =========================================================

REVOKE EXECUTE ON FUNCTION public.check_answers(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.score_quiz(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_answers(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.score_quiz(uuid, jsonb) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.bump_daily_completion_bonus() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.credit_goal_reward() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_progress_stars() FROM PUBLIC, anon, authenticated;
