/**
 * « RELIER MON ENFANT » (2026-12-29) — les textes du parent qui n'a encore aucun enfant relié : le
 * message qu'il envoie, et le bouton qui range dans son espace le bilan que son enfant lui renvoie.
 *
 * Hors de `TranslationKeys` et hors de `parent/`, comme `invite.types.ts` et pour la même raison
 * mesurée (`perf:budget`, et `i18n-parent` à son plafond) : ces lignes se chargent avec la carte.
 *
 * REGISTRE : le parent est vouvoyé ; le MESSAGE, lui, tutoie — c'est le parent qui parle à son enfant.
 */
export type LinkChildTranslations = {
  title: string;
  /** Les trois gestes, dans l'ordre. Le deuxième cite le bouton de l'élève, le troisième `keepCta`. */
  steps: readonly [string, string, string];
  cta: string;
  /** L'enfant n'a pas encore de compte, ou se sert du même appareil. */
  noAccount: string;
  /** Le message envoyé — un seul gabarit : {url}. Il cite le bouton de l'élève. */
  text: string;
  /** Confirmation quand le message a été COPIÉ (ni feuille de partage, ni WhatsApp). */
  copied: string;
  /** Sur le bilan ouvert par un lien, à un parent connecté : le garder dans son espace. */
  keepBody: string;
  keepCta: string;
};
