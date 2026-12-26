/**
 * Résidus de rendu — la garde du chantier « Stabilisation » (axe C1, 2026-12-02).
 *
 * Le moteur n'affiche que ce que son renderer sait lire. Tout le reste apparaît TEL QUEL à
 * l'élève, sur un téléphone : des `&gt;`, des `**`, des `` ` ``, un `:::`. Le balayage du
 * 2026-12-02 (renderLesson/renderSummary réels, 1 072 chapitres) en a trouvé 250 sans
 * qu'aucun gate ne les voie : ce module est le contrôle statique qui les aurait arrêtés.
 *
 * Il lit le TEXTE SOURCE (pas de DOM, donc il tourne dans `content:qa` comme les autres) et ne
 * juge que la FORME. Tout est en erreur : ce sont des défauts mécaniques, à zéro au corpus.
 *
 * Règles (une par défaut observé) :
 *  - `>` seul sur une ligne                 → affiché « > »
 *  - titre `####`+                          → le moteur ne rend que h1-h3
 *  - bloc ``` non refermé / backtick orphelin → affiché tel quel (le code est rendu depuis le 2026-12-02)
 *  - tableau en citation (`> |`) ou indenté → le tableau n'est pas reconnu
 *  - `**` ou backtick dans le titre/la légende d'une directive `::: type …` → non interprété
 *  - caractère invisible/de contrôle (hors LRM, RLM, ZWJ, ZWNJ) ou chiffre arabo-indien
 *  - `→` entre deux mots arabes              → pointe en arrière (« عشب → أرنب » : du lapin vers l'herbe)
 */
import type { Flag } from "./qa-checks.ts";

const SVG = /<svg[\s\S]*?<\/svg>/gi;
/** Contrôles C0 (hors tab, LF, CR), DEL, trait d'union conditionnel, espaces de largeur nulle, marques bidi forcées. */
const hasInvisible = (t: string): boolean =>
  [...t].some((ch) => {
    const c = ch.codePointAt(0) ?? 0;
    return (
      (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) ||
      c === 0x7f ||
      c === 0xad ||
      c === 0x200b ||
      (c >= 0x202a && c <= 0x202e) ||
      (c >= 0x2060 && c <= 0x2064) ||
      (c >= 0x2066 && c <= 0x2069) ||
      c === 0xfeff
    );
  });
const EASTERN_DIGIT = /[٠-٩۰-۹]/;

/**
 * Une flèche `→` entre deux mots arabes. Elle se dessine telle qu'écrite (le bidi ne miroite pas
 * les flèches) dans une phrase qui va de droite à gauche : elle montre donc le mot d'AVANT. 257
 * au corpus le 2026-12-26, dont des chaînes alimentaires où l'élève qui suivait les flèches
 * choisissait la réponse fausse. Un chiffre ou une lettre latine voisine en fait une flèche de
 * formule, que le renderer isole de gauche à droite : elle n'est pas jugée ici.
 */
const BACKWARD_ARROW =
  /\p{Script=Arabic}[^\p{L}\p{N}\n←→⇐⇒]*[→⟶][^\p{L}\p{N}\n←→⇐⇒]*\p{Script=Arabic}/u;
/** Parcours publics non repris (décision du propriétaire, 2026-12-25) : à retirer une fois corrigés. */
const ARROWS_ON_HOLD = new Set(["fiqh", "iq-training-ar"]);
const hasBackwardArrow = (t: string, where: string): boolean =>
  BACKWARD_ARROW.test(t) && !ARROWS_ON_HOLD.has(where.split("/")[0]);
const BACKWARD_ARROW_MSG =
  "`→` between two Arabic words points backwards on screen — write `←` (reading direction)";

/** Texte hors figures SVG, même nombre de lignes (les numéros de ligne restent justes). */
function withoutSvg(text: string): string {
  return text.replace(SVG, (m) => m.replace(/[^\n]/g, " "));
}

export function auditRenderResidues(text: string, where: string): Flag[] {
  const flags: Flag[] = [];
  const err = (line: number | null, msg: string) =>
    flags.push({ level: "error", where: line ? `${where} (l.${line})` : where, msg });
  const lines = withoutSvg(text).split("\n");

  let fence = false;
  let fenceLine = 0;
  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.replace(/\r$/, "");
    // Dans un bloc ``` le texte est du code : aucune des règles de Markdown ne s'y applique.
    if (/^```/.test(line)) {
      fence = !fence;
      fenceLine = n;
      return;
    }
    if (fence) return;
    if (/^>[ \t]*$/.test(line)) err(n, "a lone `>` line is displayed as text — use a blank line");
    if (/^#{4,}[ \t]/.test(line))
      err(n, "heading level 4+ is not rendered (only # to ###) — use ###");
    if ((line.match(/`/g) ?? []).length % 2 === 1)
      err(n, "an unpaired backtick is displayed as text — close the inline code or remove it");
    if (/^>[ \t]*\|/.test(line))
      err(n, "a table inside a quote is not rendered — put the table outside the `>`");
    if (/^[ \t]+\|?[ \t]*:?-{3,}:?[ \t]*\|/.test(line))
      err(n, "an indented table is not rendered — start the table at column 0");
    const directive = /^:::[ \t]+[a-z]+[ \t]+(.*)$/.exec(line);
    if (directive && /\*\*|`/.test(directive[1]))
      err(n, "a directive title/caption is plain text — no `**` or backtick in it");
    if (hasInvisible(line))
      err(n, "invisible/control character (only LRM, RLM, ZWJ, ZWNJ are allowed)");
    if (EASTERN_DIGIT.test(line))
      err(n, "Eastern Arabic digit — the product uses Western digits everywhere");
    if (hasBackwardArrow(line, where)) err(n, BACKWARD_ARROW_MSG);
  });
  if (fence) err(fenceLine, "a ``` code block is opened and never closed");
  return flags;
}

/** Un champ de question (énoncé, option, explication…) : pas de Markdown rendu, pas d'invisible. */
export function auditFieldResidues(text: string, where: string): Flag[] {
  const t = withoutSvg(text);
  const flags: Flag[] = [];
  const err = (msg: string) => flags.push({ level: "error", where, msg });
  if (/`/.test(t)) err("backtick is not rendered in a question field — write the text plainly");
  if (hasInvisible(t)) err("invisible/control character in a question field");
  if (EASTERN_DIGIT.test(t))
    err("Eastern Arabic digit — the product uses Western digits everywhere");
  if (hasBackwardArrow(t, where)) err(BACKWARD_ARROW_MSG);
  return flags;
}

function walkStrings(o: unknown, path: string, cb: (p: string, s: string) => void): void {
  if (typeof o === "string") cb(path, o);
  else if (Array.isArray(o)) o.forEach((v, i) => walkStrings(v, `${path}[${i}]`, cb));
  else if (o && typeof o === "object")
    for (const [k, v] of Object.entries(o)) walkStrings(v, path ? `${path}.${k}` : k, cb);
}

/** Tous les champs texte du quiz et des exercices d'un chapitre. */
export function auditQuestionFieldResidues(
  chapter: { quiz: unknown; exercises: { slug: string; data: unknown }[] },
  where: string,
): Flag[] {
  const flags: Flag[] = [];
  walkStrings(chapter.quiz, "", (p, s) =>
    flags.push(...auditFieldResidues(s, `${where}/quiz ${p}`)),
  );
  for (const ex of chapter.exercises)
    walkStrings(ex.data, "", (p, s) =>
      flags.push(...auditFieldResidues(s, `${where}/${ex.slug} ${p}`)),
    );
  return flags;
}
