-- =========================================================
-- Hygiène du schéma public (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- 1. Chaque fonction de `public` fixe son `search_path`. Les dix-huit ci-dessous (toutes
--    SECURITY INVOKER, LANGUAGE sql, calculs purs ou presque) le prenaient de l'appelant :
--    le conseiller de Supabase les signale (lint 0011). `public` est la valeur que portent
--    déjà toutes les autres fonctions du schéma. `ALTER FUNCTION … SET` ne touche aucune
--    table et ne prend aucun verrou de table.
--    Coût assumé : une fonction SQL qui porte un `SET` n'est plus « inlinée » par le
--    planificateur. Aucune n'est appelée sur un grand volume de lignes (le score d'un quiz,
--    le rang d'une ligue, le seuil d'une énergie).
-- 2. `btree_gist` quitte `public` pour `extensions` (lint 0014) : il ne sert qu'à la
--    contrainte d'exclusion `app_events_no_overlap`, qui désigne sa classe d'opérateurs par
--    OID et la suit donc. Si le rôle de migration n'a pas le droit de déplacer l'extension,
--    la migration le dit (NOTICE) et continue : un déplacement manqué ne vaut pas une
--    chaîne de migrations bloquée en production.
-- pgTAP : supabase/tests/119_schema_hygiene.test.sql.
-- =========================================================

ALTER FUNCTION public.badge_is_math_subject(p_subject_id text) SET search_path = public;
ALTER FUNCTION public.belief_guess(p_question_type text, p_option_count integer, p_variant text) SET search_path = public;
ALTER FUNCTION public.belief_slip(p_difficulty integer, p_under_load boolean) SET search_path = public;
ALTER FUNCTION public.belief_success_odds(p_known numeric, p_guess numeric, p_slip numeric) SET search_path = public;
ALTER FUNCTION public.belief_update(p_prior numeric, p_correct boolean, p_guess numeric, p_slip numeric, p_transit numeric, p_weight numeric) SET search_path = public;
ALTER FUNCTION public.competency_mastery_alpha(p_difficulty integer) SET search_path = public;
ALTER FUNCTION public.competency_mastery_with_decay(p_mastery numeric, p_last_attempt_at timestamp with time zone) SET search_path = public;
ALTER FUNCTION public.competency_state(p_known numeric, p_evidence_count integer, p_sessions_seen integer, p_forms_count integer, p_last_evidence timestamp with time zone) SET search_path = public;
ALTER FUNCTION public.duel_league_tier(p_rank integer, p_total integer) SET search_path = public;
ALTER FUNCTION public.duel_league_tier_coins(p_tier text) SET search_path = public;
ALTER FUNCTION public.is_question_in_play(q public.questions, p_open_ok boolean) SET search_path = public;
ALTER FUNCTION public.misconception_active_thresholds() SET search_path = public;
ALTER FUNCTION public.placement_band(p_score_on_20 numeric) SET search_path = public;
ALTER FUNCTION public.tutor_daily_energy() SET search_path = public;
ALTER FUNCTION public.tutor_eviction_downvotes() SET search_path = public;
ALTER FUNCTION public.tutor_hard_daily_cap() SET search_path = public;
ALTER FUNCTION public.tutor_thread_window(p_messages jsonb) SET search_path = public;
ALTER FUNCTION public.tutor_week_start(p_day date) SET search_path = public;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'
               AND extnamespace = 'public'::regnamespace)
     AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    BEGIN
      ALTER EXTENSION btree_gist SET SCHEMA extensions;
    EXCEPTION WHEN insufficient_privilege OR feature_not_supported OR object_not_in_prerequisite_state THEN
      RAISE NOTICE 'btree_gist reste dans public : %', SQLERRM;
    END;
  END IF;
END
$$;
