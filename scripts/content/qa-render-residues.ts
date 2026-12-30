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
 *  - flèche à contresens en arabe            → pointe en arrière (« عشب → أرنب » : du lapin vers l'herbe)
 */
import { isolateLtrRuns } from "../../src/shared/lib/bidi.ts";
import {
  isTableSeparator,
  splitPromptBlocks,
  withoutCodeBlocks,
} from "../../src/shared/lib/prompt-table.ts";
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
 * Une flèche se dessine telle qu'écrite (le bidi ne miroite pas les flèches), mais ce qui l'entoure
 * change de sens. Dans la phrase arabe on lit de droite à gauche : `←` avance, `→` montre le mot
 * d'AVANT. Dans une formule, que le renderer isole de gauche à droite, c'est l'inverse : `1 ← 2 ← 4`
 * se lit « 4, puis 2, puis 1 ». Plus de 500 au corpus le 2026-12-26, dont des chaînes alimentaires
 * où l'élève qui suivait les flèches choisissait la réponse fausse.
 *
 * Le jugement est celui de l'écran : on isole le texte avec la fonction même de l'application, puis
 * on regarde si la flèche est dans un isolat. Hors jugement : la flèche NOMMÉE (`السهم (←)`) et le
 * bloc `$$` qui commence en latin, que la feuille de style pose de gauche à droite.
 */
const ARROW = /[←→⟵⟶⟸⟹⇐⇒]/u;
const LEFT_ARROW = /[←⟵⟸⇐]/u;
/** Parcours publics non repris (décision du propriétaire, 2026-12-25) : à retirer une fois corrigés. */
const ARROWS_ON_HOLD = new Set(["fiqh", "iq-training-ar", "culture-generale-dungeon-ar"]);

/** Le message si `line` porte une flèche à contresens, sinon `null`. */
function backwardArrow(line: string, where: string): string | null {
  if (!ARROW.test(line)) return null;
  if (ARROWS_ON_HOLD.has(where.split("/")[0]) || /^\s*\$\$\s*[A-Za-z]/u.test(line)) return null;
  // Au rendu, chaque cellule d'un tableau est un texte à part, et les marques d'emphase ont disparu.
  for (const cell of line.trim().startsWith("|") ? line.split("|") : [line]) {
    if (!/\p{Script=Arabic}/u.test(cell)) continue; // cellule de notation pure : posée en latin
    const chars = [...isolateLtrRuns(cell.replace(/[*_]{1,2}/g, ""))];
    let depth = 0;
    for (const [i, char] of chars.entries()) {
      if (char === "\u2066") depth += 1;
      else if (char === "\u2069") depth -= 1;
      else if (ARROW.test(char) && !(chars[i - 1] === "(" && chars[i + 1] === ")")) {
        if (depth === 0 && !LEFT_ARROW.test(char))
          return `\`${char}\` next to an Arabic word points backwards on screen — write \`←\` (\`⟸\`, \`⇐\`), the reading direction`;
        if (depth > 0 && LEFT_ARROW.test(char))
          return `\`${char}\` between two numbers or formulas points backwards on screen — write \`→\` (\`⟹\`, \`⇒\`)`;
      }
    }
  }
  return null;
}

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
    // Les blancs qui suivent le `|` restent DANS son groupe : à nu, `[ \t]+\|?[ \t]*` se partage une
    // suite de n blancs de n façons, et `withoutSvg` fait d'une figure une ligne de milliers de
    // blancs — ce seul motif prenait les deux tiers de `content:qa` (2026-12-30).
    if (/^[ \t]+(?:\|[ \t]*)?:?-{3,}:?[ \t]*\|/.test(line))
      err(n, "an indented table is not rendered — start the table at column 0");
    const directive = /^:::[ \t]+[a-z]+[ \t]+(.*)$/.exec(line);
    if (directive && /\*\*|`/.test(directive[1]))
      err(n, "a directive title/caption is plain text — no `**` or backtick in it");
    if (hasInvisible(line))
      err(n, "invisible/control character (only LRM, RLM, ZWJ, ZWNJ are allowed)");
    if (EASTERN_DIGIT.test(line))
      err(n, "Eastern Arabic digit — the product uses Western digits everywhere");
    const arrow = backwardArrow(line, where);
    if (arrow) err(n, arrow);
  });
  if (fence) err(fenceLine, "a ``` code block is opened and never closed");
  return flags;
}

/** Un champ de question (énoncé, option, explication…) : pas de Markdown rendu, pas d'invisible. */
export function auditFieldResidues(text: string, where: string): Flag[] {
  const t = withoutSvg(text);
  const flags: Flag[] = [];
  const err = (msg: string) => flags.push({ level: "error", where, msg });
  if (/`/.test(withoutCodeBlocks(t)))
    err(
      "backtick is not rendered in a question field — write the text plainly, or put the code in a block between two ``` lines",
    );
  if (hasInvisible(t)) err("invisible/control character in a question field");
  if (EASTERN_DIGIT.test(t))
    err("Eastern Arabic digit — the product uses Western digits everywhere");
  const arrow = t
    .split("\n")
    .map((line) => backwardArrow(line, where))
    .find(Boolean);
  if (arrow) err(arrow);
  if (splitPromptBlocks(t).some((block) => block.kind === "line" && isTableSeparator(block.text)))
    err("a table is displayed as raw `|---|` text — one header, one separator, same cell count");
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
