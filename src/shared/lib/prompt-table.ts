/**
 * Les tableaux et les blocs de code dans un champ de question.
 *
 * Un énoncé n'est pas du Markdown, mais un énoncé de sciences ou de statistiques porte souvent
 * un tableau de données, et le corpus l'écrit sous la seule forme que ses auteurs connaissent :
 * `| a | b |` puis `|---|---|`. Rendu en texte brut, l'élève lisait les barres et les tirets.
 *
 * La reconnaissance est stricte — une ligne d'en-tête, SA ligne de séparation, des lignes au
 * même nombre de cellules — parce qu'une barre verticale est d'abord une valeur absolue :
 * `|x − 1| = 4` et `|2π − 6|` ne doivent jamais devenir des cellules.
 *
 * Un bloc de code s'écrit comme dans un cours, entre deux lignes ``` : en Python le retrait FAIT
 * le programme, or un énoncé rendu ligne à ligne le perdait. Le code entre accents graves au
 * milieu d'une phrase, lui, n'est toujours pas rendu.
 */
export type PromptBlock =
  | { kind: "line"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] };

/** Un bloc de code REFERMÉ, ses deux lignes ``` comprises. Non refermé, il reste du texte. */
const CODE_BLOCK = /^```[a-z]*[ \t]*\n([\s\S]*?)^```[ \t]*$/gm;

/** Le champ porte-t-il un bloc de code refermé ? */
export function hasCodeBlock(text: string): boolean {
  return withoutCodeBlocks(text) !== text;
}

/** Le champ sans ses blocs de code : ce que les règles de texte ont à juger. */
export function withoutCodeBlocks(text: string): string {
  return text.replace(CODE_BLOCK, "");
}

const SEPARATOR = /^\|(?:\s*:?-+:?\s*\|)+$/;

/** Les cellules d'une ligne `| a | b |`, ou `null` si la ligne n'a pas cette forme. */
function cellsOf(line: string | undefined): string[] | null {
  const row = line?.trim() ?? "";
  if (row.length < 3 || !row.startsWith("|") || !row.endsWith("|")) return null;
  return row
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

/** Une ligne de séparation `|---|---|` : affichée telle quelle, elle n'a de sens pour personne. */
export function isTableSeparator(line: string): boolean {
  return SEPARATOR.test(line.trim());
}

/** Découpe un champ en lignes non vides, en tableaux et en blocs de code, dans l'ordre. */
export function splitPromptBlocks(text: string): PromptBlock[] {
  const blocks: PromptBlock[] = [];
  let from = 0;
  for (const match of text.matchAll(CODE_BLOCK)) {
    blocks.push(...splitTextBlocks(text.slice(from, match.index)));
    blocks.push({ kind: "code", text: match[1].replace(/\n$/, "") });
    from = match.index + match[0].length;
  }
  return [...blocks, ...splitTextBlocks(text.slice(from))];
}

function splitTextBlocks(text: string): PromptBlock[] {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const blocks: PromptBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const header = cellsOf(lines[i]);
    const separator = lines[i + 1] ?? "";
    if (
      header &&
      !isTableSeparator(lines[i]) &&
      isTableSeparator(separator) &&
      cellsOf(separator)?.length === header.length
    ) {
      const rows: string[][] = [];
      let next = i + 2;
      while (next < lines.length && !isTableSeparator(lines[next + 1] ?? "")) {
        const cells = cellsOf(lines[next]);
        if (cells?.length !== header.length) break;
        rows.push(cells);
        next += 1;
      }
      if (rows.length > 0) {
        blocks.push({ kind: "table", header, rows });
        i = next;
        continue;
      }
    }
    blocks.push({ kind: "line", text: lines[i] });
    i += 1;
  }
  return blocks;
}
