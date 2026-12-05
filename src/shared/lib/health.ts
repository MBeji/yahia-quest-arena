import { createPublicSupabaseClient } from "@/shared/integrations/supabase/public-client";
import { logger } from "@/shared/lib/logger";

type HealthClient = ReturnType<typeof createPublicSupabaseClient>;

/**
 * A hung database must not hang the probe: a monitor reads a timeout as "down"
 * anyway, and an endpoint that blocks is worse than one that answers "degraded".
 */
export const HEALTH_TIMEOUT_MS = 3_000;

export type PushConfiguration = "configured" | "unconfigured";

export type HealthReport = {
  status: "ok" | "degraded";
  /**
   * `auth` (stabilisation 2026-12, S1) : le service Auth répond-il ? Sans lui, plus personne ne se
   * connecte ni ne renouvelle sa session, alors que la lecture anonyme de `database` reste verte.
   */
  checks: { database: "ok" | "fail"; auth: "ok" | "fail" };
  /**
   * Étude 40, lot 1 — le canal push est-il armé sur CE déploiement ? Ne dégrade jamais
   * `status` : un site sans rappels sert toujours ses pages, et un moniteur de disponibilité
   * n'a pas à crier pour ça. C'est le nightly qui lit ce champ.
   */
  push: PushConfiguration;
  /** Short SHA of the deployment actually serving this response. */
  commit: string;
  ts: string;
};

/**
 * Probe Postgres with the cheapest anon-readable read available.
 *
 * `themes` is tiny and readable by `anon`, so this costs one index scan. It
 * answers the question a bare HTTP 200 cannot: the app can keep serving HTML
 * while the database behind it is gone — precisely the outage shape that a code
 * rollback does NOT fix (docs/prod-rollback-runbook.md § « Si le rollback ne
 * suffit pas »).
 *
 * The underlying error is never surfaced to the caller: a connection failure can
 * carry host names and DSN fragments. It goes to the log; the response says
 * "fail" and nothing more.
 */
export async function probeDatabase(
  supabase: HealthClient,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("themes")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(timeoutMs));

    if (error) {
      logger.error("Health probe: database read failed", { error });
      return false;
    }
    return true;
  } catch (error) {
    logger.error("Health probe: database unreachable", { error });
    return false;
  }
}

/**
 * Sonde le service Auth par son propre point de santé (`/auth/v1/health`, clé publique).
 *
 * POURQUOI ELLE EXISTE. `probeDatabase` lit `themes` en anonyme par PostgREST : elle ne passe par
 * aucun jeton. Le service Auth pouvait donc être arrêté — plus de connexion, plus d'inscription,
 * plus de rafraîchissement de session — pendant que `/api/health` répondait 200. Un vert qui ne
 * prouve pas qu'on peut ENTRER ne prouve pas grand-chose pour un produit à comptes.
 *
 * Même discipline que la sonde de base : bornée, et l'erreur va au journal, jamais dans la réponse.
 */
export async function probeAuth(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<boolean> {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    logger.error("Health probe: auth env missing");
    return false;
  }
  try {
    const response = await fetchImpl(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      logger.error("Health probe: auth service unhealthy", { status: response.status });
      return false;
    }
    return true;
  } catch (error) {
    logger.error("Health probe: auth service unreachable", { error });
    return false;
  }
}

/**
 * Short SHA of the running deployment. Vercel injects `VERCEL_GIT_COMMIT_SHA` at
 * build time, so this is the one reliable way to answer "which code is live
 * right now?" from outside — the check the rollback runbook asks for after
 * re-promoting a deployment, where an HTTP 200 alone proves nothing.
 *
 * Safe to expose: the repository is public, so a commit SHA discloses nothing
 * that `git log` does not.
 */
export function deploymentCommit(env: NodeJS.ProcessEnv = process.env): string {
  const sha = env.VERCEL_GIT_COMMIT_SHA;
  return sha ? sha.slice(0, 7) : "unknown";
}

/**
 * Les quatre variables SERVEUR sans lesquelles aucun rappel ne part (docs/environment-
 * variables.md § Web Push) : la paire VAPID et son contact signent l'envoi, `CRON_SECRET`
 * ouvre `/api/cron/notify` au cron de Vercel. La cinquième, `VITE_VAPID_PUBLIC_KEY`, est
 * incrustée dans le bundle client au build : elle se garde au build (`check-push-env.mjs`),
 * pas ici.
 *
 * Pourquoi ce champ existe : du 2026-06-13 au 2026-11-13, le push a été déclaré livré alors
 * qu'aucune de ces variables n'était posée en production — zéro souscription, un cron refusé
 * chaque soir en 401, et rien pour le dire (étude 40, T-1). Seule la PRÉSENCE est rendue ;
 * jamais une valeur, ni même le nom de celle qui manque.
 */
export const PUSH_SERVER_ENV_KEYS = [
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
  "CRON_SECRET",
] as const;

export function pushConfiguration(env: NodeJS.ProcessEnv = process.env): PushConfiguration {
  return PUSH_SERVER_ENV_KEYS.every((key) => (env[key] ?? "").trim().length > 0)
    ? "configured"
    : "unconfigured";
}

export function buildHealthReport(
  databaseOk: boolean,
  {
    authOk = true,
    commit = deploymentCommit(),
    now = new Date(),
    push = pushConfiguration(),
  }: { authOk?: boolean; commit?: string; now?: Date; push?: PushConfiguration } = {},
): HealthReport {
  return {
    status: databaseOk && authOk ? "ok" : "degraded",
    checks: { database: databaseOk ? "ok" : "fail", auth: authOk ? "ok" : "fail" },
    push,
    commit,
    ts: now.toISOString(),
  };
}

/**
 * 200 when healthy, 503 when not — so the dumbest possible uptime monitor works
 * on the status code alone, without parsing the body.
 */
export function healthResponse(report: HealthReport): Response {
  return new Response(JSON.stringify(report), {
    status: report.status === "ok" ? 200 : 503,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // A cached health check reports the past — worse than no check at all.
      "cache-control": "no-store, max-age=0",
    },
  });
}

/** Entry point used by `src/server.ts` for `GET /api/health`. */
export async function handleHealthRequest(): Promise<Response> {
  // Les deux sondes partent ENSEMBLE : la réponse reste bornée par un seul délai, pas par deux.
  const [databaseOk, authOk] = await Promise.all([probeDatabaseSafely(), probeAuth()]);
  return healthResponse(buildHealthReport(databaseOk, { authOk }));
}

async function probeDatabaseSafely(): Promise<boolean> {
  try {
    return await probeDatabase(createPublicSupabaseClient());
  } catch (error) {
    // readSupabaseEnv() throws when the env vars are missing — a deployment that
    // cannot build a client IS degraded, and must report so rather than 500.
    logger.error("Health probe: Supabase client unavailable", { error });
    return false;
  }
}
