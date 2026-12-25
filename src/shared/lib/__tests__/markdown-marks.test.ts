import { describe, expect, it } from "vitest";
import { renderLesson, renderSummary } from "@/shared/lib/markdown";

const html = (md: string) => renderLesson(md).html;

// Constat du 2026-11-18, laissé de côté le 15 : le corpus barre les FORMES FAUTIVES qu'il
// refuse (`jamais ~~tu parle~~`, 197 lignes) et le rendu les affichait avec leurs `~~` ; et les
// listes numérotées montraient un éclair à la place du numéro.
describe("renderLesson — le barré", () => {
  it("rend `~~forme fautive~~` en <del>, sans afficher les tildes", () => {
    const out = html("On écrit _tu parles_ (jamais ~~tu parle~~).");
    expect(out).toContain("<del>tu parle</del>");
    expect(out).not.toContain("~");
  });

  it("garde l'italique DANS le barré et le barré DANS l'italique (les deux ordres du corpus)", () => {
    expect(html("~~_a powerful argument_~~ (less idiomatic)")).toContain(
      "<del><em>a powerful argument</em></del>",
    );
    expect(html("jamais _~~je lui ai lu~~_.")).toContain("<em><del>je lui ai lu</del></em>.");
    expect(html("(et non _~~le ami~~_)")).toContain("(et non <em><del>le ami</del></em>)");
  });

  it("barre aussi dans une cellule de tableau", () => {
    const out = html(
      "| bon | faux |\n| --- | --- |\n| _She used to have._ | ~~She would have.~~ |",
    );
    expect(out).toContain("<td><del>She would have.</del></td>");
  });

  it("n'y voit pas un `~` d'approximation, ni des tildes vides ou isolés", () => {
    const out = html("De ~3 °C à ~5 °C, puis ~~ ~~ et ~~seul");
    expect(out).not.toContain("<del>");
    expect(out).toContain("De ~3 °C à ~5 °C, puis ~~ ~~ et ~~seul");
  });

  it("barre un texte arabe, et dans un résumé comme dans un cours", () => {
    expect(html("قل ~~اذهبوا~~ ذهبوا")).toContain("<del>اذهبوا</del>");
    expect(renderSummary("- **Piège** : jamais ~~tu parle~~").html).toContain(
      "<del>tu parle</del>",
    );
  });

  it("l'échappement passe d'abord : le contenu d'un barré ne devient jamais du balisage", () => {
    const out = html("~~<script>alert(1)</script>~~");
    expect(out).toContain("<del>&lt;script&gt;alert(1)&lt;/script&gt;</del>");
    expect(out).not.toContain("<script");
  });
});

describe("renderLesson — l'italique dans un gras", () => {
  it("ouvre et ferme l'italique contre la balise du gras (363 passages du corpus)", () => {
    expect(html("**_x_**")).toContain("<strong><em>x</em></strong>");
    expect(html("et **_gras italique_** fin")).toContain("<strong><em>gras italique</em></strong>");
  });

  it("ne prend toujours pas un indice de formule pour de l'italique", () => {
    expect(html("**S_D** et **t_u**")).not.toContain("<em>");
  });
});

describe("renderLesson — les listes numérotées portent leur numéro", () => {
  const numbers = (out: string) =>
    [...out.matchAll(/<span class="lesson-li__n">(\d+)<\/span>/g)].map((m) => Number(m[1]));

  it("écrit le numéro de chaque item dans une pastille, à l'intérieur du <li>", () => {
    const out = html("1. Premier\n2. Deuxième\n3. Troisième");
    expect(numbers(out)).toEqual([1, 2, 3]);
    expect(out).toContain(
      '<li class="lesson-li lesson-oli"><span class="lesson-li__n">1</span>Premier</li>',
    );
    expect(out.match(/<ol class="lesson-ol">/g)).toHaveLength(1);
  });

  it("garde le numéro de l'AUTEUR : une liste reprise après un paragraphe ne repart pas de 1", () => {
    const out = html("1. un\n2. deux\n\nUn paragraphe.\n\n3. trois\n4. quatre");
    expect(numbers(out)).toEqual([1, 2, 3, 4]);
    expect(out.match(/<ol class="lesson-ol">/g)).toHaveLength(2);
  });

  it("garde une numérotation voulue irrégulière (articles, étapes citées)", () => {
    expect(numbers(html("1. a\n5. b\n9. c"))).toEqual([1, 5, 9]);
  });

  it("numérote un item arabe, renvoyé à la ligne, sans toucher à son texte", () => {
    const out = html(
      [
        "3. نحسب الترتيب بتعويض 3 في إحدى الدالتَين ثمّ نتحقّق بالدالّة الأخرى حتّى نتأكّد من أنّ النقطة",
        "   مشتركة بين المستقيمين.",
        "4. نكتب الجواب.",
      ].join("\n"),
    );
    expect(numbers(out)).toEqual([3, 4]);
    expect(out).toContain("أنّ النقطة مشتركة بين المستقيمين.</li>");
  });

  it("ne numérote pas une puce", () => {
    expect(html("- un\n- deux")).not.toContain("lesson-li__n");
  });
});

describe("renderSummary — le corps d'une carte est une phrase, pas une liste", () => {
  const card =
    "- **Substituts lexicaux** : 1. la **répétition** · 2. un autre terme · 3. un pronom";

  it("garde « 1. » dans le texte quand le corps de la carte commence par un numéro", () => {
    const out = renderSummary(card).html;
    expect(out).not.toContain("<ol");
    expect(out).not.toContain("lesson-li__n");
    expect(out).toContain("1. la <strong>répétition</strong> · 2. un autre terme · 3. un pronom");
  });

  it("n'y touche pas quand le numéro n'est pas en tête du corps", () => {
    expect(renderSummary("- **Étapes** : d'abord 1. puis 2.").html).toContain("d'abord 1. puis 2.");
  });
});

describe("renderLesson — `\\.` : un numéro qui n'ouvre pas une liste", () => {
  it("rend `1\\. texte` en paragraphe, point nu, sans le contre-oblique", () => {
    const out = html("1\\. Une phrase qui commence par un numéro.");
    expect(out).toBe("<p>1. Une phrase qui commence par un numéro.</p>");
  });
});

describe("renderSummary — une directive hors carte est rendue, pas affichée", () => {
  it("rend `::: figure` d'un résumé en planche, sans `:::` résiduel", () => {
    const html = renderSummary(
      '- **A** : une idée\n::: figure Légende de la figure\n<svg viewBox="0 0 10 10"><path d="M0 0 L5 5"/></svg>\n:::\n- **B** : une autre',
    ).html;
    expect(html).not.toContain(":::");
    expect(html).toContain("Légende de la figure");
    expect(html).toContain("<svg");
  });
});

describe("code — en ligne et en bloc", () => {
  it("rend `x` en <code> et laisse ses * et _ tranquilles", () => {
    const html = renderLesson("On écrit `ch[i] * 2` puis `Valeur_Chiffre` ici.").html;
    expect(html).toContain('<code class="lesson-code" dir="ltr">ch[i] * 2</code>');
    expect(html).toContain('<code class="lesson-code" dir="ltr">Valeur_Chiffre</code>');
    expect(html).not.toContain("`");
    expect(html).not.toContain("<em>");
  });

  it("rend un bloc ``` en <pre> en gardant l'indentation, échappé", () => {
    const html = renderLesson("Avant\n\n```pascal\nIf a < b Then\n    x := 1;\n```\n\nAprès").html;
    expect(html).toContain(
      '<pre class="lesson-pre" dir="ltr"><code>If a &lt; b Then\n    x := 1;</code></pre>',
    );
    expect(html).not.toContain("```");
  });

  it("n'ouvre aucune porte : un <script> dans un bloc ou en ligne reste du texte", () => {
    const html = renderLesson("`<img onerror=x>`\n\n```\n<script>alert(1)</script>\n```").html;
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("le résumé aussi", () => {
    const html = renderSummary("- **Forme** : `had + participe`").html;
    expect(html).toContain('<code class="lesson-code" dir="ltr">had + participe</code>');
  });
});

describe("renderLesson — la barre échappée dans un tableau", () => {
  // `\|` est la barre écrite DANS une cellule (module, schéma de pile, effectif bâtonné).
  // Coupée comme un séparateur, elle ouvrait des colonnes et laissait un `\` à l'écran.
  it("garde dans sa cellule une barre échappée", () => {
    const result = html("| z | module |\n|---|---|\n| −z | \\|z\\| |\n| kz | \\|k\\|\\|z\\| |");
    expect(result).toContain("<tr><td>−z</td><td>|z|</td></tr>");
    expect(result).toContain("<tr><td>kz</td><td>|k||z|</td></tr>");
    expect(result).not.toContain("\\");
  });

  it("la garde aussi dans un en-tête, un gras et un code en ligne", () => {
    const result = html("| \\|u\\| (V) | **\\|a\\|** |\n|---|---|\n| 0 | `a \\| b` |");
    expect(result).toContain('<th scope="col">|u| (V)</th>');
    expect(result).toContain("<strong>|a|</strong>");
    expect(result).toContain('<code class="lesson-code" dir="ltr">a | b</code>');
    expect(result.match(/<t[hd]\b/g)).toHaveLength(4);
  });
});

// 2026-12-25 — un suffixe cité (`_-ed_`) gardait ses soulignés : ~550 passages, 177 leçons.
describe("renderLesson — l'italique souligné", () => {
  it("renders underscore italic that opens on a hyphen, an ellipsis, an apostrophe or a sign", () => {
    const result = html(
      "Add _-ed_ or _-ing_ : _…because it rains_, _'ll_, _£40 a week_, _— Oui, dit-il._ et _?_.",
    );
    for (const text of [
      "-ed",
      "-ing",
      "…because it rains",
      "'ll",
      "£40 a week",
      "— Oui, dit-il.",
      "?",
    ]) {
      expect(result).toContain(`<em>${text}</em>`);
    }
    expect(result).not.toContain("_");
  });

  it("closes underscore italic before Arabic punctuation, a slash or the end of a heading", () => {
    const result = html(
      "## Dropping _if_\n\nفي _مكتب_، ثمّ _كتب_؛ وهل _قرأ_؟\n\nSeuls _le_/_la_ changent.",
    );
    expect(html("| Phrase | Rôle |\n|---|---|\n| _elle dort._| verbe |")).toContain(
      "<td><em>elle dort.</em></td>",
    );
    expect(result).toContain("Dropping <em>if</em></h2>");
    for (const text of ["مكتب", "كتب", "قرأ", "le", "la"]) {
      expect(result).toContain(`<em>${text}</em>`);
    }
    expect(result).not.toContain("_");
  });

  it("renders underscore italic in a block title and a card title, but keeps a maths star", () => {
    const block = html("::: exemple La terminaison _-tion_ sur ℝ* et t*\nTexte.\n:::");
    expect(block).toContain("La terminaison <em>-tion</em> sur ℝ* et t*</p>");
    const card = renderSummary("- **The word _string_** — thin cord.").html;
    expect(card).toContain("The word <em>string</em></h3>");
  });

  it("never interprets author HTML in a title", () => {
    const result = html("::: exemple Le _<img src=x>_ cité\nTexte.\n:::");
    expect(result).not.toContain("<img");
    expect(result).toContain("&lt;img src=x&gt;");
  });
});
