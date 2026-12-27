/**
 * Bidirectional-text helpers for embedding standard (LTR) math/scientific
 * notation inside RTL (Arabic) prose.
 *
 * The project rule (`content-engine/references/math-and-notation.md`) is that
 * notation stays international and **left-to-right** in every language — Arabic
 * prose wraps a standard formula. But math symbols are bidi-neutral: `√`, `=`,
 * `×`, `÷`, `(`, `)` all have Unicode bidi class "ON" (Other Neutral). Dropped
 * verbatim into an RTL paragraph they inherit the surrounding RTL direction, so
 * the browser reorders them: `√64` renders as `64√`, and a multi-term
 * expression like `√50 = √(25 × 2) = 5√2` is scrambled to `2√5 = (2 × 25)√ = 50√`.
 *
 * The fix is to make such a formula a **contiguous LTR run**. CSS already does
 * this for `$$ … $$` display blocks (`.lesson-math { direction: ltr }`), but
 * inline math inside prompts, options, explanations and lesson paragraphs was
 * never isolated. We do it here by wrapping every non-Arabic run that carries a
 * **mirrored/direction-sensitive** glyph (a radical, bracket, comparison, arrow…
 * — see {@link BIDI_FLIP_SIGNAL}) in Unicode directional **isolates**
 * (U+2066 LRI … U+2069 PDI). Isolates work in both React text nodes and raw HTML
 * strings, need no CSS, and don't introduce new DOM nodes.
 *
 * Crucially we do **not** isolate plain digits or linear operators (`+ − × ÷ =`):
 * the native bidi algorithm already orders `10 مي + 2 مي = ؟` correctly, and
 * isolating it would reverse the run. Only glyphs that actually flip are wrapped —
 * and the few number-and-letter formulas that come out half reversed
 * ({@link DIGIT_FIRST_FORMULA}, {@link LEADING_SIGN_LETTER}).
 */

/** LEFT-TO-RIGHT ISOLATE — opens an isolated LTR run. */
const LRI = "⁦";
/** POP DIRECTIONAL ISOLATE — closes the run opened by LRI. */
const PDI = "⁩";

/**
 * Arabic script blocks: base Arabic, Supplement, Extended-A, and the
 * presentation-form blocks. Used to split text into Arabic vs. non-Arabic runs.
 */
const ARABIC_CHARS = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF";
const ARABIC_RE = new RegExp(`[${ARABIC_CHARS}]`, "u");
const SEGMENT_RE = new RegExp(`[${ARABIC_CHARS}]+|[^${ARABIC_CHARS}]+`, "gu");

/**
 * A non-Arabic run is worth isolating **only when it carries a character that
 * actually flips or mirrors** under the RTL bidi algorithm — otherwise isolating
 * does more harm than good.
 *
 * The browser's native UBA already lays out plain arithmetic correctly inside
 * RTL prose: digits anchor as LTR weak runs, so `10 مي + 2 مي = ؟`,
 * `النتيجة = 8`, `5 × 3 = 15`, `90°` and `12 صم²` all render right. **Wrapping
 * those in an LTR isolate breaks them** — the whole run becomes one LTR atom
 * whose right edge is the *end* of the expression, so it reads reversed against
 * the surrounding RTL flow (`10 مي + 2 مي` → `10مي 2 + مي`). So the linear
 * operators (`+ − × ÷ = ≠ ± % ° . , /`), digits, sub/superscripts, `π`, `∞`
 * and Arabic-script units must **not** trigger isolation.
 *
 * What genuinely needs isolation is a run containing a **mirrored or
 * direction-sensitive** glyph: the radical `√` (a prefix that otherwise lands
 * after its operand — `√64` → `64√`), the Bidi_Mirrored bracket/relation set
 * (`( ) [ ] { } ⟨ ⟩ ⌊ ⌋ ⌈ ⌉ < > ≤ ≥ ∈ ∉ ∋ ∌ ⊂ ⊃ ⊄ ⊅ ⊆ ⊇ ⊈ ⊉ ⊊ ⊋`), arrows, big
 * operators and grouping bars. The set relations go as a WHOLE family: `⊄` or `∋`
 * left out stays at the RTL level when it stands alone in Arabic prose and is drawn
 * with its mirror glyph — `⊄` read as `⊅`, the statement reversed (#1117). The angle
 * signs `∠ ∡ ∢` are in the same case: `يحقّق ∠ABy = 60°` was drawn `ABy = 60°⦣`, the
 * sign detached from its letters and mirrored. Both raw operators and their HTML-escaped
 * forms (`&lt;`, `&gt;`) count, so the helper is safe to run before or after HTML escaping.
 */
const BIDI_FLIP_SIGNAL =
  /[√∛∜()[\]{}⟨⟩⌊⌋⌈⌉<>≤≥≮≯∈∉∋∌⊂⊃⊄⊅⊆⊇⊈⊉⊊⊋←→⟵⟶⟸⟹⟺⇐⇒⇔∑∏∫∠∡∢|‖]|&lt;|&gt;|&le;|&ge;/u;

/**
 * A segment that is **only** whitespace and paired bracket characters with no
 * other LTR-anchoring content.  The browser's native bidi algorithm mirrors
 * paired brackets correctly inside RTL prose (`(` ↔ `)`), so isolating them
 * as LTR reverses their visual order — the close bracket appears before the
 * open bracket in reading order (bug reported: C5/C6/C7, parenthesised Arabic
 * diacritics and chapter titles).  We skip isolation for these segments and let
 * the natural bidi-mirror apply.
 */
const SOLO_BRACKETS_RE = /^[\s()[\]{}⟨⟩⌊⌋⌈⌉]+$/u;

/**
 * Subset of {@link BIDI_FLIP_SIGNAL} that mandates isolation **even when the
 * segment is bracket-only**: radicals (`√`…), comparison / set relations
 * (`< > ≤ ≥ ∈ ⊂`…), arrows, large operators and grouping bars.  These glyphs
 * do not benefit from bidi-mirroring and must be forced LTR.
 */
const STRONG_FLIP_SIGNAL = /[√∛∜<>≤≥≮≯∈∉∋∌⊂⊃⊄⊅⊆⊇⊈⊉⊊⊋←→⟵⟶⟸⟹⟺⇐⇒⇔∑∏∫∠∡∢|‖]|&lt;|&gt;|&le;|&ge;/u;

/**
 * A **tight signed number** — a `+`/`−` glued directly to a digit (`−5`, `+90`,
 * `−2x`), *not* following an operand. This is the one direction-sensitive form
 * `BIDI_FLIP_SIGNAL` misses: a bare negative like `−5` dropped into RTL prose
 * (`… إذن −5 أقرب …`) has no bracket or relation to anchor it, so the neutral sign
 * inherits the RTL run and can render `5−` — the exact scramble seen in the
 * concours défis. Isolating the run fixes it.
 *
 * The lookbehind `(?<![\d)])` is what keeps this safe: it fires **only** on a
 * *leading* sign, never on binary subtraction/addition. Those are written spaced
 * by convention (`5 − 3`, `10 مي + 2 مي`, `0 د − 1`) — the native bidi algorithm
 * already lays them out correctly, and the space means the sign is not glued to a
 * digit, so this pattern never matches them. Only the tight, unary sign is caught.
 *
 * The two extra alternatives cover **signed exponents and indices** (superscript or
 * subscript minus/plus glued to its digit). They deliberately carry **no lookbehind**:
 * a superscript minus (U+207B) or subscript minus (U+208B) is never a binary operator,
 * so there is no subtraction to protect, and the sign always *follows* its base digit.
 * Without them a bare negative exponent dropped into Arabic prose renders reversed.
 * Found on the 9eme maths powers chapter, where the sibling gap in isMathExpression
 * (utils.ts) was flipping whole QCM options — including two correct answers.
 */
const SIGNED_NUMBER = /(?<![\d)])[−–+][0-9]|[⁻⁺][⁰¹²³⁴⁵⁶⁷⁸⁹]|[₋₊][₀₁₂₃₄₅₆₇₈₉]/u;

/**
 * Two more forms the native algorithm scrambles, both **mixed number-and-letter
 * formulas** whose reading order depends on what comes first. After an Arabic word a
 * Latin LETTER is a strong left-to-right character, and every number after it inherits
 * that direction (rule W7) — so `x − 3 = 5` and `AB = 5 − x` already render left to right.
 * But when the formula opens with a number, or with a sign glued to a letter, the first
 * term sits at the RTL level and only the tail turns left-to-right: the formula comes out
 * half reversed.
 *
 *  - {@link DIGIT_FIRST_FORMULA}: a number, an operator, then a letter — possibly behind a
 *    coefficient — with no letter before (`25 + k = 9` drawn `k = 9 + 25`, `1/b` drawn `b/1`,
 *    `3 − x`, `10 × 3^p`, `3 − 2x = x − 3` drawn `2x = x − 3 − 3`). A Greek letter counts as a
 *    letter — `π`, `α`, `θ` are strong left-to-right characters like `x` — so `3,14 − π` was drawn
 *    `π − 3,14`, the difference reversed; and a degree sign may follow the number, so
 *    `30° = OI/OB` was drawn `OI/OB = °30`.
 *  - {@link LEADING_SIGN_LETTER}: a sign glued to a letter that does not follow an operand
 *    (`−x + 1` drawn `x + 1−`, `−b`, `+b`).
 *
 * Measured on the whole corpus (96 943 Arabic strings), about 260 and 110 segments. Digit-only
 * arithmetic (`10 − 4 = 6`, `3 + 5 = ؟`) carries no letter, stays untouched and keeps
 * reading right to left with the sentence, as designed above.
 */
const DIGIT_FIRST_FORMULA =
  /^[^A-Za-z\u0391-\u03A9\u03B1-\u03C9]*?\d[\d.,]*°?\s*[+−–×÷/=^]\s*[\d.,]*[A-Za-z\u0391-\u03A9\u03B1-\u03C9]/u;
const LEADING_SIGN_LETTER =
  /^[^A-Za-z\u0391-\u03A9\u03B1-\u03C9]*?(?<![\d)])[−–+][A-Za-z\u0391-\u03A9\u03B1-\u03C9]/u;

/**
 * Une GRANDEUR — un nombre, une espace, une unité SI écrite en lettres latines : `1,5 kg`,
 * `12 cm`, `60 km/h`, `37 °C`, `2 h 30 min`. Les unités restent internationales dans toutes les
 * langues (`math-and-notation.md`), donc gauche-à-droite ; or l'espace qui sépare le nombre de
 * son unité est un neutre entre un chiffre (qui compte comme droite-à-gauche, règle N1) et une
 * lettre latine : il prend le sens de la phrase et RETOURNE la grandeur. Mesuré dans Chromium,
 * `dir=rtl` (2026-11-15, sur une capture du propriétaire) :
 *
 *   - `اللحم: 1,5 kg، فقد` se dessinait `kg 1,5` — l'unité avant le nombre ;
 *   - `وحرارته 37 °C.` se dessinait `C° 37` — le symbole lui-même coupé en deux, à l'envers ;
 *   - `الطول 5 cm + 3 cm = 8 cm` se dessinait `cm + 3 cm = 8 cm 5` — le premier terme rejeté à
 *     l'autre bout de la chaîne (la lettre de la première unité fait basculer toute la suite
 *     gauche-à-droite, règle W7, mais pas le nombre qui la précède).
 *
 * Sur le corpus, 21 455 grandeurs dans des chaînes arabes : 15 406 étaient déjà dans un isolat
 * (une lettre, un signe ou une parenthèse voisine le déclenchait) et se lisaient `1,5 kg` ;
 * 6 049 étaient laissées au navigateur et se lisaient `kg 1,5`. Dans la phrase de la capture,
 * `−3 °C` (signé, donc isolé) et `1,5 kg` (non signé) se suivaient dans deux sens opposés.
 * Une grandeur est désormais toujours un atome de notation, comme l'est déjà une grandeur signée.
 *
 * La liste des unités est FERMÉE (préfixe SI + unité de base, plus quelques unités seules) :
 * un mot latin qui suit un nombre (`2 mots`, `3 et`) n'en est pas une. L'unité ne doit être
 * suivie ni d'une lettre ni d'un chiffre. Les unités en écriture ARABE (`12 صم²`, `10 مي`) ne
 * sont pas concernées : elles coupent le segment, et le navigateur les range déjà bien.
 *
 * Le degré Celsius se lit aussi COLLÉ au nombre (`5°C`) : il se dessinait `C°5`.
 */
const SI_UNIT =
  "(?:°[CF]|(?:da|[µnmcdhkMG])?(?:mol|Wh|Hz|Pa|[mgLlsVAWNJCFΩT])|min|bar|dB|tr|[htK])(?:⁻?[¹²³])?";
const QUANTITY = new RegExp(
  `(?<![A-Za-z\\d.,])\\d[\\d.,\\u00A0\\u202F]*(?:[–-]\\d[\\d.,]*)?(?:[ \\u00A0\\u202F]|(?=°))${SI_UNIT}(?:[/·.]${SI_UNIT})*(?![A-Za-z\\u00C0-\\u024F\\d])`,
  "u",
);

/**
 * A point or a variable carrying a prime — `M'`, `A″`, `x'` — is a mathematical atom even alone:
 * inside RTL prose its apostrophe is a neutral character that takes the right-to-left direction
 * and lands on the wrong side of the letter (`M'` drawn `'M`). Only a SINGLE letter qualifies
 * (not preceded, nor followed, by another letter), so the apostrophes of French and English words
 * (`l'eau`, `aujourd'hui`, `it's`) never match.
 */
const PRIMED_LETTER = /(?<![A-Za-z])[A-Za-z][′″']+(?![A-Za-z])/u;

/**
 * U+200E, la marque gauche-à-droite. Devant un nombre signé, elle rattache le signe
 * à ses chiffres dans une page arabe.
 *
 * Le « + » et le « - » sont des séparateurs FAIBLES pour l'algorithme bidi : collés à
 * un nombre sans lettre latine avant eux, ils prennent le sens du paragraphe. En
 * arabe, « +50 XP » s'affichait donc « 50 XP+ » et « -3 » devenait « 3- » — le signe
 * passait à droite des chiffres (issue #1228, `rtl-signed-numbers`). La marque est un
 * caractère fort et invisible : après elle, signe et chiffres forment un seul run
 * gauche-à-droite. Elle ne change rien dans une page française ou anglaise.
 */
const LTR_MARK = "\u200E";

/**
 * La flèche « vers la suite » dans le sens de lecture : → en français et en anglais,
 * ← en arabe. Une flèche écrite en dur ne se retourne pas (le bidi ne met pas les
 * flèches en miroir) et pointait à rebours dans une page arabe (issue #1228,
 * `rtl-literal-arrows`). Pour une flèche seule dans son élément, la classe
 * `rtl:-scale-x-100` fait la même chose sans JavaScript.
 */
export function forwardArrow(dir: "ltr" | "rtl"): "→" | "←" {
  return dir === "rtl" ? "←" : "→";
}

/** « +{valeur} », signe solidaire des chiffres dans les deux sens d'écriture. */
export function plus(value: number | string): string {
  return `${LTR_MARK}+${value}`;
}

/** Un écart signé : « +5 », « -3 », « 0 » — signe solidaire des chiffres en RTL. */
export function signedNumber(value: number): string {
  if (value > 0) return plus(value);
  return value < 0 ? `${LTR_MARK}${value}` : String(value);
}

/**
 * Wrap every non-Arabic run that carries a bidi-flipping glyph (see
 * {@link BIDI_FLIP_SIGNAL}) or a tight signed number (see {@link SIGNED_NUMBER})
 * in `text` with LTR isolates — and, inside any other run, each number with a
 * missing digit (`2▢4`, see {@link GAP_NUMBER_RE}) and each angle (`90°`, see {@link isAngleMeasure})
 * on its own — so it renders left-to-right even inside RTL prose.
 * Runs that are plain arithmetic, units or bare numbers are left alone — the
 * native bidi algorithm already orders them correctly, and isolating them would
 * reverse them — except a quantity carrying a LATIN unit ({@link QUANTITY}), which the native
 * algorithm does reverse. Text with no Arabic at all is returned unchanged — LTR content
 * (French/English) has no reordering bug.
 *
 * The Latin punctuation that BORDERS a formula (`.,;:` closing a sentence or
 * opening an énoncé) stays OUTSIDE the isolate — see {@link peelEdgePunctuation}.
 */
export function isolateLtrRuns(text: string): string {
  return ARABIC_RE.test(text) ? isolateRuns(text) : text;
}

/** {@link isolateLtrRuns}, sans demander que le texte porte de l'arabe. */
function isolateRuns(text: string): string {
  const segments = text.match(SEGMENT_RE) ?? [];
  const pieces = splitAtParentheticals(segments);
  return segments
    .map((segment, index) =>
      ARABIC_RE.test(segment)
        ? segment
        : pieces[index]
            .map((piece) => (piece.prose ? piece.text : isolatePiece(piece.text)))
            .join(""),
    )
    .join("");
}

/** Isole un morceau non arabe s'il le demande, ponctuation de bord restée dehors. */
function isolatePiece(piece: string): string {
  return isolationSpans(piece)
    .map((span) => (span.math ? `${LRI}${span.text}${PDI}` : span.text))
    .join("");
}

/**
 * Un nombre À CHIFFRE MANQUANT — `2▢4`, `27▢▢`, `▢5`, `3,▢5` : des chiffres et des cases vides
 * (U+25A2), avec au moins un de chaque, la virgule ou le point décimal pouvant s'y glisser entre
 * deux. C'est UN nombre, dont les chiffres ne doivent jamais changer d'ordre. Or la case est un
 * neutre : entre deux chiffres, dans une phrase arabe, elle prend le sens de la phrase (règle N1,
 * où les chiffres comptent comme de droite à gauche) et coupe le nombre en deux, rangés à
 * l'envers — `2▢4` dessiné `4▢2`, `27▢▢` dessiné `▢▢27` (mesuré dans Chromium, `dir=rtl`).
 *
 * Seul l'ATOME est isolé, pas le segment : `2▢4 + 3 = ؟` garde son addition lue avec la phrase,
 * comme toute arithmétique de chiffres (`10 − 4 = 6`). Les autres blancs qu'on trouve entre deux
 * chiffres ne sont pas des chiffres manquants : `1…5` est un intervalle (deux nombres, rangés
 * comme une opération), `_` entre deux chiffres n'apparaît que dans des URL, et `؟` est une
 * lettre arabe forte qui coupe déjà le segment — aucun n'est touché.
 */
const GAP_NUMBER_RE = /[\d▢]+(?:[.,][\d▢]+)*°?/gu;
const isGapNumber = (token: string) => /\d/u.test(token) && token.includes("▢");

/**
 * Une MESURE D'ANGLE — `90°`, `62,5°` — est l'autre atome : après un mot arabe, le signe « ° » est un
 * neutre que la phrase emporte de l'autre côté du nombre (`قيسها 90° دائمًا` dessiné `°90`, mesuré dans
 * Chromium le 2026-12-26, environ 1 700 fois dans le corpus). L'atome seul est isolé : la somme
 * `60° + 70° = 130°` se lit avec la phrase, comme toute arithmétique de chiffres. Derrière une
 * lettre latine (`AOB = 45°`), le nombre et son signe héritent déjà de son sens : on n'y touche
 * pas — un isolat au milieu de cette suite la couperait en deux.
 */
const isAngleMeasure = (token: string, before: string) =>
  token.endsWith("°") && !/[A-Za-z\u0391-\u03A9\u03B1-\u03C9]/u.test(before);

/** Un morceau d'un segment non arabe, jugé : à isoler (`math`) ou laissé à la phrase. */
type Span = { text: string; math: boolean };

/**
 * Découpe un morceau non arabe en ce qui s'isole et ce qui reste de la prose. Le morceau entier
 * s'il le demande ({@link needsLtrIsolate}), ponctuation de bord dehors ; sinon ses seuls atomes :
 * nombres à chiffre manquant ({@link GAP_NUMBER_RE}) et mesures d'angle ({@link isAngleMeasure}). `isolateLtrRuns` et `splitMathRuns` passent tous deux
 * par ici : ils isolent exactement les mêmes runs.
 */
function isolationSpans(piece: string): Span[] {
  const [lead, core, tail] = peelEdgePunctuation(piece);
  if (needsLtrIsolate(core)) {
    // Les espaces de bord restent DEHORS, comme la ponctuation. Dans l'isolat, une espace
    // d'attaque se dessine à son extrémité GAUCHE — c'est-à-dire, dans une phrase arabe, du côté
    // de ce qui SUIT la formule : `بالقصرين: −3 °C، فقد` s'affichait `بالقصرين:−3 °C ، فقد`, le
    // nombre collé aux deux points et une espace devant la virgule (mesuré dans Chromium,
    // 2026-11-15). Le défaut ne se voyait pas quand la formule avait une espace de chaque côté :
    // les deux s'échangeaient. Dehors, l'espace est un neutre entre deux forts droite-à-gauche et
    // reste où l'auteur l'a écrite. `splitMathRuns` faisait déjà de même pour ses runs.
    const [, before, body, after] = core.match(/^(\s*)([\s\S]*?)(\s*)$/u) as RegExpMatchArray;
    return [
      { text: lead + before, math: false },
      { text: body, math: true },
      { text: after + tail, math: false },
    ].filter((span) => span.text);
  }
  const spans: Span[] = [];
  let from = 0;
  for (const match of piece.matchAll(GAP_NUMBER_RE)) {
    const before = piece.slice(0, match.index);
    if (!isGapNumber(match[0]) && !isAngleMeasure(match[0], before)) continue;
    if (match.index > from) spans.push({ text: piece.slice(from, match.index), math: false });
    spans.push({ text: match[0], math: true });
    from = match.index + match[0].length;
  }
  if (from < piece.length) spans.push({ text: piece.slice(from), math: false });
  return spans;
}

/**
 * Balises de mise en forme EN LIGNE : elles ne coupent pas une phrase, donc pas une formule.
 * `فنأخذ المقابل: |√6 − 3| = −(√6 − 3) = **3 − √6**.` est UNE chaîne d'égalités dont le dernier
 * membre est en gras ; jugée morceau par morceau, la partie en gras (sans lettre arabe) n'était
 * pas isolée — elle s'affichait `6√ − 3` — et l'isolat de gauche la rejetait de l'autre côté de
 * la chaîne. `span` reste une frontière : le rendu ne s'en sert que pour les étiquettes de blocs.
 */
const INLINE_FORMATTING_TAG_RE = /^<\/?(?:strong|em)>$/u;

/**
 * Un bloc de texte courant. Dans une page arabe, sa ligne de notation SANS mot arabe
 * (`<p>5 × 100 = 500 → <strong>5 m = 500 cm</strong>.</p>`) est posée de droite à gauche comme les
 * autres : sans isolat, elle se lisait `m = 500 cm 5 → 500 = 100 × 5`. Elle est jugée par les mêmes
 * règles que dans une phrase ; de même la suite d'une puce, et la formule qui suit une étiquette de
 * bloc. Les cellules et les blocs `$$` n'y sont pas : la feuille de style leur donne déjà leur sens.
 */
const PROSE_BLOCK_TAG_RE =
  /^<(?:(?:p|li|blockquote|h[1-6])\b|span class="lesson-li__more"|\/span>)/u;

/**
 * HTML-aware variant of {@link isolateLtrRuns}: isolates math runs only inside
 * text content, never inside tag markup (so class names, ids and attributes are
 * left alone). Used by the markdown renderer on its final HTML output.
 *
 * Le texte que seules des balises en ligne ({@link INLINE_FORMATTING_TAG_RE}) séparent se juge
 * d'un seul tenant, comme si elles n'étaient pas là ; les isolats posés reviennent ensuite dans
 * les morceaux de texte d'origine — un isolat peut ainsi s'ouvrir avant `<strong>` et se fermer
 * dedans, ce que l'algorithme bidi accepte : il travaille sur le paragraphe, pas sur la balise.
 */
export function isolateLtrRunsHtml(html: string, { rtlPage = false } = {}): string {
  if (!html || !(rtlPage || ARABIC_RE.test(html))) return html;
  const parts = html.split(/(<[^>]*>)/);
  let group: number[] = [];
  let openedBy = "";
  const flush = () => {
    const texts = group.map((index) => parts[index]);
    if (ARABIC_RE.test(texts.join("")) || (rtlPage && PROSE_BLOCK_TAG_RE.test(openedBy)))
      isolateTextGroup(texts).forEach((text, k) => (parts[group[k]] = text));
    group = [];
  };
  parts.forEach((part, index) => {
    if (!part.startsWith("<")) group.push(index);
    else if (!INLINE_FORMATTING_TAG_RE.test(part)) {
      flush();
      openedBy = part;
    }
  });
  flush();
  return parts.join("");
}

/**
 * Isole des morceaux de texte consécutifs comme un seul texte, puis rend à chaque morceau ses
 * caractères et les isolats qui lui reviennent : l'ouvrant va au morceau du caractère qu'il
 * précède, le fermant à celui du caractère qu'il suit. {@link isolateLtrRuns} n'ajoute que des
 * isolats ; si jamais elle changeait autre chose, chaque morceau est jugé seul, comme avant.
 */
function isolateTextGroup(texts: string[]): string[] {
  const joined = texts.join("");
  const isolated = isolateRuns(joined);
  if (isolated === joined) return texts;
  if (isolated.replaceAll(LRI, "").replaceAll(PDI, "") !== joined) {
    return texts.map((text) => keepShortRunsTogether(isolateLtrRuns(text)));
  }
  const out = texts.map(() => "");
  let piece = 0;
  let offset = 0;
  let previous = 0;
  // Même longueur, caractère pour caractère : la répartition par décalage ci-dessous tient.
  for (const char of keepShortRunsTogether(isolated)) {
    if (char === PDI) {
      out[previous] += char;
      continue;
    }
    while (piece < texts.length - 1 && offset >= texts[piece].length) {
      piece += 1;
      offset = 0;
    }
    out[piece] += char;
    if (char !== LRI) {
      offset += char.length;
      previous = piece;
    }
  }
  return out;
}

/** NO-BREAK SPACE — une espace que le navigateur ne peut pas choisir pour passer à la ligne. */
const NBSP = "\u00A0";

/**
 * Dans le HTML d'un COURS, une formule courte ne passe pas à la ligne en son milieu : les
 * espaces d'un isolat d'au plus {@link NOWRAP_MAX} signes deviennent insécables.
 *
 * Un isolat `LRI … PDI` corrige l'ORDRE des signes, pas le retour à la ligne : coupée à une
 * espace, la formule voit chaque moitié réordonnée pour sa propre ligne. Constaté le
 * 2026-11-15 dans le cours « الأعداد الحقيقية » : `فيُكتب ℚ ⊂ ℝ` finissait une ligne sur `ℝ` et
 * ouvrait la suivante sur `⊂ ℚ`. Les énoncés de quête ont leur remède — des éléments
 * `.math-run` posés par React ({@link splitMathRuns}) ; le cours, lui, est une chaîne HTML où
 * un isolat peut enjamber une balise d'emphase : pas d'élément à poser, mais l'espace
 * insécable fait le même travail, et dans un isolat gauche-à-droite elle ne change l'ordre
 * de rien. Au-delà du seuil (une chaîne de calcul de corrigé), la formule reste sécable :
 * insécable, elle déborderait de l'écran.
 */
function keepShortRunsTogether(isolated: string): string {
  return isolated.replace(
    new RegExp(`${LRI}([^${LRI}${PDI}]*)${PDI}`, "gu"),
    (run, body: string) =>
      body.length <= NOWRAP_MAX ? `${LRI}${body.replaceAll(" ", NBSP)}${PDI}` : run,
  );
}

/* --------------------------------------------------------------------------
 * Une équation ne se coupe JAMAIS en deux lignes.
 *
 * Les isolats ci-dessus corrigent l'ORDRE des glyphes, pas le RETOUR À LA
 * LIGNE : `LRI … PDI` reste cassable à chaque espace. Un énoncé arabe un peu
 * long — `… ما حلول المعادلة (x − 4)(x + 2) = 0 ؟` — voit donc son équation
 * scindée par le navigateur, `(x − 4)` finissant une ligne et `(x + 2) = 0`
 * ouvrant la suivante. Chaque ligne étant réordonnée POUR ELLE-MÊME par
 * l'algorithme bidi, l'élève lit deux moitiés de formule mêlées à la prose —
 * le défaut signalé en capture.
 *
 * Aucun caractère ne peut réparer cela ; seul le rendu le peut. On expose donc
 * la même segmentation sous forme de RUNS, que React pose en éléments
 * `.math-run` (insécables, isolés LTR — `src/styles.css`), plus un test de
 * « ligne-équation » pour poser une formule seule sur sa ligne, hors du texte
 * de la question.
 * ------------------------------------------------------------------------ */

/**
 * Un morceau de champ de contenu tel qu'il sera posé.
 *
 * `math` — le run est une formule : rendu isolé, gauche-à-droite.
 * `nowrap` — et il est assez court pour tenir sur une ligne, donc insécable.
 *   Au-delà de {@link NOWRAP_MAX} la formule ne tient de toute façon sur aucune
 *   ligne de téléphone : la rendre insécable la ferait déborder de la carte
 *   (barre de défilement horizontale sur toute la page). Elle garde alors le
 *   comportement d'aujourd'hui — isolée, mais cassable.
 */
export type TextRun = { text: string; math: boolean; nowrap: boolean };

/**
 * Longueur au-delà de laquelle une formule n'est plus rendue insécable.
 *
 * 32 signes ≈ 15 em pour de la notation, soit la largeur utile d'une carte de
 * quête sur le plus petit téléphone visé, au corps du titre d'énoncé (20 px).
 * Au-delà, l'insécable ne « garde plus la formule sur une ligne » : il la fait
 * déborder de la carte et ouvre une barre de défilement horizontale sur toute
 * la page — pire que le défaut qu'on corrige.
 *
 * Le seuil ne coûte presque rien : mesuré sur le corpus (2 765 runs isolés dans
 * des énoncés arabes), **99,3 % tiennent en 32 signes** et le 99ᵉ centile est à
 * 27 — `(x − 4)(x + 2) = 0`, le cas signalé, en fait 18. Ce qui dépasse est une
 * CHAÎNE de calcul de corrigé (jusqu'à 132 signes relevés), qu'aucun réglage ne
 * fera tenir sur une ligne ; elle garde le comportement d'aujourd'hui.
 */
const NOWRAP_MAX = 32;

/**
 * Une flèche de PROSE : rien que des flèches, des espaces, et les blancs `___`/`………` d'un énoncé
 * à compléter. En arabe, `←` relie deux membres de phrase (`«…» ← قرائنُ`, « donc ») ; seule
 * entre deux mots arabes, elle prend le sens de la phrase et se dessine telle qu'écrite — une
 * flèche ne se miroite pas. L'isoler n'apporte rien et, dès que la suite compte deux signes
 * (`_ ←`, `← →`), la lit à l'envers. Une flèche DE FORMULE garde son isolat : elle a un chiffre
 * ou une lettre dans son run (`2 → 4`, `2Al + 3Cl₂ → 2AlCl₃`).
 */
const PROSE_ARROW_RE = /^[\s←→⟵⟶⟸⟹⟺⇐⇒⇔_…]+$/u;

/**
 * Un signe de LIAISON au bord d'une formule, espacé d'elle : la flèche de `10 ← رقمٌ واحد`, le `=` de
 * `المساحة = (AB × CH) ÷ 2`, le `+` de `جا²(x) + جتا²(x) = 1`, le tiret de `500 g — لذلك`. Il relie la
 * formule au mot arabe voisin : il est de la phrase. Dans l'isolat il passait à l'autre bout de la
 * formule — `المساحة (AB × CH) ÷ 2 =`, `← 10 رقمٌ` ; dehors, neutre entre deux forts droite-à-gauche,
 * il se dessine entre les deux, là où l'auteur l'a écrit.
 *
 * Restent à la formule : un signe COLLÉ (`−5`, `AB→`), un signe intérieur (`2 → 4`), et les relations
 * d'ordre et d'appartenance (`الشرط ≤ 3`, `∈`), dont le glyphe se retourne au niveau de la phrase.
 */
const LINK_SIGN = "[=≈≠+\\-−–—×÷←→⟵⟶⟸⟹⟺⇐⇒⇔]";
const LEADING_LINK_RE = new RegExp(`^\\s*${LINK_SIGN}(?=\\s)`, "u");
const TRAILING_LINK_RE = new RegExp(`\\s+${LINK_SIGN}\\s*$`, "u");

/** La condition exacte qu'applique {@link isolateLtrRuns} à un segment non arabe. */
function needsLtrIsolate(segment: string): boolean {
  if (PROSE_ARROW_RE.test(segment)) return false;
  return (
    (BIDI_FLIP_SIGNAL.test(segment) &&
      (!SOLO_BRACKETS_RE.test(segment) || STRONG_FLIP_SIGNAL.test(segment))) ||
    SIGNED_NUMBER.test(segment) ||
    DIGIT_FIRST_FORMULA.test(segment) ||
    LEADING_SIGN_LETTER.test(segment) ||
    PRIMED_LETTER.test(segment) ||
    QUANTITY.test(segment)
  );
}

/**
 * Vrai si un segment mêle parenthèses et crochets : une demi-droite `[OI)`, un intervalle `]2 ; 5)`
 * ou `(2 ; 5]`, où une parenthèse s'apparie à un crochet, ou un crochet resté seul (`]a ; b[` à
 * la française). Ce n'est jamais de la prose : on n'y retire aucune parenthèse. Des crochets bien
 * appariés (`[AB]`, `[BD]:`) n'y changent rien.
 */
function hasMixedDelimiters(segment: string): boolean {
  const open: string[] = [];
  for (const char of segment) {
    if (char === "(" || char === "[") {
      open.push(char);
    } else if (char === ")" || char === "]") {
      const wanted = char === ")" ? "(" : "[";
      const top = open[open.length - 1];
      if (top === wanted) open.pop();
      else if (top !== undefined || char === "]") return true;
    }
  }
  return open.includes("[");
}

/** Un morceau d'un segment non arabe : de la prose (une parenthèse arabe), ou un candidat à l'isolat. */
type Piece = { text: string; prose: boolean };

/**
 * Découpe chaque segment non arabe aux parenthèses que le texte ARABE d'à côté ouvre ou ferme.
 *
 * Une parenthèse dont la compagne est dans UN AUTRE segment — de l'autre côté d'un mot arabe —
 * enferme du texte arabe : c'est de la prose, où qu'elle se trouve dans son segment. Au bord,
 * {@link peelEdgePunctuation} la retire déjà ; au MILIEU, elle restait dans l'isolat, qui la
 * dessine dans le sens gauche-à-droite, à l'envers du membre de phrase qu'elle borne :
 * `(بوحدة OI) : AB = |−2 − (−√2)| = |√2 − 2|` enfermait « بوحدة … : AB = … » et laissait `OI` dehors.
 * Les deux moitiés se jugent séparément — `OI` n'a rien à isoler, `AB = …` si — et la parenthèse,
 * neutre entre deux forts, prend le sens de la phrase.
 *
 * On apparie les parenthèses sur tout le texte (une pile), pas segment par segment. Restent
 * dans leur segment : les parenthèses sans compagne nulle part (`1)` qui numérote une ligne), celles
 * qui ont leur compagne dans le même segment (`(x − 4)(x + 2) = 0`), et tout segment qui mêle
 * parenthèses et crochets (voir {@link hasMixedDelimiters}).
 */
function splitAtParentheticals(segments: string[]): Piece[][] {
  const crossing = segments.map(() => new Set<number>());
  const open: Array<[segment: number, at: number]> = [];
  segments.forEach((segment, index) => {
    if (ARABIC_RE.test(segment) || hasMixedDelimiters(segment)) return;
    for (let at = 0; at < segment.length; at += 1) {
      if (segment[at] === "(") {
        open.push([index, at]);
      } else if (segment[at] === ")") {
        const companion = open.pop();
        if (companion && companion[0] !== index) {
          crossing[companion[0]].add(companion[1]);
          crossing[index].add(at);
        }
      }
    }
  });
  return segments
    .map((segment, index) => {
      // Au bord du segment, {@link peelEdgePunctuation} retire déjà la parenthèse AVEC ses espaces.
      const cuts = [...crossing[index]]
        .filter((at) => segment.slice(0, at).trim() && segment.slice(at + 1).trim())
        .sort((a, b) => a - b);
      if (!cuts.length) return [{ text: segment, prose: false }];
      const pieces: Piece[] = [];
      let from = 0;
      for (const at of cuts) {
        // Les espaces qui précèdent la parenthèse sont de la prose avec elle, comme au bord du segment.
        let start = at;
        while (start > from && /\s/u.test(segment[start - 1])) start -= 1;
        if (start > from) pieces.push({ text: segment.slice(from, start), prose: false });
        pieces.push({ text: segment.slice(start, at + 1), prose: true });
        from = at + 1;
      }
      if (from < segment.length) pieces.push({ text: segment.slice(from), prose: false });
      return pieces;
    })
    .map(splitAtQuotes)
    .map((pieces, index) => splitAfterArabicName(pieces, segments, index));
}

/** Un exposant collé au mot arabe qui le précède : `12 صم²`, `جا²(x)`. Il est de ce mot. */
const GLUED_EXPONENT_RE = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/u;
/** Une fonction au nom arabe — sinus, cosinus, tangente, PPCM, PGCD — juste avant sa parenthèse. */
const ARABIC_FUNCTION_RE = /(?<!\p{L}\p{M}*)[وف]?(?:جا|جتا|ظا|م\.م\.[قأ]|ق\.م\.أ)$/u;
const ARGUMENT_RE = /^\([^()]*\)/u;

/**
 * Détache ce qui, en tête d'un segment, est COLLÉ au mot arabe d'avant : son exposant, puis
 * l'argument de la fonction qu'il nomme. `جتا(30°) = √3/2` s'écrit de droite à gauche — le nom,
 * l'argument, le signe, la valeur ; pris dans un seul isolat, `(30°) = √3/2` se dessinait à
 * l'envers derrière `جتا`, la valeur collée au nom. L'argument est isolé seul, la suite jugée à part.
 *
 * La liste des fonctions est FERMÉE : `و(AC) ⊥ (BD)` commence aussi par une parenthèse collée à une
 * lettre arabe, mais c'est la conjonction « et » devant une formule entière.
 */
function splitAfterArabicName(pieces: Piece[], segments: string[], index: number): Piece[] {
  const [head, ...rest] = pieces;
  if (index === 0 || !head || head.prose) return pieces;
  const exponent = GLUED_EXPONENT_RE.exec(head.text)?.[0] ?? "";
  const after = head.text.slice(exponent.length);
  // `م.م.ق` tient sur cinq segments : on regarde la fin du texte, pas le seul segment d'avant.
  const before = segments.slice(Math.max(0, index - 6), index).join("");
  const argument = ARABIC_FUNCTION_RE.test(before) ? (ARGUMENT_RE.exec(after)?.[0] ?? "") : "";
  return [
    { text: exponent, prose: true },
    { text: argument, prose: false },
    { text: after.slice(argument.length), prose: false },
    ...rest,
  ].filter((piece) => piece.text);
}

/**
 * Guillemets et apostrophes typographiques — jamais un signe de formule, toujours de la prose.
 * `«` et `»` sont de plus des glyphes MIROIR : à hauteur de la phrase arabe ils se dessinent
 * retournés, comme il faut ; dans un isolat gauche-à-droite ils perdent ce miroir et passent de
 * l'autre côté de ce qu'ils bornent. `«(1) في رأيي` se lisait `(1)»في رأيي`, et dans
 * `«…» ← قرائنُ` le guillemet fermant venait après la flèche.
 */
const QUOTE_RE = /([«»“”‹›„])/u;

/**
 * Sort chaque guillemet d'un morceau candidat à l'isolat : il devient un morceau de prose, et ce
 * qui l'entoure se juge séparément (`«(1) ` → `«` + `(1)` + ` `, `» ← «` → `»` + ` ← ` + `«`).
 *
 * Les espaces qui bordent un fragment voisin d'un guillemet sortent eux aussi de l'isolat : dans
 * `«(1) في`, l'espace laissé dans l'isolat se dessinait du côté gauche-à-droite, entre le
 * guillemet et le numéro (`« (1)في`), au lieu de séparer le numéro du texte.
 */
function splitAtQuotes(pieces: Piece[]): Piece[] {
  return pieces.flatMap((piece) => {
    if (piece.prose || !QUOTE_RE.test(piece.text)) return [piece];
    return piece.text
      .split(QUOTE_RE)
      .filter(Boolean)
      .flatMap((text): Piece[] => {
        if (QUOTE_RE.test(text)) return [{ text, prose: true }];
        const [, lead, core, tail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/u) as RegExpMatchArray;
        return [
          { text: lead, prose: true },
          { text: core, prose: false },
          { text: tail, prose: true },
        ].filter((part) => part.text);
      });
  });
}

/**
 * Sépare un segment non arabe DÉJÀ jugé à isoler en `[attaque, formule, queue]`,
 * la ponctuation latine qui le borde (`.`, `,`, `;`, `:`) et la parenthèse qu'il
 * ouvre ou ferme sans sa compagne allant à l'attaque ou à la queue — dans les deux
 * sens : `2012 (` et `) ·` (la parenthèse s'ouvre ou se ferme APRÈS la formule, vers
 * le texte arabe qui suit), mais aussi `(x + 3` et `x + 3)` (la formule ouvre ou
 * ferme un membre de phrase arabe ; sa compagne est dans un autre segment).
 * `attaque + formule + queue` redonne toujours le segment.
 *
 * Pourquoi : isolée avec la formule, cette ponctuation se lit dans l'isolat
 * gauche-à-droite. Le point qui ferme `المجال هو [−3 ; −1].` se dessinait alors
 * entre le dernier mot arabe et la formule (à droite d'elle) au lieu d'être à
 * l'extrémité gauche de la ligne qui termine la phrase ; les deux points de
 * `أمثلة: √9 = 3` passaient après la formule ; et le « ( » de `… = 12 + 8√2 (الحدّان …)`,
 * qui ouvre un membre de phrase ARABE, restait à droite de la formule, du mauvais
 * côté du texte qu'il enferme. Hors de l'isolat, ces caractères sont des neutres
 * entre deux forts RTL : ils prennent le sens de la phrase, et l'appariement des
 * parenthèses fait le reste.
 *
 * Garde-fous : la ponctuation d'attaque n'est retirée que si un espace la suit
 * (`: √9`, jamais le point d'un décimal `.5`) ; une parenthèse n'est retirée que
 * si elle n'a pas de compagne DANS le segment — `(x − 4)(x + 2) = 0` reste entière,
 * et `(80 + 100) ÷ 2 = 90 ✓ (` ne perd que son « ( » final : celui d'attaque a sa
 * fermante, c'est la formule qui l'ouvre. On apparie vraiment les parenthèses (une
 * pile), on ne compare pas des totaux : `(80 + 100) ÷ 2 = 90 (` en compte deux
 * ouvrantes pour une fermante, sans que la première soit orpheline.
 * C'est la FORMULE (et non le segment entier) que les appelants soumettent à
 * {@link needsLtrIsolate} : un segment dont la seule raison d'être isolé était une
 * parenthèse de prose (`2012 (` dans le titre `مناظرة 2012 (تقني)`) ne l'est plus,
 * et se rend comme le navigateur sait le faire. Pas de retrait de parenthèse dans un
 * segment qui mêle parenthèses et crochets (`[OI)`, `]2 ; 5)`) : une demi-droite ou un
 * intervalle apparie une parenthèse à un crochet.
 */
function peelEdgePunctuation(segment: string): [lead: string, core: string, tail: string] {
  // `[OI)`, `]2 ; 5)` : une demi-droite ou un intervalle apparie une parenthèse à un crochet,
  // ce n'est jamais de la prose — on n'y retire que la ponctuation.
  const bracketed = hasMixedDelimiters(segment);
  let lead = "";
  let core = segment;
  let tail = "";
  for (;;) {
    const punctuation = /^\s*[.,;:]+(?=\s)/u.exec(core)?.[0];
    // Une fermante d'attaque n'a, par construction, aucune ouvrante avant elle : orpheline.
    const closer = /^\s*\)/u.exec(core)?.[0];
    const head = /^\s*\(/u.exec(core)?.[0];
    const opener =
      !bracketed && head && isUnmatchedOpener(core, head.length - 1) ? head : undefined;
    const link = LEADING_LINK_RE.exec(core)?.[0];
    const peeled = punctuation ?? closer ?? opener ?? link;
    if (!peeled) break;
    lead += peeled;
    core = core.slice(peeled.length);
  }
  for (;;) {
    const punctuation = /\s*[.,;:]+\s*$/u.exec(core)?.[0];
    // La coche « ✓ » qui conclut un calcul est un marqueur de PROSE, pas un signe de la formule :
    // dans l'isolat elle se retrouve à droite de la formule, donc collée au mot arabe qui la
    // précède et lue avant elle (`… على ✓ (ACQ)`) ; dehors, elle suit la formule dans le sens de
    // lecture de la phrase.
    const tick = /\s*✓\s*$/u.exec(core)?.[0];
    // Une ouvrante de queue n'a, par construction, aucune fermante après elle : orpheline.
    const opener = /\s*\(\s*$/u.exec(core)?.[0];
    const last = /\s*\)\s*$/u.exec(core)?.[0];
    const closer =
      !bracketed && last && isUnmatchedCloser(core, core.lastIndexOf(")")) ? last : undefined;
    const link = TRAILING_LINK_RE.exec(core)?.[0];
    const peeled = punctuation ?? tick ?? opener ?? closer ?? link;
    if (!peeled) break;
    tail = peeled + tail;
    core = core.slice(0, core.length - peeled.length);
  }
  return [lead, core, tail];
}

/** Vrai si la « ( » de `text` à l'indice `at` n'a aucune « ) » pour la fermer dans `text`. */
function isUnmatchedOpener(text: string, at: number): boolean {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return false;
  }
  return true;
}

/** Vrai si la « ) » de `text` à l'indice `at` n'a aucune « ( » pour l'ouvrir dans `text`. */
function isUnmatchedCloser(text: string, at: number): boolean {
  let depth = 0;
  for (let i = at; i >= 0; i--) {
    if (text[i] === ")") depth++;
    else if (text[i] === "(" && --depth === 0) return false;
  }
  return true;
}

/**
 * Caractères admis dans un jeton mathématique : chiffres, lettres latines,
 * opérateurs, relations, exposants/indices Unicode, délimiteurs, symboles et la
 * ponctuation qui colle à une formule. Tout le reste (lettres accentuées,
 * écriture arabe, guillemets typographiques…) marque de la prose et coupe le run.
 */
const MATH_TOKEN_CHARS =
  "0-9A-Za-z+\\-−–±*/=<>≤≥≠≈≡%‰¹²³⁰⁴-⁹⁺⁻₀-₉₊₋√∛∜×÷·^_()\\[\\]{}⟨⟩⌊⌋⌈⌉|‖πµσΩ∆°′″.,;:…!?∈∉∋∌⊂⊃⊄⊅⊆⊇⊈⊉⊊⊋∪∩∅ℝℕℤℚℂ∥⊥∠→⟶⟵⟸⟹⟺∑∏∫∞'";
const MATH_TOKEN_RE = new RegExp(`^[${MATH_TOKEN_CHARS}]+$`, "u");
/**
 * Un opérateur, une relation ou un délimiteur — ce qui fait d'une suite de jetons une formule.
 * Les barres `|x|` (valeur absolue) et `‖u‖` (norme) en sont : `|x| ≤ 2` est une équation.
 */
const MATH_OPERATOR_RE = /[+\-−–±*/=<>≤≥≠≈≡×÷·√∛∜()[\]{}⟨⟩⌊⌋⌈⌉|‖∈∉∋∌⊂⊃⊄⊅⊆⊇⊈⊉⊊⊋∪∩∥⊥→⟶⟵⟸⟹⟺∑∏∫^]/u;
/** Une relation : `x = 5` est une formule à lui seul, `2 + 3` demande deux jetons. */
const MATH_RELATION_RE = /[=<>≤≥≠≈≡⟹⟺]|&lt;|&gt;|&le;|&ge;/u;
/** Suite d'au moins trois lettres latines — un MOT, sauf s'il est dans la liste ci-dessous. */
const WORD_RE = /[A-Za-z]{3,}/gu;

/**
 * Les seuls mots de trois lettres et plus, TOUT EN MINUSCULES OU CAPITALISÉS, qui
 * appartiennent à une formule : noms de fonctions et unités SI. Tout autre mot de
 * cette forme coupe le run — c'est ce qui empêche l'atome d'avaler la phrase
 * anglaise qui l'entoure (`(like it), so it` était happé par la parenthèse avant
 * cette liste).
 *
 * Les mots à MAJUSCULE INTERNE n'ont pas besoin d'y figurer : `AlCl`, `NaOH`,
 * `SO`, `PGCD` ne sont pas des mots de prose — aucune langue n'écrit ainsi — et
 * {@link hasProseWord} les laisse passer sur ce seul critère. C'est ce qui rend
 * une équation-bilan de chimie (`2Al + 3Cl₂ → 2AlCl₃`) lisible comme une formule.
 */
const MATH_WORDS = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "sinh",
  "cosh",
  "tanh",
  "arcsin",
  "arccos",
  "arctan",
  "log",
  "exp",
  "lim",
  "sup",
  "inf",
  "min",
  "max",
  "abs",
  "det",
  "mod",
  "gcd",
  "lcm",
  "pgcd",
  "ppcm",
  "mol",
  "rad",
  "deg",
  "atm",
  "ppm",
  "kwh",
  "kpa",
  "hpa",
  "dag",
]);

/**
 * Un jeton est mathématique s'il n'emprunte que le jeu de caractères ci-dessus,
 * qu'aucun de ses mots n'est de la prose (voir {@link hasProseWord}), ET qu'il
 * porte un signe d'appartenance : un chiffre — indices et exposants Unicode
 * compris, pour `SO₂` —, un opérateur, une longueur ≤ 2 (`x`, `AB`, `n`), un symbole
 * composé (`HCl`, `NaOH`, voir {@link CHEMICAL_SYMBOL_RE}), ou un nom de fonction connu (`sin`, seul dans
 * `n₁ sin i₁ = n₂ sin i₂`). Un mot de
 * prose (`Calculer`, `solution.`, `museum)`) échoue au test des mots ; un mot
 * court sans opérateur (`the`) échoue au signe.
 */
function hasProseWord(token: string): boolean {
  for (const word of token.match(WORD_RE) ?? []) {
    if (MATH_WORDS.has(word.toLowerCase())) continue;
    if (/[A-Z]/u.test(word.slice(1))) continue; // majuscule interne : formule, pas prose
    return true;
  }
  return false;
}

/**
 * Un symbole composé qui n'est pas un mot : une majuscule collée à une minuscule qui la précède
 * (`NaOH`, `AlCl`, `CaCO`) ou un groupe de majuscules suivi de minuscules (`HCl`, `HBr`). Ni `RULES`
 * (un mot en capitales), ni `'If` ou `l'ONU` (l'apostrophe coupe).
 */
const CHEMICAL_SYMBOL_RE = /[a-z][A-Z]|^[A-Z]{2,}[a-z]+$/u;

function isMathToken(token: string): boolean {
  if (!token || !MATH_TOKEN_RE.test(token)) return false;
  if (hasProseWord(token)) return false;
  return (
    /[0-9₀-₉⁰-⁹¹²³]/u.test(token) ||
    MATH_OPERATOR_RE.test(token) ||
    token.length <= 2 ||
    CHEMICAL_SYMBOL_RE.test(token) ||
    MATH_WORDS.has(token.toLowerCase())
  );
}

/** Vrai quand la suite de jetons forme une formule (et pas une énumération de lettres). */
function isMathPhrase(tokens: string[]): boolean {
  const joined = tokens.join(" ");
  if (MATH_RELATION_RE.test(joined)) return true;
  return tokens.length > 1 && MATH_OPERATOR_RE.test(joined);
}

/**
 * Un jeton qu'un opérateur seul rattache à la formule : une suite de lettres
 * latines (`x` et `AB`, mais aussi `de`, `so`, `La`) ou un `?` isolé — inconnue
 * d'un énoncé de primaire dans `? + 250 = 700`, simple ponctuation dans
 * `… = 0 ?`. C'est le voisinage, pas le glyphe, qui tranche.
 */
const PROSE_SHAPED_RE = /^(?:[A-Za-z]+|\?)$/u;
/** Un jeton fait seulement d'opérateurs — `=`, `+`, `≤`, `→` : ce qui LIE une lettre à la formule. */
const BARE_OPERATOR_RE = /^[+\-−–±*/=<>≤≥≠≈≡×÷·∈∉∋∌⊂⊃⊄⊅⊆⊇⊈⊉⊊⊋∪∩∥⊥→⟶⟵⟸⟹⟺]+$/u;

/**
 * Rogne les bords d'un run des jetons purement alphabétiques qu'aucun opérateur
 * ne rattache à la formule, et rend les bornes `[début, fin]` retenues (`fin`
 * < `début` si tout tombe).
 *
 * C'est la garde qui sépare `x` de `de`. Les deux sont des jetons d'une ou deux
 * lettres, donc « mathématiques » ; mais dans `x = 5` le voisin de `x` est
 * l'opérateur nu `=`, alors que dans `la solution de (x − 4)(x + 2) = 0` le
 * voisin de `de` est `(x`. Sans ce rognage, l'atome insécable emportait le mot
 * qui précède la formule — et, en anglais, des bouts de phrase entiers
 * (`it), so it`).
 */
function trimProseEdges(tokens: string[], units = false): [number, number] {
  // Un opérateur nu rattache le jeton. Pour une ligne qui n'est QUE de la notation, une lettre SEULE
  // collée à un nombre l'est aussi (`10⁻¹⁹ C`, `6 × 10¹³ m` : une unité, pas un mot).
  const bound = (index: number, token: string) =>
    index >= 0 &&
    index < tokens.length &&
    (BARE_OPERATOR_RE.test(tokens[index]) ||
      (units && /^[A-Za-z]$/u.test(token) && /\d/u.test(tokens[index])));
  let low = 0;
  let high = tokens.length - 1;
  while (low <= high && PROSE_SHAPED_RE.test(tokens[low]) && !bound(low + 1, tokens[low])) low += 1;
  while (high >= low && PROSE_SHAPED_RE.test(tokens[high]) && !bound(high - 1, tokens[high])) {
    high -= 1;
  }
  return [low, high];
}

const run = (text: string, math: boolean): TextRun => ({
  text,
  math,
  nowrap: math && text.trim().length <= NOWRAP_MAX,
});

/**
 * Découpe une prose SANS arabe en runs, en marquant les seules formules. Rien
 * n'est réordonné ici — un texte latin dans un contexte latin n'a pas de bug
 * d'ordre : on marque uniquement pour que le rendu garde la formule d'un seul
 * tenant. Une chaîne de calcul trop longue pour une ligne n'est pas marquée du
 * tout : l'insécable la ferait déborder, et elle n'a rien à isoler.
 */
function splitLtrProse(text: string): TextRun[] {
  const pieces = text.split(/(\s+)/);
  const runs: TextRun[] = [];
  let prose: string[] = [];
  const flushProse = () => {
    if (prose.length) runs.push(run(prose.join(""), false));
    prose = [];
  };
  for (let index = 0; index < pieces.length; index += 1) {
    if (!isMathToken(pieces[index])) {
      prose.push(pieces[index]);
      continue;
    }
    // Étend le run tant que les jetons restent mathématiques (séparateurs compris),
    // puis rogne les mots que rien ne rattache à la formule.
    const spots: number[] = [];
    for (let scan = index; scan < pieces.length && isMathToken(pieces[scan]); scan += 2) {
      spots.push(scan);
    }
    const last = spots[spots.length - 1];
    const [low, high] = trimProseEdges(spots.map((spot) => pieces[spot]));
    const tokens = spots.slice(low, high + 1).map((spot) => pieces[spot]);
    const body = high < low ? "" : pieces.slice(spots[low], spots[high] + 1).join("");
    const whole = pieces.slice(index, last + 1).join("");
    const start = index;
    index = last;
    if (!tokens.length || !isMathPhrase(tokens) || body.trim().length > NOWRAP_MAX) {
      prose.push(whole);
      continue;
    }
    prose.push(pieces.slice(start, spots[low]).join(""));
    flushProse();
    runs.push(run(body, true));
    prose.push(pieces.slice(spots[high] + 1, last + 1).join(""));
  }
  flushProse();
  return runs;
}

/**
 * Découpe `text` en runs de prose et de formules, pour un rendu où la formule
 * tient d'un seul tenant.
 *
 * En contexte arabe la segmentation est **exactement** celle de
 * {@link isolateLtrRuns} — mêmes runs, même signal : le rendu n'isole donc ni
 * plus ni moins qu'aujourd'hui, il rend seulement l'isolat incassable. En
 * contexte latin il n'y a rien à isoler, on repère juste les formules.
 *
 * Les espaces qui bordent une formule appartiennent à la PROSE, pas au run :
 * posés dans le span insécable, ils supprimeraient la seule coupure possible
 * entre deux formules voisines (`[0 ; 10[ ، [10 ; 20[ ، [20 ; 30[` — la virgule
 * arabe n'admet aucun saut avant elle, l'espace qui la suit était pris dans
 * l'insécable), et une liste d'intervalles ne passerait plus jamais à la ligne :
 * elle débordait de la carte d'un téléphone (14 à 582 px mesurés).
 *
 * La ponctuation latine qui borde une formule (`.,;:`) est de la prose, elle
 * aussi : voir {@link peelEdgePunctuation}.
 */
export function splitMathRuns(text: string): TextRun[] {
  if (!text) return [];
  if (!ARABIC_RE.test(text)) return splitLtrProse(text);
  const runs: TextRun[] = [];
  const pushProse = (chunk: string) => {
    if (!chunk) return;
    const previous = runs[runs.length - 1];
    if (previous && !previous.math) previous.text += chunk;
    else runs.push(run(chunk, false));
  };
  const segments = text.match(SEGMENT_RE) ?? [];
  const pieces = splitAtParentheticals(segments);
  segments.forEach((segment, index) => {
    if (ARABIC_RE.test(segment)) {
      pushProse(segment);
      return;
    }
    for (const piece of pieces[index]) {
      if (piece.prose) {
        pushProse(piece.text);
        continue;
      }
      for (const span of isolationSpans(piece.text)) {
        if (!span.math) {
          pushProse(span.text);
          continue;
        }
        const [, lead, body, tail] = span.text.match(/^(\s*)([\s\S]*?)(\s*)$/u) as RegExpMatchArray;
        pushProse(lead);
        runs.push(run(body, true));
        pushProse(tail);
      }
    }
  });
  return runs;
}

/**
 * Vrai quand `line` est une ligne-équation : **rien que** de la notation, avec
 * un opérateur ou une relation. Une telle ligne se rend en bloc centré LTR,
 * séparée du texte de la question — la forme demandée pour un énoncé qui pose
 * une formule.
 *
 * Volontairement plus strict que `isMathExpression` (`src/shared/lib/utils.ts`),
 * qui sert à orienter le texte d'une OPTION et accepte donc n'importe quelle
 * suite de lettres latines (« Paris » y est « mathématique », sans dommage
 * puisqu'il est bien LTR). Ici une phrase de prose promue en bloc centré serait
 * un défaut visible : on exige que chaque jeton soit mathématique.
 */
export function isDisplayEquation(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  if (!tokens.every(isMathToken)) return false;
  // Un terme seul — `(3/21)³`, `√2`, `−5` — n'a ni relation ni opérateur entre deux jetons, mais il se
  // brouille dans un champ RTL (`(3/21)³` se lisait `³(3/21)`) : bloc gauche-à-droite s'il demande l'isolat
  // — et s'il porte un chiffre, une lettre ou un radical : `|---|---|`, ligne de tableau markdown, n'est pas une formule.
  if (tokens.length === 1) return /[0-9A-Za-z√∛∜]/u.test(tokens[0]) && needsLtrIsolate(tokens[0]);
  // Un mot que rien ne rattache à la formule reste de la prose, même seul sur sa
  // ligne : `A B C` n'est pas une équation à centrer.
  const [low, high] = trimProseEdges(tokens, true);
  if (low !== 0 || high !== tokens.length - 1) return false;
  return isMathPhrase(tokens);
}
