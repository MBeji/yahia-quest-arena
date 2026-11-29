import { PASS_THRESHOLD_PCT } from "@/shared/constants/gamification";

export interface NoXpResult {
  tooFast: boolean;
  /** Trop de sorties de fenêtre pendant la partie (garde d'exercice). */
  leftWindow?: boolean;
  scorePct: number;
  improved: boolean;
}

/**
 * Explains, in one short playful sentence, why an attempt earned no XP.
 *
 * Mirrors the server-side anti-rush / anti-farm gate (XP is awarded only when
 * the attempt is not too fast, did not leave the exercise window too often,
 * scores ≥ 60%, AND beats the previous best). Order matches the server's
 * precedence: too-fast → left-window → under-threshold → not improved. Kept as a pure helper so it is unit-testable and keeps the result
 * route thin.
 */
export function noXpReason(result: NoXpResult): string {
  if (result.tooFast) {
    return "⏱️ Trop rapide — aucune XP. Prends le temps de lire et de comprendre chaque question.";
  }
  if (result.leftWindow) {
    return "🚪 Trop de sorties de la fenêtre — aucune XP, et cette partie ne compte ni pour les étoiles ni pour valider le quiz. Reste sur la page de l'exercice du début à la fin.";
  }
  if (result.scorePct < PASS_THRESHOLD_PCT) {
    return "🎯 Sous 60 % — aucune XP. Répondre au hasard ne rapporte rien : vise la compréhension.";
  }
  if (!result.improved) {
    return "✅ Déjà maîtrisé — pas de nouvelle XP. Bats ton meilleur score sur cet exercice pour en regagner.";
  }
  return "Aucune XP gagnée cette fois.";
}
