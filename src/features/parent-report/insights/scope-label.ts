/**
 * Le nom d'un filtre du rapport parent dans la langue de l'interface (stabilisation S5d).
 * Le serveur rend `labels` (fr, en, ar, pris du parcours) ; un serveur plus ancien ou un
 * parcours sans traduction n'a que `label`, le français — on y retombe, jamais sur du vide.
 */
export type ScopeLabels = { fr: string; en?: string | null; ar?: string | null } | null;

export function scopeLabel(entry: { label: string; labels?: ScopeLabels }, locale: string): string {
  const labels = entry.labels;
  const localized = !labels
    ? null
    : locale === "ar"
      ? labels.ar
      : locale === "en"
        ? labels.en
        : labels.fr;
  return localized && localized.trim() !== "" ? localized : entry.label;
}
