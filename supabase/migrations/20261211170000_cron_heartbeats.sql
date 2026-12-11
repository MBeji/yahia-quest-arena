-- =========================================================
-- Battements des crons de l'application — stabilisation 2026-12, R1f
-- (docs/stabilisation-2026-12/exploitation-run.md, « Livré par R1f »)
-- ---------------------------------------------------------
-- POURQUOI. La garde du push (`push-cron-watch.yml`) ne lisait la réponse du cron
-- `/api/cron/notify` que dans les enregistrements de requêtes de Vercel, gardés 12 h. Le
-- planificateur de GitHub ne lui livre qu'un à trois créneaux par jour, à des heures
-- quelconques : les 10 et 11 décembre, aucun n'est tombé dans la fenêtre, et la garde a rougi
-- sans rien avoir mesuré (#1445). Une preuve qui expire en 12 h ne se lit pas avec une horloge
-- qui a des trous de 24 h.
--
-- CE QUE POSE CETTE MIGRATION (ADDITIVE : une table, une fonction) :
--  1. `cron_heartbeats` — une ligne par cron : dernier passage, son statut HTTP, son résumé
--     (compteurs, jamais d'identifiant d'élève), et le dernier passage réussi. Serveur seul :
--     RLS activée sans politique, aucun droit pour anon ni authenticated.
--  2. `record_cron_heartbeat(job, status, summary)` — l'écriture, réservée à service_role.
--     Un échec ne remplace jamais la date du dernier succès : la garde peut dire « dernier
--     envoi réel le … » même un soir rouge.
-- Lecture par la garde : `PROD_SUPABASE_DB_URL` (secret existant, lecture seule de fait).
-- pgTAP : supabase/tests/125_cron_heartbeats.test.sql.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.cron_heartbeats (
  job          TEXT PRIMARY KEY CHECK (job ~ '^[a-z][a-z0-9-]{0,62}$'),
  last_run_at  TIMESTAMPTZ NOT NULL,
  last_status  INT NOT NULL CHECK (last_status BETWEEN 100 AND 599),
  last_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_ok_at   TIMESTAMPTZ
);

COMMENT ON TABLE public.cron_heartbeats IS
  'Dernier passage de chaque cron applicatif (statut HTTP, résumé chiffré) : la preuve durable lue par les gardes, à toute heure. Serveur seul.';

ALTER TABLE public.cron_heartbeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cron_heartbeats FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cron_heartbeats TO service_role;

CREATE OR REPLACE FUNCTION public.record_cron_heartbeat(
  p_job     TEXT,
  p_status  INT,
  p_summary JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.cron_heartbeats AS h (job, last_run_at, last_status, last_summary, last_ok_at)
  VALUES (p_job, now(), p_status, coalesce(p_summary, '{}'::jsonb),
          CASE WHEN p_status BETWEEN 200 AND 299 THEN now() END)
  ON CONFLICT (job) DO UPDATE
    SET last_run_at  = EXCLUDED.last_run_at,
        last_status  = EXCLUDED.last_status,
        last_summary = EXCLUDED.last_summary,
        last_ok_at   = coalesce(EXCLUDED.last_ok_at, h.last_ok_at);
END;
$$;

COMMENT ON FUNCTION public.record_cron_heartbeat(TEXT, INT, JSONB) IS
  'Enregistre le passage d''un cron applicatif ; un statut hors 2xx garde la date du dernier succès. service_role seul.';

REVOKE ALL ON FUNCTION public.record_cron_heartbeat(TEXT, INT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cron_heartbeat(TEXT, INT, JSONB) TO service_role;
