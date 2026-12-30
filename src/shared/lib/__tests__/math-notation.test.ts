import { describe, expect, it } from "vitest";
import {
  composeMath,
  composeMathHtml,
  newReading,
  textOf,
  type MathNode,
} from "@/shared/lib/math-notation";
import { textOfHtml } from "./text-of-html";

/** Un dessin lisible de l'arbre : `{n|d}` fraction, `_[…]` indice, `^[…]` exposant, `√[…]`, `→[…]`. */
function draw(nodes: MathNode[]): string {
  return nodes
    .map((node) => {
      if (typeof node === "string") return node;
      const kids = draw(node.kids);
      const [name] = node.cls.split(" ");
      if (name === "mx-h" || name === "mx-root__sign") return "";
      if (name === "mx-frac") {
        const [above, , below] = node.kids;
        return `{${draw([above])}|${draw([below])}}`;
      }
      if (name === "mx-sub" || name === "mx-ss__d" || name === "mx-lim__u") return `_[${kids}]`;
      if (name === "mx-sup" || name === "mx-ss__u") return `^[${kids}]`;
      if (name === "mx-root") return `√[${kids}]`;
      if (name === "mx-vec") return `→[${kids}]`;
      return kids;
    })
    .join("");
}
const drawn = (text: string) => draw(composeMath(text) ?? [text]);
const classes = (html: string) => [...html.matchAll(/class="(mx[^"]*)"/g)].map((m) => m[1]);

describe("composeMath — ce qui se compose", () => {
  it.each([
    // fractions
    ["(x + 1)/(x² − 3)", "{x + 1|x² − 3}"],
    ["x = 1/2", "x = {1|2}"],
    ["2π/3", "{2π|3}"],
    ["u_C/E = 1", "{u_[C]|E} = 1"],
    ["√3/2", "{√[3]|2}"],
    ["AB/AC = 5/7", "{AB|AC} = {5|7}"],
    ["AB/AC ≠ DE/DF", "{AB|AC} ≠ {DE|DF}"],
    ["f(a)/g(a) = 2", "{f(a)|g(a)} = 2"],
    ["1/cos(θ)", "{1|cos(θ)}"],
    ["y = E/R1", "y = {E|R1}"],
    ["4,2/2,0·10⁻³", "{4,2|2,0·10⁻³}"],
    ["(ln x)/x", "{ln x|x}"],
    // indices et exposants
    ["u_C(t)", "u_[C](t)"],
    ["f′_g(a)", "f′_[g](a)"],
    ["x_max", "x_[max]"],
    ["e^(−t/τ)", "e^[−t/τ]"],
    ["10^2", "10^[2]"],
    ["e^−x", "e^[−x]"],
    ["C_n^p", "C_[n]^[p]"],
    ["∫_0^{π/2} f", "∫_[0]^[π/2] f"],
    ["lim_{x→+∞} f(x)", "lim_[x→+∞] f(x)"],
    // radicaux et vecteurs
    ["√(x² + 1)", "√[x² + 1]"],
    ["√((a + b)/2)", "√[{a + b|2}]"],
    ["∛8", "√[8]"],
    ["AB⃗ = 2i⃗ − 3j⃗", "→[AB] = 2→[i] − 3→[j]"],
    ["‖AB⃗‖ = √5", "‖→[AB]‖ = √[5]"],
  ])("%s", (text, expected) => {
    expect(drawn(text)).toBe(expected);
  });
});

describe("composeMath — ce qui reste à plat, faute de certitude", () => {
  it.each([
    ["une unité", "à 3 m/s"],
    ["une unité composée", "en kg·m²/s²"],
    ["une densité", "2 000/cm²"],
    ["une probabilité conditionnelle", "p(A/B)"],
    ["un couple acide-base", "NH₄⁺/NH₃"],
    ["deux formules chimiques", "O₂/H₂O"],
    ["un dénominateur ambigu", "1/2x"],
    ["une fonction sans parenthèses", "ln x/x"],
    ["une date", "le 12/03/1956"],
    ["un jour et un mois", "au 14/7"],
    ["une année scolaire", "2031/2032"],
    ["deux mots", "il/elle"],
    ["deux sigles", "un compteur U/D"],
    ["deux lettres sans rien de mathématique autour", "les sons p/b"],
    ["un identificateur", "nom_fichier et F_Entier"],
    ["un exposant sans fin claire", "e^2x"],
    ["un carré dont on ignore s'il est sous le radical", "√x²"],
    ["une parenthèse jamais fermée", "√(x + 1 et u_(n"],
    ["une phrase", "Rien à composer ici."],
  ])("%s : %s", (_, text) => {
    expect(drawn(text)).toBe(text);
  });

  it("ne pose jamais une fraction dans une fraction", () => {
    expect(drawn("(1/3)/(2/5)")).toBe("{1/3|2/5}");
  });

  it("rend null quand il n'y a rien à composer : l'appelant garde son DOM", () => {
    expect(composeMath("Une phrase, 3 m/s.")).toBeNull();
  });
});

describe("composeMath — le texte de l'auteur est intact", () => {
  it.each([
    "(x + 1)/2 et √(x² + 1), puis u_C^2, C_n^p, AB⃗ et lim_{x→0} f.",
    "الحل x = (−b + √Δ)/(2a)، والشعاع AB⃗ هو u⃗.",
    "[(1/2 ; 3/4)] ; ]0 ; π/2[ ; _ ^ / √ (",
  ])("%s", (text) => {
    expect(textOf(composeMath(text) ?? [text])).toBe(text);
  });
});

describe("composeMathHtml", () => {
  it("n'émet que des <span class>, et garde les signes masqués", () => {
    const out = composeMathHtml("<p>x = 1/2</p>");
    expect(textOfHtml(out)).toBe("x = 1/2");
    const page = new DOMParser().parseFromString(out, "text/html");
    const added = [...page.querySelectorAll("p *")];
    expect(added.length).toBeGreaterThan(0);
    expect(added.every((el) => el.tagName === "SPAN")).toBe(true);
    expect(added.every((el) => el.getAttributeNames().join() === "class")).toBe(true);
    expect(out).toContain('<span class="mx-h">/</span>');
  });

  it("ne touche ni un attribut, ni un <code>", () => {
    const html = '<span aria-label="1/2 et u_C">a</span><code>u_C = 1/2</code>';
    expect(composeMathHtml(html)).toBe(html);
  });

  it("rend l'échappement tel qu'il l'a reçu : une balise écrite par l'auteur reste du texte", () => {
    const out = composeMathHtml("<p>√(&lt;img src=x onerror=1&gt;) &amp; 1/2</p>");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img src=x onerror=1&gt;");
    expect(out).toContain("&amp;");
  });
});

describe("le sens de lecture en arabe", () => {
  it("derrière du latin la fraction se lit avec lui ; derrière de l'arabe, avec la phrase", () => {
    expect(classes(composeMathHtml("<p>x = 1/2</p>"))[0]).toBe("mx mx--l");
    expect(classes(composeMathHtml("<p>x هو 1/2</p>"))[0]).toBe("mx");
  });

  it("`؛` et `؟` sont aussi arabes qu'une lettre", () => {
    expect(classes(composeMathHtml("<p>x = 4؛ 1/2</p>"))[0]).toBe("mx");
  });

  it("le latin d'un isolat ne donne son sens à rien de ce qui le suit", () => {
    expect(classes(composeMathHtml("<p>جا\u2066(x)\u2069 = 1/2</p>"))[0]).toBe("mx");
    expect(classes(composeMathHtml("<p>x \u2066(3)\u2069 = 1/2</p>"))[0]).toBe("mx mx--l");
  });

  it("le sens traverse un <strong>, pas un paragraphe", () => {
    expect(classes(composeMathHtml("<p><strong>x</strong> = 1/2</p>"))[0]).toBe("mx mx--l");
    expect(classes(composeMathHtml("<p>x</p><p>1/2</p>"))[0]).toBe("mx");
  });

  it("laisse la ponctuation de la phrase hors du bloc gauche-à-droite", () => {
    const [node] = composeMath("u⃗.", newReading()) ?? [];
    expect(node).toMatchObject({ cls: "mx-glue", kids: ["", { cls: "mx mx--l" }, "."] });
  });

  it("n'étire pas des parenthèses autour de prose arabe : isolées, elles se retourneraient", () => {
    expect(classes(composeMathHtml("<p>(أي 1/2 منها)</p>"))).not.toContain("mx-tall");
    expect(classes(composeMathHtml("<p>(1/2)</p>"))).toContain("mx-tall");
  });
});

describe("la largeur d'un téléphone", () => {
  it("un bloc court est insécable, un bloc long peut passer à la ligne", () => {
    expect(classes(composeMathHtml("1/2"))[0]).toBe("mx");
    const long = "√(a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p)";
    expect(classes(composeMathHtml(long))[0]).toContain("mx--wide");
  });
});
