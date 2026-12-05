/**
 * Le texte d'un catalogue tel que Testing Library le lit dans le DOM.
 *
 * `getByText` / `findByText` / `getByPlaceholderText`… normalisent le texte du NŒUD (espaces
 * repliées, U+00A0 → espace ordinaire) mais comparent ensuite à la chaîne cherchée TELLE
 * QUELLE. Or le français des catalogues porte des espaces insécables (devant `? ! : ; » %`).
 * Sans ce passage, `getByText(fr.x.y)` ne trouve jamais un libellé qui en contient une.
 *
 * À ne PAS utiliser pour `toBe`, `toHaveBeenCalledWith`, `textContent` ou le `name` de
 * `getByRole` : ces comparaisons-là voient la valeur brute, insécable comprise.
 */
export function shown(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
