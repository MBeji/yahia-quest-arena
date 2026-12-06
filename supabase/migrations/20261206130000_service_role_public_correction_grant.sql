-- =========================================================
-- Le serveur exécute explicitement la correction et le score publics ; 60/min par adresse
-- (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- Depuis 20261206110000, `checkAnswersPublic` et `scoreQuizPublic` appellent `check_answers`
-- et `score_quiz` avec la clé service pour un visiteur sans compte. Ce droit ne doit pas
-- dépendre des privilèges par défaut du projet : la base de CI, récente, n'en accorde
-- aucun aux fonctions (pgTAP 120 rouge en CI). ADDITIVE : deux GRANT, idempotents.
--
-- Et le palier par visiteur passe de 30 à 60 par minute : une « adresse » n'est pas toujours
-- une personne — les opérateurs mobiles mettent des centaines d'abonnés derrière une même
-- IP (CGNAT), une classe ou une famille partage une box. Une correction = un appel par
-- exercice ; 60/min laisse de la marge à un usage partagé réel. Réglable en données.
-- =========================================================

GRANT EXECUTE ON FUNCTION public.check_answers(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.score_quiz(uuid, jsonb) TO service_role;

ALTER TABLE public.rpc_rate_limit_policies ALTER COLUMN anon_visitor_max SET DEFAULT 60;
UPDATE public.rpc_rate_limit_policies SET anon_visitor_max = 60
 WHERE scope IN ('check_answers', 'score_quiz') AND anon_visitor_max < 60;
