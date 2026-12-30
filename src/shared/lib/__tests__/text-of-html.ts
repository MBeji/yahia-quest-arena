/** Le texte que lit l'élève : celui d'un vrai analyseur HTML, pas d'un retrait de balises. */
export function textOfHtml(html: string): string {
  return new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
}
