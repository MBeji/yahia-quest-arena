/**
 * Compose la notation mathématique que le corpus écrit déjà en texte : `(x + 1)/2`, `u_C`,
 * `e^(−t/τ)`, `√(x² + 1)`, `AB⃗`. Une fraction se pose sur deux étages, un indice descend, un
 * exposant monte, un radical couvre son contenu, une flèche couvre les deux lettres d'un vecteur.
 *
 * TROIS RÈGLES tiennent tout le module.
 *
 *  1. **Le texte ne change pas.** Composer, c'est poser des `<span class>` autour des caractères de
 *     l'auteur, jamais en ajouter, en ôter ni en remplacer : les signes que la mise en page rend
 *     inutiles (`_`, `^`, `/`, les parenthèses d'un numérateur) restent dans la page, masqués à
 *     l'œil ({@link HIDDEN}). `textContent` est donc identique avant et après — un lecteur d'écran
 *     lit toujours `(x + 1)/2`, une copie aussi, et le contrôle sur tout le corpus est une égalité.
 *  2. **Dans le doute, on ne compose pas.** Une notation laissée à plat reste celle que l'auteur a
 *     écrite ; une notation mal composée dit autre chose que lui. `1/2x` (la moitié de x, ou
 *     l'inverse de 2x ?), `m/s`, `p(A/B)`, `NH₄⁺/NH₃`, `il/elle`, `12/03/1956` restent à plat.
 *  3. **Rien que des `<span>` et des classes** : l'allowlist de DOMPurify n'a pas à grandir.
 *
 * Le même arbre sert les deux rendus : le HTML d'un cours ({@link composeMathHtml}) et les nœuds
 * React d'une question (`src/components/ui/svg-figure.tsx`). Le dessin est dans `styles.css`
 * (« Notation composée »). Pour les auteurs : `docs/notation-mathematique.md`.
 */

/** Un nœud composé : du texte nu, ou un `<span class="cls">` qui en contient d'autres. */
export type MathNode = string | { cls: string; kids: MathNode[] };

/** Ce que la mise en page remplace : présent dans le texte, invisible à l'écran. */
const HIDDEN = "mx-h";

const ARABIC = /\p{Script=Arabic}/u;
const PRIMES = "′″‴'’";
const VECTOR = "\u20D7";
const MARKS = "\u0302\u0304\u0305";
const UNI_SUB = "₀-₉₊₋₌₍₎ₐ-ₜᵢ-ᵪⱼ";
const UNI_SUP = "⁰¹²³⁴-⁹⁺⁻⁼⁽⁾ⁿⁱᵃ-ᶻʰ-ʸ";
/** Une lettre de formule. `ₙ` et `ˣ` sont de l'alphabet latin pour Unicode : ce sont des signes. */
const LETTER = new RegExp(
  `(?![${UNI_SUB}${UNI_SUP}])[\\p{Script=Latin}\\p{Script=Greek}\\u{1D400}-\\u{1D7FF}ℓ∆]`,
  "u",
);
const NUMBER = /\d+(?:[\u00A0\u202F]\d{3}(?!\d))*(?:[.,]\d+)?/uy;
/** Ce qui suit un facteur sans en être un autre : primes, flèches, indices et exposants Unicode. */
const POSTFIX = new RegExp(`[${VECTOR}${MARKS}${PRIMES}${UNI_SUB}${UNI_SUP}!°]+`, "uy");
const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

const FUNCTIONS =
  "arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cotan|cot|ln|log|exp|det|arg|card|mes|Re|Im";
const FUNCTION_NAME = new RegExp(`^(?:${FUNCTIONS})$`, "u");
/** `ln x/x` : la fonction porte sur `x`, pas sur `x/x` — on ne tranche pas. */
const FUNCTION_BEFORE = new RegExp(`(?:^|[^\\p{L}])(?:${FUNCTIONS})[${UNI_SUP}]*\\s$`, "u");

/** Unités : `m/s`, `g/mol`, `kg·m²/s²` se lisent sur une ligne, comme dans le manuel. */
const UNIT = `(?:da|[µμnmcdhkMG])?(?:mol|Wh|Hz|Pa|eV|rad|bar|tr|min|tour|[mgLlsVAWNJCFΩTHhKS])|°C?|div|u|DT?`;
const UNIT_PRODUCT = new RegExp(`^(?:${UNIT})[⁻¹²³⁴]*(?:[·.](?:${UNIT})[⁻¹²³⁴]*)*$`, "u");

type Factor = { from: number; to: number; nodes: MathNode[]; group?: string };
type Mode = { stack: boolean };

const span = (cls: string, ...kids: MathNode[]): MathNode => ({ cls, kids });
const hidden = (text: string): MathNode => span(HIDDEN, text);

/** L'indice de la fermante de `text[at]`, délimiteurs bien emboîtés ; -1 sinon. */
function closingAt(text: string, at: number): number {
  const stack: string[] = [];
  for (let i = at; i < text.length; i += 1) {
    const close = OPENERS[text[i]];
    if (close) stack.push(close);
    else if (text[i] === ")" || text[i] === "]" || text[i] === "}") {
      if (stack.pop() !== text[i]) return -1;
      if (stack.length === 0) return i;
    }
  }
  return -1;
}

function matchAt(re: RegExp, text: string, at: number): string {
  re.lastIndex = at;
  return re.exec(text)?.[0] ?? "";
}

const charAt = (text: string, at: number) =>
  at < text.length ? String.fromCodePoint(text.codePointAt(at) as number) : "";

/** La suite de lettres qui commence en `at`. */
function lettersAt(text: string, at: number): string {
  let end = at;
  for (let c = charAt(text, end); c && LETTER.test(c); c = charAt(text, end)) end += c.length;
  return text.slice(at, end);
}

const isTall = (node: MathNode): boolean =>
  typeof node !== "string" && (node.cls === "mx-frac" || node.kids.some(isTall));

/** Une paire de délimiteurs et son contenu ; hauts quand ils enferment une fraction posée. */
function delimited(open: string, inner: MathNode[], close: string): MathNode[] {
  // Autour de prose arabe, les parenthèses suivent la phrase : isolées, elles se retourneraient.
  if (!inner.some(isTall) || ARABIC.test(textOf(inner))) return [open, ...inner, close];
  return [span("mx-tall", open), ...inner, span("mx-tall", close)];
}

/* ---------------------------------------------------------------- indices et exposants */

/** Un indice ou un exposant : ce qu'il montre, et où il finit. `null` : on ne tranche pas. */
type Script = { node: (cls: string) => MathNode; to: number };

function scriptAt(text: string, at: number, sign: "_" | "^"): Script | null {
  const start = at + 1;
  const open = text[start];
  if (open === "(" || open === "{") {
    const close = closingAt(text, start);
    if (close < 0 || !text.slice(start + 1, close).trim()) return null;
    const inner = parse(text.slice(start + 1, close), { stack: false });
    const head = hidden(sign + open);
    return { node: (cls) => span(cls, head, ...inner, hidden(text[close])), to: close + 1 };
  }
  const token = sign === "_" ? subscriptToken(text, start) : superscriptToken(text, start);
  if (!token) return null;
  const inner = parse(token, { stack: false });
  return { node: (cls) => span(cls, hidden(sign), ...inner), to: start + token.length };
}

/** `u_C`, `x_max`, `U_R₀m`, `N_1`. Le nom d'un sous-programme (`F_Entier`) n'est pas un indice. */
function subscriptToken(text: string, at: number): string {
  const token = matchAt(SUB_TOKEN, text, at);
  if (!token || SUBPROGRAM.test(token)) return "";
  if (text[at + token.length] === "_") {
    // `x_Ay_B` : la dernière lettre porte l'indice suivant. `l_eau_ ` : de l'italique resté en clair.
    const next = charAt(text, at + token.length + 1);
    return token.length > 1 && /[\p{L}\d({]/u.test(next) ? token.slice(0, -1) : "";
  }
  return token;
}
const SUB_TOKEN = new RegExp(
  `(?:[\\p{Script=Latin}\\p{Script=Greek}ℓ∞]|\\d)(?:[\\p{Script=Latin}\\p{Script=Greek}ℓ\\d${UNI_SUB}]|[′'](?![\\p{L}]))*`,
  "uy",
);
const SUBPROGRAM = /^(?!S(?:min|max)\b)\p{Lu}\p{Ll}{3,}|^\p{L}{10,}/u;

/** `e^x`, `10^2,5`, `e^−x`, `e^√x`. `e^2x` ne dit pas où finit l'exposant. */
function superscriptToken(text: string, at: number): string {
  const sign = /[-−+]/u.test(text[at] ?? "") ? text[at] : "";
  const from = at + sign.length;
  const number = matchAt(NUMBER, text, from);
  if (number) return LETTER.test(charAt(text, from + number.length)) ? "" : sign + number;
  if (text[from] === "√") {
    const radicand = matchAt(NUMBER, text, from + 1) || singleLetter(text, from + 1);
    return radicand && `${sign}√${radicand}`;
  }
  const letter = singleLetter(text, from) || (/[+*∞]/u.test(text[from] ?? "") ? text[from] : "");
  return letter && sign + letter;
}

/** Une lettre SEULE et ses signes collés (`uₙ`, `x′`), ou rien si un mot commence là. */
function singleLetter(text: string, at: number): string {
  const c = charAt(text, at);
  if (!c || !LETTER.test(c)) return "";
  const letter = c + matchAt(POSTFIX, text, at + c.length);
  return LETTER.test(charAt(text, at + letter.length)) ? "" : letter;
}

/**
 * Ce qui peut porter un indice : une lettre seule, derrière un nombre ou une autre notation
 * (`u_C`, `4y_I`, `ΔE_c`, `du_C`, `pK_a`, `lim_`), une fermante, un signe de somme. `conv_bloc`,
 * `RC0_bit` sont des identificateurs.
 */
const CARRIES_SUB = new RegExp(
  `(?:^|[^\\p{Script=Latin}\\d_]|\\d)(?:\\p{Script=Greek}|[dp∆]|[a-z](?=\\p{Lu}|\\p{Script=Greek}))?(?:\\p{Script=Latin}|\\p{Script=Greek}|ℓ|pH)[${VECTOR}${MARKS}°${PRIMES}${UNI_SUP}]*$|(?:^|[^\\p{L}])(?:lim|log|max|min|sup|inf|mes|Vect)$|[)\\]|‖∫∑Σ∏⋃⋂∘]$|[\\u{1D400}-\\u{1D7FF}][${VECTOR}${PRIMES}]*$`,
  "u",
);
const LIMIT_BEFORE = /(?:^|[^\p{L}])(lim|max|min|sup|inf)$/u;
const PRIME_BEFORE = new RegExp(`[${VECTOR}${PRIMES}${UNI_SUP}]$`, "u");

/* ---------------------------------------------------------------- vecteurs, radicaux */

/** Les lettres que couvre la flèche en `at` : deux points (`AB⃗`, `AA′⃗`), ou une seule grandeur. */
const VECTOR_LETTERS = new RegExp(
  `(?:[\\p{Lu}][${PRIMES}${UNI_SUB}]*[\\p{Lu}]|[ox][${PRIMES}]?[xyz]|\\p{L}|0)[${PRIMES}${UNI_SUB}]*$`,
  "u",
);

function radicalAt(text: string, at: number, mode: Mode): Factor | null {
  const start = at + 1;
  const open = text[start];
  let inner: MathNode[];
  let to: number;
  if (open === "(" || open === "[") {
    const close = closingAt(text, start);
    if (close < 0) return null;
    inner = [hidden(open), ...parse(text.slice(start + 1, close), mode), hidden(text[close])];
    to = close + 1;
  } else {
    const nested = /[√∛∜]/u.test(open ?? "") ? radicalAt(text, start, mode) : null;
    const bars = matchAt(BARS, text, start);
    const token = matchAt(NUMBER, text, start) || bars || singleLetter(text, start);
    if (nested) {
      inner = nested.nodes;
      to = nested.to;
    } else if (token) {
      inner = parse(token, mode);
      to = start + token.length;
    } else return null;
    // `√x²` : le carré est-il sous le radical ? L'auteur ne l'a pas dit.
    if (RAISED.test(text.slice(to - (bars ? 0 : 1), to + 1))) return null;
  }
  return {
    from: at,
    to,
    nodes: [
      span(
        text[at] === "√" ? "mx-root" : "mx-root mx-root--n",
        span("mx-root__sign", text[at]),
        span("mx-root__body", ...inner),
      ),
    ],
  };
}
const RAISED = new RegExp(`[${UNI_SUP}^]`, "u");
const BARS = /\|[^|\s](?:[^|]*[^|\s])?\||‖[^‖\s](?:[^‖]*[^‖\s])?‖/uy;

/* ---------------------------------------------------------------- fractions */

/** Le contenu d'un opérande, sans ses groupes : ce qui reste doit être de la notation. */
function skeleton(operand: string): string {
  let out = "";
  for (let i = 0; i < operand.length; i += 1) {
    const close = OPENERS[operand[i]] ? closingAt(operand, i) : -1;
    if (close > 0) {
      out += "()";
      i = close;
    } else out += operand[i];
  }
  return out;
}

const CHEMICAL_FORMULA = new RegExp(`[${UNI_SUB}]\\p{Lu}|\\p{Lu}\\p{Ll}[${UNI_SUB}]`, "u");
const SCRIPTS = new RegExp(`[${VECTOR}${MARKS}${UNI_SUB}${UNI_SUP}]+`, "gu");
const BARE_FUNCTION_AT_END = new RegExp(`(?:^|[^\\p{L}])(?:${FUNCTIONS})[${UNI_SUP}]*$`, "u");
/** Des lettres et rien d'autre : `x/t`, `AB/AC`, mais aussi `p/b` (deux consonnes), `U/D`. */
const LETTERS_ONLY = /^[\p{Lu}\p{Ll}]+$/u;
/** Ce qui dit qu'une ligne parle de grandeurs, et pas de sons ou de sigles. */
const MATH_LINE = /[=≠≃≈≤≥<>√∈×·∞→²³]/u;
/** Le montage d'un compteur (`U/D`), une entrée-sortie, une conversion : des sigles. */
const ACRONYM_PAIR = /^(?:U\/D|D\/U|E\/S|R\/W|A\/D|D\/A|N\/A|A\/N|B\/D)$/u;
const CHARGE_AT_END = /[⁺⁻][)\]]*$/u;
const DIFFERENTIAL = /^d(?:\p{L}|pH)$/u;

/** Un opérande s'il n'est fait que de nombres, de lettres isolées, de fonctions et de groupes. */
function isOperand(operand: string, quotient: string): boolean {
  const flat = skeleton(operand);
  if (CHARGE_AT_END.test(flat)) return false; // NH₄⁺/NH₃ : un couple, pas un quotient
  const evidence = /[\d√()|‖·²³ⁿ\p{Script=Greek}]/u.test(quotient);
  const bare = flat.replace(/_(?:\(\)|[\p{L}\d]+)/gu, "");
  // Un nom de fonction sans son argument (`1/cos² x`) : l'argument resterait hors de la fraction.
  if (BARE_FUNCTION_AT_END.test(bare)) return false;
  for (const [word] of bare.replace(SCRIPTS, " ").matchAll(/[\p{L}\p{M}]{2,}/gu)) {
    if (FUNCTION_NAME.test(word) || DIFFERENTIAL.test(word) || word === "pH") continue;
    if (/^\p{Lu}{2}$/u.test(word)) continue; // deux points (AB/AC), un produit (1/RC)
    if (evidence && /^[a-z]{2}$/u.test(word)) continue; // kx²/2, 2ab/c
    // πx/2, ΔE/2, Lω₀/R ; rE/R — mais pas Cu/Zn.
    if (/^(?:\p{Script=Greek}\p{L}|\p{L}\p{Script=Greek}|[a-z][A-Z])$/u.test(word)) continue;
    return false;
  }
  // Une formule chimique (`O₂/H₂O`) : une majuscule derrière un indice.
  return !CHEMICAL_FORMULA.test(bare);
}

/** Un groupe de prose : `(un)/(une)`. Des mots de part et d'autre, aucun signe. */
const PROSE_GROUP = /^\([^\d=+−×·√_^]*\p{L}{2}[^\d=+−×·√_^]*\)$/u;

function isQuotient(num: string, den: string, before: string, after: string): boolean {
  if (!num || !den || before.endsWith("/") || after.startsWith("/")) return false;
  // `1/2x`, `λ/2π`, `1/(a)(b)` : le facteur suivant est-il au dénominateur ?
  // Un crochet peut fermer un intervalle à la française : `]0 ; π/2[`.
  if (LETTER.test(charAt(after, 0)) || /^(?:[\d√∛∜({_^%·×⋅∙]|\[[\p{L}\d(−√])/u.test(after))
    return false;
  if (/^\s×\s10[⁻⁰¹²³⁴-⁹^]/u.test(after)) return false;
  if (FUNCTION_BEFORE.test(before) || /÷\s*$/u.test(before)) return false;
  if (PRODUCT.test(num.slice(-1))) return false; // `C·B·/A` : le complément de A, en logique
  if (/^\d+$/u.test(num) && /^\d+$/u.test(den)) {
    // Une date (`10/03`, `au 31/12`), une année scolaire (`2025/2026`).
    if (/^0\d/u.test(num) || /^0\d/u.test(den) || `${num}/${den}` === "31/12") return false;
    if (/(?:^|\s)(?:le|au|du)\s$/iu.test(before) && Number(num) <= 31 && Number(den) <= 12)
      return false;
    if (num.length === 4 && den.length >= 2 && Number(den) % 100 === (Number(num) + 1) % 100)
      return false;
    return true;
  }
  if (/^[\d,.]+$/u.test(num) && /^[a-zµ]{2}[²³]?$/u.test(den) && UNIT_PRODUCT.test(den))
    return false; // 2 000/cm²
  if (UNIT_PRODUCT.test(num) && (UNIT_PRODUCT.test(den) || /\d\s$/u.test(before))) return false;
  // `p(A/B)` : la probabilité de A sachant B.
  if (/(?:^|[^\p{L}])[pP]\($/u.test(before) && after.startsWith(")")) return false;
  if (PROSE_GROUP.test(num) && PROSE_GROUP.test(den) && !/\p{L}{4}/u.test(num + den)) return false;
  if (LETTERS_ONLY.test(num) && LETTERS_ONLY.test(den) && !/\p{Script=Greek}/u.test(num + den)) {
    if (ACRONYM_PAIR.test(`${num}/${den}`) || /[^A-Za-z\u{1D400}-\u{1D7FF}ℓ]/u.test(num + den))
      return false;
    if ((before + after).trim() && !MATH_LINE.test(before + after)) return false;
  }
  const quotient = `${num}/${den}`;
  return isOperand(num, quotient) && isOperand(den, quotient);
}

/** Le numérateur ou le dénominateur : un groupe unique y perd ses parenthèses à l'écran. */
function operandNodes(text: string, factors: Factor[]): MathNode[] {
  const from = factors[0].from;
  const to = factors[factors.length - 1].to;
  const whole = text[from] === "(" && closingAt(text, from) === to - 1;
  const mode = { stack: false };
  return whole
    ? [hidden("("), ...parse(text.slice(from + 1, to - 1), mode), hidden(")")]
    : parse(text.slice(from, to), mode);
}

/* ---------------------------------------------------------------- lecture */

/** Un facteur sans ses indices : nombre, lettres, groupe, valeur absolue, radical. */
function coreAt(text: string, at: number, mode: Mode): Factor | null {
  const c = charAt(text, at);
  const number = matchAt(NUMBER, text, at);
  if (number) return { from: at, to: at + number.length, nodes: [number] };
  if (OPENERS[c]) {
    const close = closingAt(text, at);
    if (close < 0) return null;
    const inner = parse(text.slice(at + 1, close), mode, text.slice(0, at + 1), text.slice(close));
    return { from: at, to: close + 1, nodes: delimited(c, inner, text[close]), group: c };
  }
  if (/[√∛∜]/u.test(c)) return radicalAt(text, at, mode);
  if (c === "|" || c === "‖") {
    const bars = matchAt(BARS, text, at);
    if (!bars) return null;
    const inner = parse(bars.slice(1, -1), mode);
    return { from: at, to: at + bars.length, nodes: delimited(c, inner, c) };
  }
  if (/[∫∑∏⋃⋂]/u.test(c)) return { from: at, to: at + c.length, nodes: [c] };
  const letters = c && LETTER.test(c) ? lettersAt(text, at) : "";
  return letters ? { from: at, to: at + letters.length, nodes: [letters] } : null;
}

/** Un facteur et tout ce qui s'y attache : `x_A²`, `e^(−x)`, `AB⃗`, `f′_g(a)`. */
function factorAt(text: string, at: number, mode: Mode): Factor | null {
  const factor = coreAt(text, at, mode);
  if (!factor) return null;
  for (;;) {
    const postfix = matchAt(POSTFIX, text, factor.to);
    if (postfix) {
      const arrow = postfix.indexOf(VECTOR);
      const end = arrow < 0 ? postfix.length : arrow + 1;
      factor.to += end;
      if (arrow < 0) factor.nodes.push(postfix);
      else drawArrow(text, factor, postfix.slice(0, end));
      continue;
    }
    const sign = text[factor.to];
    if (sign !== "_" && sign !== "^") return factor;
    const before = text.slice(0, factor.to);
    if (sign === "_" && !CARRIES_SUB.test(before)) return factor;
    const script = scriptAt(text, factor.to, sign);
    if (!script) return factor;
    const limit = sign === "_" ? LIMIT_BEFORE.exec(before)?.[1] : undefined;
    if (limit) {
      const last = factor.nodes.pop() as string;
      const head = last.slice(0, last.length - limit.length);
      factor.nodes.push(...(head ? [head] : []), span("mx-lim", limit, script.node("mx-lim__u")));
      factor.to = script.to;
      continue;
    }
    // `C_n^p`, `∫_a^b` : l'indice et l'exposant l'un au-dessus de l'autre.
    const above = sign === "_" && text[script.to] === "^" ? scriptAt(text, script.to, "^") : null;
    if (above) {
      factor.nodes.push(span("mx-ss", script.node("mx-ss__d"), above.node("mx-ss__u")));
      factor.to = above.to;
      continue;
    }
    const tucked = sign === "_" && PRIME_BEFORE.test(before);
    factor.nodes.push(
      script.node(sign === "^" ? "mx-sup" : tucked ? "mx-sub mx-sub--tuck" : "mx-sub"),
    );
    factor.to = script.to;
  }
}

/** Pose la flèche sur ce qu'elle couvre, déjà lu : `3` + `MG` + `⃗` → `3`, vecteur(`MG`). */
function drawArrow(text: string, factor: Factor, postfix: string) {
  const plain = factor.nodes[factor.nodes.length - 1];
  const read = (typeof plain === "string" ? plain : "") + postfix.slice(0, -1);
  const covered = VECTOR_LETTERS.exec(read)?.[0];
  if (!covered) {
    factor.nodes.push(postfix);
    return;
  }
  if (typeof plain === "string") factor.nodes.pop();
  const rest = read.slice(0, read.length - covered.length);
  if (rest) factor.nodes.push(rest);
  const lone = [...covered.replace(SCRIPTS, "")].length === 1;
  factor.nodes.push(span(lone ? "mx-vec mx-vec--1" : "mx-vec", covered, hidden(VECTOR)));
}

/** Un produit collé continue le même terme : `2π`, `3·I·L`, `u⃗.v⃗`. */
const PRODUCT = /[·×⋅∙]/u;

/**
 * Lit `text` et rend ses nœuds. `before` et `after` ne servent qu'à juger un quotient au bord
 * d'un groupe (`p(A/B)`).
 */
function parse(text: string, mode: Mode, before = "", after = ""): MathNode[] {
  const out: MathNode[] = [];
  let term: Factor[] = [];
  const flush = () => {
    for (const factor of term) out.push(...factor.nodes);
    term = [];
  };
  let at = 0;
  while (at < text.length) {
    const c = charAt(text, at);
    if (c === "/" && term.length && mode.stack) {
      const den = denominatorAt(text, at + 1, mode);
      if (den) {
        const from = term[0].from;
        const num = text.slice(from, at);
        const left = before + text.slice(0, from);
        if (isQuotient(num, text.slice(den.from, den.to), left, text.slice(den.to) + after)) {
          const above = span("mx-frac__n", ...operandNodes(text, term));
          const below = span("mx-frac__d", ...operandNodes(text, [den]));
          term = [];
          out.push(span("mx-frac", above, hidden("/"), below));
          at = den.to;
          continue;
        }
      }
    }
    const factor = factorAt(text, at, mode);
    if (factor) {
      term.push(factor);
      at = factor.to;
      continue;
    }
    const glued = term.length > 0 && /\S/u.test(text[at + 1] ?? "");
    const dot = c === "." && text[at - 1] === VECTOR;
    if (glued && (PRODUCT.test(c) || dot)) {
      term.push({ from: at, to: at + c.length, nodes: [c] });
    } else {
      flush();
      out.push(c);
    }
    at += c.length;
  }
  flush();
  return merge(out);
}

/**
 * Le dénominateur : UN facteur — et ce qui en est inséparable : la puissance de dix d'un nombre
 * (`2,0·10⁻²`), le numéro d'un composant (`R1`), l'argument d'une fonction (`cos(θ)`, `sin α`).
 */
function denominatorAt(text: string, at: number, mode: Mode): Factor | null {
  const factor = factorAt(text, at, mode);
  if (!factor) return null;
  const name = text.slice(factor.from, factor.to);
  const power = matchAt(POWER_OF_TEN, text, factor.to);
  if (power && /^\d[\d,.\u00A0\u202F]*$/u.test(name)) {
    const ten = factorAt(text, factor.to + 1, mode);
    return ten && { ...factor, to: ten.to };
  }
  if (/^\p{Lu}$/u.test(name)) {
    return { ...factor, to: factor.to + matchAt(/\d{1,2}(?![\d,.]*\d)/uy, text, factor.to).length };
  }
  const isFunction = BARE_FUNCTION_AT_END.test(name);
  const gap = isFunction && text[factor.to] === " " ? 1 : 0;
  if (!isFunction && !(text[factor.to] === "(" && CALLABLE.test(name))) return factor;
  const argument = factorAt(text, factor.to + gap, mode);
  return argument ? { ...factor, to: argument.to } : factor;
}
const POWER_OF_TEN = new RegExp(`[·×]10(?=[${UNI_SUP}^])`, "uy");
const CALLABLE = new RegExp(`^[fghuvwpPFGHN][${PRIMES}${UNI_SUB}${UNI_SUP}]*$`, "u");

/** Recolle les textes voisins : la prose ressort en un seul nœud. */
function merge(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const node of nodes) {
    const last = out[out.length - 1];
    if (typeof node === "string" && typeof last === "string") out[out.length - 1] = last + node;
    else out.push(node);
  }
  return out;
}

/* ---------------------------------------------------------------- mise en ligne */

/** Largeur affichée, en signes : une fraction n'occupe que son plus long étage. */
function widthOf(node: MathNode): number {
  if (typeof node === "string") return node.length;
  if (node.cls === HIDDEN) return 0;
  const widths = node.kids.map(widthOf);
  if (node.cls === "mx-frac" || node.cls === "mx-ss" || node.cls === "mx-lim")
    return Math.max(...widths);
  return widths.reduce((sum, w) => sum + w, 0);
}

/** Au-delà, un bloc insécable déborderait d'un téléphone (même mesure que `NOWRAP_MAX`, bidi.ts). */
const NOWRAP_WIDTH = 28;

/**
 * Détache la ponctuation qui borde une formule : elle est de la phrase, et suit son sens. Dans le
 * bloc gauche-à-droite, le point final de `… هو u⃗.` passerait à droite de la formule.
 */
function peelProse(cluster: MathNode[], text: string): [string, MathNode[], string] {
  const formula = [...cluster];
  const first = formula[0];
  let lead = "";
  if (typeof first === "string") {
    while (/[«“"([]/u.test(first[lead.length] ?? "") && closingAt(text, lead.length) < 0)
      lead += first[lead.length];
    formula[0] = first.slice(lead.length);
  }
  const last = formula[formula.length - 1];
  let tail = "";
  if (typeof last === "string") {
    let end = last.length;
    while (end > 0 && isTrailingProse(text, text.length - (last.length - end) - 1)) end -= 1;
    tail = last.slice(end);
    formula[formula.length - 1] = last.slice(0, end);
  }
  return [lead, formula.filter((node) => node !== ""), tail];
}

function isTrailingProse(text: string, at: number): boolean {
  if (/[.,;:!?…،؛؟»”"]/u.test(text[at])) return true;
  if (text[at] !== ")" && text[at] !== "]") return false;
  for (let open = 0; open < at; open += 1)
    if (OPENERS[text[open]] && closingAt(text, open) === at) return false;
  return true;
}

/** Un signe qui peut valoir composition : sans lui, le texte ressort tel quel, sans lecture. */
const WORTH_READING = /[\u20D7/_^√∛∜]/u;
/** `؛` et `؟` sont, pour l'algorithme bidi, aussi arabes qu'une lettre ; `،` ne l'est pas. */
const STRONG_RTL = /[\p{Script=Arabic}\u061B\u061F]/u;
const STRONG_LTR = /[\p{Script=Latin}\p{Script=Greek}]/u;
/** Isolats Unicode posés par `bidi.ts`, et blancs : ils bornent une formule, ils n'en sont pas. */
const BOUNDARY = /([\u2066\u2069])/u;
const ISOLATE = "\u2066";
const END_ISOLATE = "\u2069";

/**
 * Le sens d'une fraction dans une phrase arabe. Posée sur deux étages, elle est un bloc : un
 * caractère NEUTRE pour l'algorithme bidi, là où `1/2` était un nombre. Derrière une lettre latine
 * (`x = 1/2`), ce nombre se lisait de gauche à droite avec elle ; neutre au bord de l'arabe, il
 * passerait de l'autre côté du `=`. La classe `mx--l` lui rend ce sens (`unicode-bidi: embed`).
 * Sans latin devant, le bloc reste neutre (`isolate`) : `1/2 + 1/3` suit la phrase, comme toute
 * arithmétique de chiffres (voir `bidi.ts`).
 *
 * Un isolat est, pour la phrase, un signe neutre : le latin qu'il contient ne donne son sens à rien
 * de ce qui le suit. `outer` garde le sens à reprendre à sa fermeture.
 */
export type Reading = { afterLatin: boolean; outer: boolean[] };
export const newReading = (): Reading => ({ afterLatin: false, outer: [] });

/**
 * Compose `text`, ou `null` s'il n'y a rien à composer — l'appelant garde alors son texte et le
 * DOM d'hier. `reading` porte le sens de lecture d'un morceau au suivant de la même ligne.
 */
export function composeMath(text: string, reading: Reading = newReading()) {
  const note = (chunk: string) => {
    for (const c of chunk) {
      if (c === ISOLATE) {
        reading.outer.push(reading.afterLatin);
        reading.afterLatin = true;
      } else if (c === END_ISOLATE) reading.afterLatin = reading.outer.pop() ?? false;
      else if (STRONG_LTR.test(c)) reading.afterLatin = true;
      else if (STRONG_RTL.test(c)) reading.afterLatin = false;
    }
  };
  if (!WORTH_READING.test(text)) {
    note(text);
    return null;
  }
  const out: MathNode[] = [];
  for (const part of text.split(BOUNDARY)) {
    if (!part) continue;
    // Un mot, ses signes collés et ses fractions forment un bloc que la ligne ne coupe pas :
    // sans lui, le navigateur coupe entre une fraction et la virgule qui la suit.
    let cluster: MathNode[] = [];
    const close = () => {
      const text = textOf(cluster);
      if (cluster.some((node) => typeof node !== "string")) {
        const [lead, formula, tail] = peelProse(cluster, text);
        const wide = formula.reduce((sum, node) => sum + widthOf(node), 0) > NOWRAP_WIDTH;
        const latin = reading.afterLatin || STRONG_LTR.test(text);
        const block = span(`mx${wide ? " mx--wide" : ""}${latin ? " mx--l" : ""}`, ...formula);
        out.push(lead || tail ? span("mx-glue", lead, block, tail) : block);
      } else out.push(...cluster);
      note(text);
      cluster = [];
    };
    for (const node of parse(part, { stack: true })) {
      if (typeof node !== "string") {
        cluster.push(node);
        continue;
      }
      for (const piece of node.split(/(\s+|\p{Script=Arabic}+)/u)) {
        if (!piece) continue;
        if (/^[\s\p{Script=Arabic}]/u.test(piece)) {
          close();
          out.push(piece);
          note(piece);
        } else cluster.push(piece);
      }
    }
    close();
  }
  const nodes = merge(out);
  return nodes.some((node) => typeof node !== "string") ? nodes : null;
}

/** Le texte d'une suite de nœuds — celui de l'auteur, toujours. */
export function textOf(nodes: MathNode[]): string {
  return nodes.map((node) => (typeof node === "string" ? node : textOf(node.kids))).join("");
}

const escapeText = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescapeText = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const toHtml = (nodes: MathNode[]): string =>
  nodes
    .map((node) =>
      typeof node === "string"
        ? escapeText(node)
        : `<span class="${node.cls}">${toHtml(node.kids)}</span>`,
    )
    .join("");

/** Des balises qui ne coupent pas une ligne : le sens de lecture les traverse. */
const INLINE_TAG = /^<\/?(?:strong|em|del)>$/u;

/**
 * Compose les TEXTES d'un HTML émis par `markdown.ts` — jamais une balise, un attribut ni un
 * `<code>`. L'entrée est déjà échappée, la sortie l'est par le même échappement.
 */
export function composeMathHtml(html: string): string {
  let reading = newReading();
  let code = false;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        if (part.startsWith("<code")) code = true;
        else if (part === "</code>") code = false;
        if (!INLINE_TAG.test(part)) reading = newReading();
        return part;
      }
      if (code || !part) return part;
      const nodes = composeMath(unescapeText(part), reading);
      return nodes ? toHtml(nodes) : part;
    })
    .join("");
}
