import { PASS_THRESHOLD_PCT } from "@/shared/constants/gamification";

export interface NoXpResult {
  tooFast: boolean;
  /** Trop de sorties de fenêtre pendant la partie (garde d'exercice). */
  leftWindow?: boolean;
  scorePct: number;
  improved: boolean;
}

/** Les cinq phrases du catalogue (`t.quest.*`) — une par raison. */
export type NoXpReasonKey =
  "tooFast" | "leftWindow" | "underThreshold" | "notImproved" | "fallback";

/**
 * Names why an attempt earned no XP — the catalogue key of one short sentence.
 *
 * Mirrors the server-side anti-rush / anti-farm gate (XP is awarded only when
 * the attempt is not too fast, did not leave the exercise window too often,
 * scores ≥ 60%, AND beats the previous best). Order matches the server's
 * precedence: too-fast → left-window → under-threshold → not improved. Kept as a pure helper so it is unit-testable and keeps the result
 * route thin.
 */
export function noXpReasonKey(result: NoXpResult): NoXpReasonKey {
  if (result.tooFast) return "tooFast";
  if (result.leftWindow) return "leftWindow";
  if (result.scorePct < PASS_THRESHOLD_PCT) return "underThreshold";
  if (!result.improved) return "notImproved";
  return "fallback";
}

/**
 * The sentence itself, in the interface language. `{pct}` is the pass threshold
 * — the catalogue never hardcodes « 60 ».
 */
export function noXpReason(result: NoXpResult, labels: Record<NoXpReasonKey, string>): string {
  return labels[noXpReasonKey(result)].replace("{pct}", String(PASS_THRESHOLD_PCT));
}
