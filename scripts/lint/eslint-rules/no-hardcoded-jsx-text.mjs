/**
 * `local/no-hardcoded-jsx-text` — un texte que l'élève LIT ne s'écrit pas en dur dans le
 * JSX : il vient d'un catalogue (`t.…`), pour exister dans les trois langues
 * (stabilisation 2026-12, `docs/stabilisation-2026-12/langue-interface.md` §6.4 point 8).
 *
 * Juge : le texte JSX et les attributs lus par l'élève ou son lecteur d'écran
 * (`aria-label`, `title`, `placeholder`, `alt`) quand ils sont littéraux et portent au
 * moins deux lettres d'affilée. Laisse passer la marque (entière, ou en deux `<span>`) et
 * « XP » (glossaire : invariants), une URL d'exemple, les symboles, chiffres et ponctuation.
 *
 * Née verte le 2026-12-11 (S5e). Les fichiers exemptés sont nommés dans `eslint.config.js`
 * (pages légales tant que l'arbitrage n° 2 n'a pas tranché leur traduction, écrans
 * d'administration, bloc de retour en français assumé) — la liste ne doit que décroître.
 */
const READ_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt"]);
const ALLOWED = new Set(["Na9ra Nal3ab", "نقرا نلعب", "Na9ra", "Nal3ab", "XP"]);
const URL_EXAMPLE = /^https?:\/\/\S+$/;
const TWO_LETTERS = /\p{L}{2,}/u;

function offending(raw) {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text || ALLOWED.has(text) || URL_EXAMPLE.test(text)) return null;
  const rest = [...ALLOWED].reduce((s, word) => s.split(word).join(" "), text);
  return TWO_LETTERS.test(rest) ? text : null;
}

/** @type {import('eslint').Rule.RuleModule} */
export const noHardcodedJsxText = {
  meta: {
    type: "problem",
    docs: { description: "Texte lu par l'élève : il vient d'un catalogue i18n, jamais en dur." },
    schema: [],
    messages: {
      text: "Texte en dur dans le JSX (« {{text}} ») : passe par un catalogue (`t.…`).",
      attribute: "Attribut `{{name}}` en dur (« {{text}} ») : passe par un catalogue (`t.…`).",
    },
  },
  create(context) {
    const literalOf = (value) => {
      if (!value) return null;
      if (value.type === "Literal" && typeof value.value === "string") return value.value;
      if (value.type === "JSXExpressionContainer") {
        const e = value.expression;
        if (e.type === "Literal" && typeof e.value === "string") return e.value;
        if (e.type === "TemplateLiteral" && e.expressions.length === 0)
          return e.quasis.map((q) => q.value.cooked ?? "").join("");
      }
      return null;
    };
    return {
      JSXText(node) {
        const text = offending(node.value);
        if (text) context.report({ node, messageId: "text", data: { text: text.slice(0, 40) } });
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : null;
        if (!name || !READ_ATTRIBUTES.has(name)) return;
        const raw = literalOf(node.value);
        const text = raw == null ? null : offending(raw);
        if (text)
          context.report({
            node,
            messageId: "attribute",
            data: { name, text: text.slice(0, 40) },
          });
      },
    };
  },
};
