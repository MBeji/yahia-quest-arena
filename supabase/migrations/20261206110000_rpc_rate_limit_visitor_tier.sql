-- =========================================================
-- Borne durable : un palier PAR VISITEUR pour la correction et le score publics
-- (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- Le palier « source » de `enforce_rpc_rate_limit` (20261112100000) compte par IP vue par la
-- passerelle Supabase. Or le trafic anonyme légitime arrive des fonctions Vercel, groupé sous
-- quelques IP de sortie : ce palier est dimensionné pour TOUT le site, jamais pour un
-- visiteur, et le visiteur n'était tenu que par la `Map` en mémoire de chaque instance.
--
-- Ce que pose cette migration (ADDITIVE : une colonne, un `CREATE OR REPLACE`, deux seuils) :
--
--  1. `rpc_rate_limit_policies.anon_visitor_max` — le plafond d'UN visiteur sur la fenêtre.
--  2. `enforce_rpc_rate_limit` : quand l'appelant est la clé service ET pose
--     `x-nn-visitor-ip`, il compte par visiteur (clé `:v:` + md5 de l'IP) puis au plafond
--     global anonyme, exactement comme un anonyme direct. Sans l'en-tête, la clé service
--     reste non bornée (cron, scripts). L'en-tête n'est cru que de la clé service : seul
--     notre serveur la détient, et il y recopie l'IP que Vercel écrase à l'entrée.
--     Corps repris tel quel de 20261112100000 ; seule la branche service_role change.
--  3. `checkAnswersPublic` / `scoreQuizPublic` appellent la RPC ainsi pour un visiteur sans
--     compte (même PR). Un compte connecté reste compté sur son palier compte.
--
-- Ce que cette migration NE fait PAS : retirer à `anon` l'exécution de `check_answers` et
-- `score_quiz`. C'est un REVOKE (destructif) : il part seul, dans un merge suivant, une
-- fois ce code-ci en production (AGENTS.md, Definition of Done §7).
-- =========================================================

ALTER TABLE public.rpc_rate_limit_policies
  ADD COLUMN IF NOT EXISTS anon_visitor_max INT NOT NULL DEFAULT 30
    CHECK (anon_visitor_max > 0);

COMMENT ON COLUMN public.rpc_rate_limit_policies.anon_visitor_max IS
  'Plafond d''UN visiteur sans compte sur la fenêtre, quand notre serveur appelle pour lui (clé service + x-nn-visitor-ip).';

-- Défaut 30 pour tout scope : un visiteur corrige un exercice par appel (fin d'entraînement)
-- et score un quiz par appel ; c'est aussi le seuil du premier étage en mémoire, qui reste.

CREATE OR REPLACE FUNCTION public.enforce_rpc_rate_limit(p_scope TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_policy  public.rpc_rate_limit_policies%ROWTYPE;
  v_user    UUID := (SELECT auth.uid());
  v_since   TIMESTAMPTZ;
  v_headers JSONB;
  v_source  TEXT;
  v_key     TEXT;
  v_global  TEXT;
  v_visitor TEXT;
BEGIN
  SELECT * INTO v_policy FROM public.rpc_rate_limit_policies WHERE scope = p_scope;
  IF NOT FOUND THEN
    -- Un scope sans ligne ne bloque pas la RPC (une faute de frappe ne doit pas fermer le
    -- site) ; pgTAP 108 exige que chaque scope appelé ait sa ligne.
    RETURN;
  END IF;

  -- Le serveur de confiance (clé service) n'est pas un visiteur — SAUF quand il appelle
  -- POUR un visiteur et le dit : il pose alors l'IP qu'il a reçue de Vercel dans
  -- `x-nn-visitor-ip`. Seul un détenteur de la clé service atteint cette branche, donc
  -- l'en-tête n'est cru que de lui ; un anonyme qui le pose est compté comme avant.
  IF v_user IS NULL AND (SELECT auth.role()) = 'service_role' THEN
    BEGIN
      v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_headers := NULL;
    END;
    v_visitor := nullif(btrim(v_headers ->> 'x-nn-visitor-ip'), '');
    IF v_visitor IS NULL THEN
      RETURN;
    END IF;

    v_since  := clock_timestamp() - make_interval(secs => v_policy.window_seconds);
    v_key    := 'rpc:' || p_scope || ':v:' || md5(v_visitor);
    v_global := 'rpc:' || p_scope || ':anon';
    IF (SELECT count(*) FROM public.rate_limit_events
         WHERE scope_key = v_key AND created_at >= v_since) >= v_policy.anon_visitor_max THEN
      RAISE LOG 'rpc_rate_limited scope=% tier=visitor', p_scope;
      RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE = 'PT429',
        HINT = 'Trop de requêtes. Réessaie dans un instant.';
    END IF;
    IF (SELECT count(*) FROM public.rate_limit_events
         WHERE scope_key = v_global AND created_at >= v_since) >= v_policy.anon_global_max THEN
      RAISE LOG 'rpc_rate_limited scope=% tier=global', p_scope;
      RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE = 'PT429',
        HINT = 'Trop de requêtes. Réessaie dans un instant.';
    END IF;
    INSERT INTO public.rate_limit_events (scope_key) VALUES (v_key), (v_global);
    RETURN;
  END IF;

  -- Purge opportuniste : aucune fenêtre ne dépasse une heure (CHECK ci-dessus, plafond de
  -- check_rate_limit), donc rien de plus vieux ne sert.
  IF random() < 0.01 THEN
    PERFORM public.cleanup_rate_limit_events(1);
  END IF;

  v_since := clock_timestamp() - make_interval(secs => v_policy.window_seconds);

  IF v_user IS NOT NULL THEN
    v_key := 'rpc:' || p_scope || ':u:' || v_user::text;
    IF (SELECT count(*) FROM public.rate_limit_events
         WHERE scope_key = v_key AND created_at >= v_since) >= v_policy.user_max THEN
      RAISE LOG 'rpc_rate_limited scope=% tier=user', p_scope;
      RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE = 'PT429',
        HINT = 'Trop de requêtes. Réessaie dans un instant.';
    END IF;
    INSERT INTO public.rate_limit_events (scope_key) VALUES (v_key);
    RETURN;
  END IF;

  -- Anonyme. PostgREST expose les en-têtes de la requête ; hors PostgREST (psql, cron) il
  -- n'y en a pas et la source est « unknown » — un seul seau, le plus strict des cas.
  BEGIN
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_headers := NULL;
  END;
  v_source := coalesce(
    nullif(btrim(v_headers ->> 'cf-connecting-ip'), ''),
    nullif(btrim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''),
    'unknown'
  );
  v_key    := 'rpc:' || p_scope || ':ip:' || md5(v_source);
  v_global := 'rpc:' || p_scope || ':anon';

  IF (SELECT count(*) FROM public.rate_limit_events
       WHERE scope_key = v_key AND created_at >= v_since) >= v_policy.anon_source_max THEN
    RAISE LOG 'rpc_rate_limited scope=% tier=source', p_scope;
    RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE = 'PT429',
      HINT = 'Trop de requêtes. Réessaie dans un instant.';
  END IF;
  IF (SELECT count(*) FROM public.rate_limit_events
       WHERE scope_key = v_global AND created_at >= v_since) >= v_policy.anon_global_max THEN
    RAISE LOG 'rpc_rate_limited scope=% tier=global', p_scope;
    RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE = 'PT429',
      HINT = 'Trop de requêtes. Réessaie dans un instant.';
  END IF;

  -- Pas de verrou : sous concurrence le plafond peut être dépassé de quelques unités, ce
  -- qui vaut mieux que de sérialiser tous les anonymes derrière une ligne chaude.
  INSERT INTO public.rate_limit_events (scope_key) VALUES (v_key), (v_global);
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_rpc_rate_limit(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_rpc_rate_limit(TEXT) TO service_role;
