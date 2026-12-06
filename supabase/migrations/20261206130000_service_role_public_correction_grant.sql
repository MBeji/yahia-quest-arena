-- =========================================================
-- Le serveur exécute explicitement la correction et le score publics
-- (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- Depuis 20261206110000, `checkAnswersPublic` et `scoreQuizPublic` appellent `check_answers`
-- et `score_quiz` avec la clé service pour un visiteur sans compte. Ce droit ne doit pas
-- dépendre des privilèges par défaut du projet : la base de CI, récente, n'en accorde
-- aucun aux fonctions (pgTAP 120 rouge en CI). ADDITIVE : deux GRANT, idempotents.
-- =========================================================

GRANT EXECUTE ON FUNCTION public.check_answers(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.score_quiz(uuid, jsonb) TO service_role;
