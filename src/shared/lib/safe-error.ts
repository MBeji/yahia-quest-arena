import { logger } from "./logger";
import { RATE_LIMITED_CODE } from "@/shared/lib/client-error-codes";

/**
 * Extract a human-useful string from an unknown thrown value. Handles `Error`,
 * strings, and plain objects carrying a string `message` (e.g. a Supabase
 * `PostgrestError`, which is NOT an `Error` instance) — falling back to JSON so a
 * plain object never degrades to the useless `String(obj)` = "[object Object]".
 */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

/**
 * L'erreur vient-elle de la borne durable des RPC (`enforce_rpc_rate_limit`,
 * audit S-1) ? Elle lève `SQLSTATE PT429`, message `RATE_LIMITED`, que PostgREST
 * rend en HTTP 429.
 */
export function isRateLimitedError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === "PT429" || message === "RATE_LIMITED";
}

/**
 * Refus de cadence, côté serveur, dit au client par le code stable `RATE_LIMITED`
 * (que `error-message.ts` traduit dans la langue de l'élève) et journalisé en `warn`,
 * sans donnée personnelle : un faux positif (adresse partagée, CGNAT) se voit au journal
 * sans compter comme une panne.
 */
export function failRateLimited(context: string): never {
  logger.warn(`${context}: rate limited`);
  throw new Error(RATE_LIMITED_CODE);
}

/**
 * Journalise l'erreur, puis lève une erreur sûre pour le client. Un refus de cadence
 * part en code `RATE_LIMITED`, jamais en phrase : chaque écran le traduit
 * (`userFacingError`) dans la langue de l'élève (stabilisation S5e).
 */
export function failWithClientError(context: string, error: unknown, clientMessage: string): never {
  // Un refus de cadence n'est ni une panne ni une erreur générique : l'appelant
  // doit lire « trop de requêtes », et le journal ne doit pas le compter comme
  // une erreur serveur.
  if (isRateLimitedError(error)) failRateLimited(context);
  logger.error(context, { error: errorMessage(error) });
  throw new Error(clientMessage);
}
