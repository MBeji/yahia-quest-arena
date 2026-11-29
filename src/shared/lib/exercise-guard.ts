import { useCallback, useEffect, useRef, useState } from "react";
import {
  GUARD_MIN_AWAY_MS,
  GUARD_MIN_PAGE_LEAVE_MS,
  GUARD_NO_REWARD_DEPARTURES,
} from "@/shared/constants/gamification";
import { readLocal, writeLocal } from "@/shared/lib/safe-storage";

// =============================================================================
// Garde d'exercice — ce que le navigateur peut faire contre « je copie l'énoncé
// dans un assistant IA et je reviens saisir la réponse » (besoin du propriétaire,
// 2026-11-29).
//
// Honnête sur la portée. Un site ne peut PAS empêcher d'ouvrir une autre fenêtre,
// ni voir un téléphone posé à côté de l'écran, ni bloquer une capture d'écran. Ce
// qu'il peut :
//   1. rendre la copie coûteuse — copier, couper, coller, menu contextuel,
//      glisser-déposer, impression et raccourcis associés sont neutralisés pendant
//      la partie (la sélection est coupée par la zone, en CSS) ;
//   2. masquer la question dès que la fenêtre perd le focus — deux fenêtres côte à
//      côte ne se lisent plus en même temps ;
//   3. compter les sorties et le dire — à l'élève à son retour, au serveur pour que
//      le compte survive au rechargement (`record_session_departure`), et à la note :
//      à partir de `GUARD_NO_REWARD_DEPARTURES` sorties la partie ne rapporte plus rien.
//
// Tout ce qui vit ici est contournable par un client modifié : c'est une friction
// honnête pour l'élève qui utilise l'application telle qu'elle est servie, pas un
// coffre. Le coffre reste au serveur — la clé de correction n'y sort jamais.
// =============================================================================

/** Raccourcis Ctrl/⌘ neutralisés : imprimer, enregistrer, voir la source, tout sélectionner. */
const BLOCKED_COMBO_KEYS = new Set(["p", "s", "u"]);

/** La cible est-elle un champ où l'élève saisit sa propre réponse ? */
export function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("input, textarea, [contenteditable='true']") !== null
  );
}

/**
 * Ce raccourci clavier doit-il être neutralisé pendant une partie ? `Ctrl/⌘ + C/X/V`
 * n'y figurent pas : ils passent par les événements `copy`/`cut`/`paste`, bloqués à part
 * (ce qui couvre aussi le menu du navigateur). `Ctrl/⌘ + A` reste permis dans un champ
 * de saisie : l'élève doit pouvoir remplacer sa propre réponse.
 */
export function isBlockedShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  target: EventTarget | null;
}): boolean {
  if (!event.ctrlKey && !event.metaKey) return false;
  const key = event.key.toLowerCase();
  if (BLOCKED_COMBO_KEYS.has(key)) return true;
  return key === "a" && !isEditableTarget(event.target);
}

/** Une absence de cette durée est-elle une sortie comptée ? */
export function isCountedDeparture(awayMs: number): boolean {
  return awayMs >= GUARD_MIN_AWAY_MS;
}

/**
 * LA MARQUE D'ABSENCE. Quitter la PAGE dans le même onglet (taper une autre adresse, puis
 * « Retour ») ou fermer l'onglet détruit la page : aucun « retour » ne s'y produit, et la
 * sortie passerait inaperçue. L'appareil retient donc, tant que la fenêtre est quittée,
 * « partie + instant du départ » ; la page qui rouvre la MÊME partie la lit et compte la
 * sortie. Une seule clé, écrasée à chaque absence ; rien d'autre n'est retenu, rien n'est
 * envoyé. Stockage refusé ⇒ pas de marque, la garde vit sans (`safe-storage`).
 */
export const GUARD_AWAY_KEY = "na9ra.guard-away";

/** L'instant du départ retenu pour CETTE partie, ou `null` (autre partie, marque illisible). */
export function readAwayMark(sessionKey: string | null, raw: string | null): number | null {
  if (!sessionKey || !raw) return null;
  const cut = raw.lastIndexOf("|");
  if (cut < 0 || raw.slice(0, cut) !== sessionKey) return null;
  const since = Number(raw.slice(cut + 1));
  return Number.isFinite(since) && since > 0 ? since : null;
}

/**
 * Un départ de page de cette durée est-il une sortie comptée ? Seuil plus haut que celui
 * d'une perte de focus : un simple rechargement détruit aussi la page, et sur un réseau
 * lent il dure plusieurs secondes — il ne doit pas coûter une sortie.
 */
export function isCountedPageLeave(awayMs: number): boolean {
  return awayMs >= GUARD_MIN_PAGE_LEAVE_MS;
}

/** Où en est la partie, vu du seuil de sanction — pilote le message du retour. */
export type GuardStage = "clean" | "warned" | "last-warning" | "no-reward";

export function guardStage(departures: number): GuardStage {
  if (departures <= 0) return "clean";
  if (departures >= GUARD_NO_REWARD_DEPARTURES) return "no-reward";
  if (departures === GUARD_NO_REWARD_DEPARTURES - 1) return "last-warning";
  return "warned";
}

export interface ExerciseGuardOptions {
  /** La garde n'agit que pendant la partie : session ouverte, résultat pas encore rendu. */
  active: boolean;
  /** Identité de la partie — le compte local repart de zéro quand elle change. */
  sessionKey: string | null;
  /**
   * Déclare une sortie comptée. Rend le total que le serveur retient pour la partie
   * (il survit au rechargement, pas le compte local), ou `null` s'il ne le sait pas.
   */
  onDeparture?: (awaySeconds: number) => Promise<number | null>;
}

export interface ExerciseGuardState {
  /** La fenêtre n'a pas le focus : la question doit être masquée. */
  away: boolean;
  /** Sorties comptées pour cette partie. */
  departures: number;
  /** Une sortie vient d'être comptée et l'élève ne l'a pas encore acquittée. */
  notice: boolean;
  acknowledge: () => void;
}

/**
 * Branche la garde sur le document tant que `active` est vrai. Sûr pour le SSR :
 * tout vit dans un effet client. Les écouteurs sont posés sur `document`/`window`,
 * pas sur la zone de jeu : la copie est un geste de page (menu du navigateur,
 * raccourci), et une sélection peut déborder de la zone.
 */
export function useExerciseGuard({
  active,
  sessionKey,
  onDeparture,
}: ExerciseGuardOptions): ExerciseGuardState {
  const [away, setAway] = useState(false);
  const [departures, setDepartures] = useState(0);
  const [notice, setNotice] = useState(false);
  const awaySinceRef = useRef<number | null>(null);
  const onDepartureRef = useRef(onDeparture);
  onDepartureRef.current = onDeparture;

  // Une partie neuve ne porte pas les sorties de la précédente.
  useEffect(() => {
    awaySinceRef.current = null;
    setAway(false);
    setDepartures(0);
    setNotice(false);
  }, [sessionKey]);

  const countDeparture = useCallback((awayMs: number) => {
    setDepartures((n) => n + 1);
    setNotice(true);
    const report = onDepartureRef.current;
    if (!report) return;
    // Meilleure tentative : hors ligne, le compte local continue seul. Le total du
    // serveur ne fait que REMONTER le compte affiché (partie reprise après un
    // rechargement) — il ne l'abaisse jamais.
    void report(Math.round(awayMs / 1000))
      .then((serverTotal) => {
        if (typeof serverTotal === "number") setDepartures((n) => Math.max(n, serverTotal));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!active || typeof document === "undefined") return;

    // La page précédente a été détruite pendant une absence (autre adresse dans le même
    // onglet, onglet fermé) : la marque qu'elle a laissée pour CETTE partie vaut une sortie.
    const leftAt = readAwayMark(sessionKey, readLocal(GUARD_AWAY_KEY));
    if (leftAt !== null) {
      writeLocal(GUARD_AWAY_KEY, "");
      const goneMs = Date.now() - leftAt;
      if (isCountedPageLeave(goneMs)) countDeparture(goneMs);
    }

    const beginAway = () => {
      if (awaySinceRef.current !== null) return;
      const now = Date.now();
      awaySinceRef.current = now;
      if (sessionKey) writeLocal(GUARD_AWAY_KEY, `${sessionKey}|${now}`);
      setAway(true);
    };
    const endAway = () => {
      const since = awaySinceRef.current;
      if (since === null) return;
      awaySinceRef.current = null;
      if (sessionKey) writeLocal(GUARD_AWAY_KEY, "");
      setAway(false);
      const awayMs = Date.now() - since;
      if (isCountedDeparture(awayMs)) countDeparture(awayMs);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") beginAway();
      else if (document.hasFocus()) endAway();
    };
    // `blur` se déclenche aussi quand le focus entre dans un cadre de la page : la
    // fenêtre n'est réellement quittée que si le document n'a plus le focus.
    const onBlur = () => {
      if (!document.hasFocus()) beginAway();
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") endAway();
    };

    const block = (event: Event) => event.preventDefault();
    const onKeyDown = (event: KeyboardEvent) => {
      if (isBlockedShortcut(event)) event.preventDefault();
    };
    // La touche « Impr. écran » ne se bloque pas ; elle se voit, et compte comme une sortie.
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "PrintScreen") countDeparture(0);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      // La partie se termine pendant une absence : rien à compter, rien à masquer.
      if (awaySinceRef.current !== null && sessionKey) writeLocal(GUARD_AWAY_KEY, "");
      awaySinceRef.current = null;
      setAway(false);
    };
  }, [active, sessionKey, countDeparture]);

  const acknowledge = useCallback(() => setNotice(false), []);

  return { away, departures, notice, acknowledge };
}
