/**
 * Le renvoi positionnel : une explication qui désigne une option par sa LETTRE.
 *
 * Toutes les surfaces mélangent les options à l'affichage (`shuffleOptions`) : la lettre
 * `(b)` que l'auteur voyait n'est pas celle que l'élève voit. « الخطأ الشائع (b): نسيان الحدّ
 * الأوسط » envoie donc l'élève sur une option au hasard — l'explication, le seul endroit où
 * il apprend de son erreur, lui ment. L'audit de l'arabe 8ᵉ l'a trouvé dans une question sur
 * cinq des chapitres relus (corpus #531 → #555) ; mesuré le 2026-09-27 sur tout le corpus :
 * environ 300 questions.
 *
 * Le remède est de CITER le texte de l'option. Contrôle `error` depuis que le corpus est à
 * zéro (stabilisation 2026-12, C1b : 265 explications réécrites) : le défaut ne revient pas.
 *
 * Les faux amis écartés, parce qu'ils sont la notation, pas un renvoi :
 *  - une lettre collée à ce qui la précède (`f′(a)`, `arg(a)`, `(f⁻¹)′(7)`) : un argument ;
 *  - une MAJUSCULE (`(B)`) : un point ;
 *  - `(d)` en géométrie : une droite (`(d) ∥ (d′)`), d'où l'exemption des chapitres spatiaux ;
 *  - une lettre qui n'est l'identifiant d'aucune option de la question ;
 *  - une lettre que l'énoncé ou une option écrit elle-même entre parenthèses (`le solide (A)`,
 *    `(ج) ∥ (ر)`, `la droite (d)`) : c'est un nom que la question a défini, pas un renvoi.
 */

import type { Flag } from "./qa-checks.ts";

/** Les lettres arabes d'énumération, ramenées aux identifiants d'option. */
const ARABIC_LETTER: Record<string, string> = { أ: "a", ب: "b", ج: "c", د: "d" };

/**
 * `(b)` ou `(ج)` isolé, ou « option b / réponse b / choix b / answer b / piège b ». Le
 * look-behind écarte l'argument de fonction (`f(a)`) et l'indice (`x²(a)`) ; la casse est
 * tenue (pas de drapeau `i`) pour qu'un point `(B)` ne passe pas pour l'option `b`.
 */
const POSITIONAL =
  /(?<![\p{L}\p{N}′″‴’'⁻¹²³)\]])\(([a-f]|[أبجد])\)|\b(?:[Oo]ption|[Rr]éponse|[Aa]nswer|[Cc]hoice|[Cc]hoix|[Pp]iège|Trap)\s+\(?([a-f])\)?(?![\p{L}\p{N}’'])(?!\s*[=<>≤≥≈∈])/gu;

/** Un nom de droite ou de segment juste avant : `المستقيم (d)`, `la droite (d)`. */
const GEOMETRY_NAME = /(?:droite|segment|axe|line|المستقيم|مستقيم|محور|قطعة)\s*$/iu;

export function auditPositionalOptionRef(
  q: {
    explanation: string;
    prompt?: string;
    options: ReadonlyArray<{ id: string; text?: string }>;
  },
  where: string,
  spatial: boolean,
): Flag[] {
  const ids = new Set(q.options.map((o) => o.id.toLowerCase()));
  // Les noms que la question définit elle-même : `(d)` dans l'énoncé ou dans une option.
  const defined = `${q.prompt ?? ""}\n${q.options.map((o) => o.text ?? "").join("\n")}`;
  for (const m of q.explanation.matchAll(POSITIONAL)) {
    const raw = m[1] ?? m[2];
    const letter = ARABIC_LETTER[raw] ?? raw;
    if (!ids.has(letter)) continue;
    if (spatial && m[1] && letter === "d") continue;
    if (m[1] && defined.includes(`(${m[1]})`)) continue;
    const before = q.explanation.slice(Math.max(0, (m.index ?? 0) - 14), m.index);
    if (GEOMETRY_NAME.test(before)) continue;
    return [
      {
        level: "error",
        where,
        msg: `explanation points at an option by its letter ("${m[0].trim()}") — options are shuffled on screen, quote the option's text instead`,
      },
    ];
  }
  return [];
}
