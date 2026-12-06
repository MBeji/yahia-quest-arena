// L'IP du visiteur, telle que la plateforme l'a vue à l'entrée — et l'en-tête qui la porte
// jusqu'à la borne durable de la base.
//
// POURQUOI (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md). Le
// trafic anonyme légitime arrive à PostgREST depuis les fonctions Vercel, groupé sous
// quelques IP de sortie : vu de la base, tous les visiteurs se ressemblent. Pour qu'un
// visiteur soit compté comme UN visiteur, notre serveur appelle la RPC avec la clé service et
// pose cette IP dans `VISITOR_IP_HEADER` ; `enforce_rpc_rate_limit` ne croit cet en-tête que
// de la clé service (migration 20261206110000).
//
// Vercel écrase `x-forwarded-for` à l'entrée : le client ne le choisit pas.
import { getRequest } from "@tanstack/react-start/server";

export const VISITOR_IP_HEADER = "x-nn-visitor-ip";

export function visitorIp(): string {
  try {
    const headers = getRequest()?.headers;
    const forwarded = headers?.get("x-forwarded-for");
    return forwarded?.split(",")[0]?.trim() || headers?.get("x-real-ip") || "unknown";
  } catch {
    return "unknown";
  }
}
