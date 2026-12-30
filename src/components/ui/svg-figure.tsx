import { createElement, Fragment, type ElementType, type ReactNode } from "react";
import { extractFigure, sanitizeSvg } from "@/shared/lib/figure";
import { hasCodeBlock, splitPromptBlocks } from "@/shared/lib/prompt-table";
import { isRtlText } from "@/shared/lib/utils";
import { composeMath, newReading, type MathNode, type Reading } from "@/shared/lib/math-notation";
import { isDisplayEquation, isolateLtrRunsHtml, splitMathRuns } from "@/shared/lib/bidi";

/**
 * "Paper" surface every figure is drawn on. Two problems are solved here:
 *
 *  1. Contrast — authored SVGs use dark ink (`#1f2937`, `#222`, `currentColor`,
 *     …) assuming a light, worksheet-like background. The app's default theme is
 *     dark, so a bare figure is dark-on-dark and invisible. We always draw on a
 *     white surface with dark default text, visible on every theme.
 *  2. Size — the figures carry only a `viewBox` (no width/height), so a browser
 *     gives them the default 300×150 replaced size (or collapses them), not the
 *     viewBox ratio. We give the figure a DEFINITE width and let the SVG fill it
 *     (`w-full h-auto`), so the viewBox ratio drives a correct, visible size.
 */
const FIGURE_SURFACE = "rounded-xl bg-white text-slate-900 ring-1 ring-black/10";

/**
 * Nombre de chaînes gardées par cache. Un écran de correction d'examen est le
 * plus gourmand : 40 questions × (énoncé + explication + 4 options) = 240
 * entrées, qu'il faut tenir d'un seul tenant pour que ses re-rendus (verdict,
 * confettis, autosave) ne recalculent rien ; au-delà, l'entrée la plus ancienne
 * cède sa place. Une figure du corpus pèse ~2 ko : le cache plein tient en ~1 Mo.
 */
const CACHE_LIMIT = 512;

/**
 * Mémoïse une fonction pure d'une chaîne, clé = la chaîne exacte.
 *
 * Ces composants sont re-rendus à chaque tic d'état du lecteur, du donjon, de
 * l'examen et des écrans de correction — sélection, vérification, verdict,
 * autosave, confettis, et CHAQUE mouvement du pointeur sur un plateau
 * `useSortable` —, sans que leur `raw` change. Mesuré le 2026-10-31 (jsdom,
 * espion sur `DOMPurify.sanitize`) : une question à figures = 5 sanitize au
 * montage et +5 à chaque tap, ≈2,5 ms chacun ; un Android d'entrée de gamme est
 * du même ordre. Un cache de module plutôt qu'un `useMemo` par composant : il
 * survit au démontage (une option revue à la correction a déjà été vue au
 * lecteur) et couvre d'un coup les trois composants et leurs 19 points de
 * montage. La politique XSS est inchangée : le même sanitiseur tourne toujours
 * à la première vue de chaque chaîne, et le résultat mis en cache est le sien.
 */
function memoizeByString<T>(compute: (input: string) => T): (input: string) => T {
  const cache = new Map<string, T>();
  return (input) => {
    const hit = cache.get(input);
    if (hit !== undefined) return hit;
    const value = compute(input);
    if (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(input, value);
    return value;
  };
}

const figureOf = memoizeByString(extractFigure);
const sanitizedSvgOf = memoizeByString((svg) => isolateLtrRunsHtml(sanitizeSvg(svg)));

/**
 * Rend le texte d'un champ de contenu en gardant chaque formule d'un seul
 * tenant : un run mathématique devient un `.math-run` — isolé gauche-à-droite,
 * et insécable (`.math-run-tight`) tant qu'il tient sur une ligne
 * (`src/styles.css`). Sans cela le navigateur coupe une équation un peu longue
 * en son milieu, et l'algorithme bidi réordonne CHAQUE ligne pour elle-même :
 * l'élève lit deux moitiés de formule mêlées à la prose arabe (défaut signalé
 * sur `(x − 4)(x + 2) = 0`).
 *
 * Le découpage est celui de `isolateLtrRuns` — mêmes runs, même signal — mais
 * porté par un élément au lieu d'isolats Unicode, parce qu'un caractère ne peut
 * pas empêcher un retour à la ligne. La prose ne reçoit aucun élément : un
 * champ sans formule rend exactement le même DOM qu'avant.
 */
const renderRuns = memoizeByString((text: string): ReactNode => {
  const runs = splitMathRuns(text);
  const reading = newReading();
  if (runs.length === 1 && !runs[0].math) return composed(text, reading);
  return runs.map((run, index) =>
    run.math ? (
      <span key={index} className={run.nowrap ? "math-run math-run-tight" : "math-run"}>
        {/* Un isolat (`.math-run`) : son sens de lecture n'en sort pas. */}
        {composed(run.text)}
      </span>
    ) : (
      <Fragment key={index}>{composed(run.text, reading)}</Fragment>
    ),
  );
});

/** Une ligne d'interface qui cite le contenu (le titre d'une section) : sa notation se compose. */
export function MathText({ text }: { text: string }) {
  return <>{renderRuns(text)}</>;
}

/** Le texte avec ses fractions, indices et radicaux posés — le texte nu s'il n'en a pas. */
function composed(text: string, reading?: Reading): ReactNode {
  const nodes = composeMath(text, reading);
  return nodes ? mathElements(nodes) : text;
}

function mathElements(nodes: MathNode[]): ReactNode {
  return nodes.map((node, index) =>
    typeof node === "string" ? (
      <Fragment key={index}>{node}</Fragment>
    ) : (
      <span key={index} className={node.cls}>
        {mathElements(node.kids)}
      </span>
    ),
  );
}

/**
 * Rend un champ ligne à ligne. Une ligne qui n'est QUE de la notation devient
 * un bloc `.math-equation` : l'équation est posée seule, centrée, hors du texte
 * de la question — la forme attendue d'un énoncé qui présente une formule.
 * Les autres lignes gardent leur prose et leurs runs insécables.
 *
 * Le saut de ligne authored était jusqu'ici perdu (un nœud de texte React rend
 * `\n` comme une espace), alors que 1 139 énoncés du corpus s'en servent déjà
 * pour séparer un support de la question posée. Les lignes sont des `<span>` en
 * `display:block` — `RichField` est parfois monté `as="p"`, où un `<div>` ou un
 * `<p>` imbriqué serait du HTML invalide.
 */
const renderLines = memoizeByString((text: string): ReactNode => {
  const blocks = splitPromptBlocks(text);
  if (blocks.length <= 1 && (blocks[0]?.kind ?? "line") === "line") return renderRuns(text);
  return blocks.map((block, index) =>
    block.kind === "code" ? (
      <code key={index} className="prompt-code" dir="ltr" translate="no">
        {block.text}
      </code>
    ) : block.kind === "table" ? (
      <PromptTable key={index} header={block.header} rows={block.rows} />
    ) : isDisplayEquation(block.text) ? (
      <span key={index} className="math-equation">
        {composed(block.text.trim())}
      </span>
    ) : (
      <span key={index} className="block">
        {renderRuns(block.text)}
      </span>
    ),
  );
});

/**
 * Le tableau de données d'un énoncé. Des `<span>` porteurs de rôles ARIA, et non une vraie
 * `<table>` : l'énoncé est un `<h2>` ou un `<p>`, où le navigateur la sortirait de son parent.
 */
function PromptTable({ header, rows }: { header: string[]; rows: string[][] }) {
  return (
    <span className="prompt-table-frame">
      <span role="table" className="prompt-table">
        {[header, ...rows].map((cells, r) => (
          <span key={r} role="row">
            {cells.map((cell, c) => (
              <span key={c} role={r === 0 ? "columnheader" : "cell"}>
                {renderRuns(cell)}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Renders a sanitized inline SVG figure. The markup is passed through
 * `sanitizeSvg` (DOMPurify SVG profile) so no script/event/foreignObject/external
 * reference can reach the DOM. See `docs/xss-rendering-policy.md`.
 *
 * Un schéma est de la géométrie, pas du texte : il se pose `dir="ltr"` quelle que
 * soit la direction de la page. Un SVG hérite de `direction` — et dans une page
 * arabe (`dir="rtl"`, le cas de toute matière dont le contenu est arabe) les
 * ancres `text-anchor="start"` / `"end"` s'inversent : une graduation d'axe
 * ancrée `end` à gauche de son trait se pose alors par-dessus. Les figures sont
 * dessinées dans le repère gauche-à-droite de leur `viewBox` ; cet attribut leur
 * rend ce repère, sans toucher à `text-anchor="middle"`, que la direction
 * n'affecte pas.
 *
 * Le sens de LECTURE d'une étiquette, lui, reste le sien : `.content-figure` (`styles.css`)
 * le fait décider par sa première lettre, sinon « 9 صم » se lirait « صم 9 ».
 */
export function SvgFigure({ markup, className }: { markup: string; className?: string }) {
  return (
    <span
      dir="ltr"
      className={className ? `content-figure ${className}` : "content-figure"}
      dangerouslySetInnerHTML={{ __html: sanitizedSvgOf(markup) }}
    />
  );
}

/**
 * A content field (prompt / explanation) that may embed a single `<svg>` figure.
 * Renders the text in the element given by `as`, then the figure below it.
 */
export function RichField({
  raw,
  as: As = "div",
  className,
}: {
  raw: string;
  as?: ElementType;
  className?: string;
}) {
  const { text, svg } = figureOf(raw);
  return (
    <>
      {text
        ? createElement(
            As,
            { className, dir: isRtlText(text) ? "rtl" : undefined },
            renderLines(text),
          )
        : null}
      {svg ? (
        <div className="my-3 flex justify-center">
          <SvgFigure
            markup={svg}
            className={`block w-64 max-w-full p-3 shadow-sm ${FIGURE_SURFACE} [&>svg]:block [&>svg]:h-auto [&>svg]:w-full`}
          />
        </div>
      ) : null}
    </>
  );
}

/** An answer option whose `text` may be a label, an SVG figure, or both. */
export function OptionContent({ raw }: { raw: string }) {
  const { text, svg } = figureOf(raw);
  return (
    <>
      {text ? (
        <span className={hasCodeBlock(text) ? "min-w-0" : undefined}>
          {hasCodeBlock(text) ? renderLines(text) : renderRuns(text)}
        </span>
      ) : null}
      {svg ? (
        <SvgFigure
          markup={svg}
          className={`inline-flex items-center justify-center p-1.5 ${FIGURE_SURFACE} [&>svg]:block [&>svg]:h-16 [&>svg]:w-16`}
        />
      ) : null}
    </>
  );
}
