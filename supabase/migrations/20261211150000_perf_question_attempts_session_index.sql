-- Stabilisation 2026-12, axe Performance (S2b) — valider un exercice ne doit pas coûter
-- l'historique entier de l'élève.
--
-- CE QUI A ÉTÉ MESURÉ (base locale, chaîne rejouée + corpus synthétique ×1,
-- `scripts/perf/submit-bench.sql`, docs/stabilisation-2026-12/performance.md §4.5).
-- `submit_exercise_attempt` insère une ligne `question_attempts` par réponse ; le trigger
-- `record_competency_belief` y cherche, pour chaque compétence déjà connue de l'élève, si
-- la MÊME session l'a déjà évaluée :
--     WHERE qa.user_id = NEW.user_id AND qa.session_id = NEW.session_id …
-- Le seul index utilisable est `(user_id, created_at DESC)` : chaque réponse reliée à une
-- compétence relit TOUTES les réponses passées de l'élève. Élève le plus actif, 5 700
-- réponses : p50 12 ms, p95 17 ms par validation ; le même élève à 57 000 réponses (10×) :
-- p50 53 ms, p95 86 ms — soit 430 à 860 ms estimés sur l'instance de production, 5 à 10 ×
-- plus lente que la machine locale (S2-04), au-delà du p95 de 500 ms du critère.
--
-- LA CORRECTION. Un index sur `session_id` : la recherche lit les quelques réponses de la
-- session, quel que soit l'historique. Même banc, 57 000 réponses : p50 9,8 ms, p95 12 ms.
-- Aucune fonction réécrite : le prédicat reste celui du trigger.
--
-- Coût : un index de plus à chaque réponse insérée (une entrée d'uuid). Table de 2 161
-- lignes en production (2026-12-11) : création instantanée, verrou SHARE de quelques
-- millisecondes — borné par `lock_timeout` pour qu'il échoue vite plutôt que de faire
-- attendre les validations en cours.

SET LOCAL lock_timeout = '3s';

CREATE INDEX IF NOT EXISTS idx_question_attempts_session
  ON public.question_attempts (session_id);
