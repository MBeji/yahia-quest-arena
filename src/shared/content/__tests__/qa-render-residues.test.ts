// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  auditFieldResidues,
  auditQuestionFieldResidues,
  auditRenderResidues,
} from "../../../../scripts/content/qa-render-residues.ts";

const msgs = (md: string) => auditRenderResidues(md, "s/c/cours").map((f) => f.msg);

describe("auditRenderResidues — ce que le renderer ne sait pas lire", () => {
  it("laisse passer un cours sain, code compris", () => {
    expect(
      msgs(
        "## Titre\n\nUn `code` ici.\n\n```pascal\nIf a > b Then\n  x := `1`\n```\n\n> citation\n\n| a | b |\n| --- | --- |",
      ),
    ).toEqual([]);
  });
  it("refuse un `>` seul", () => {
    expect(msgs("> a\n>\n> b").join()).toContain("lone `>`");
  });
  it("refuse un titre de niveau 4", () => {
    expect(msgs("#### Titre").join()).toContain("heading level 4");
  });
  it("refuse un backtick orphelin mais pas un bloc de code", () => {
    expect(msgs("un ` seul").join()).toContain("unpaired backtick");
    expect(msgs("```\n`\n```")).toEqual([]);
  });
  it("refuse un bloc ``` jamais refermé", () => {
    expect(msgs("```\ncode").join()).toContain("never closed");
  });
  it("refuse un tableau en citation ou indenté", () => {
    expect(msgs("> | a | b |").join()).toContain("table inside a quote");
    for (const line of ["   | --- | --- |", "\t|:---:|", "  --- | ---", " |  ---|"])
      expect(msgs(line).join(), line).toContain("indented table");
    for (const line of ["| --- | --- |", "   ---", "   | -- |"])
      expect(msgs(line), line).toEqual([]);
  });
  it("lit une figure de 200 000 caractères sans temps quadratique", () => {
    // Remplacée par des blancs, elle devient une ligne vide de cette longueur : l'ancien motif du
    // tableau indenté y passait ~20 s, le motif linéaire quelques millisecondes.
    const start = performance.now();
    expect(msgs(`<svg>${"x".repeat(200_000)}</svg>`)).toEqual([]);
    expect(performance.now() - start).toBeLessThan(2_000);
  });
  it("refuse du gras ou du code dans le titre d'une directive", () => {
    expect(msgs("::: figure La **carte** entière").join()).toContain("directive title");
  });
  it("ne regarde pas dans les figures SVG", () => {
    expect(msgs('<svg viewBox="0 0 1 1">\n>\n#### `\n</svg>')).toEqual([]);
  });
  it("refuse un caractère invisible, accepte LRM/RLM/ZWJ", () => {
    expect(msgs("a​b").join()).toContain("invisible");
    expect(msgs("a‎b‏c‍d")).toEqual([]);
  });
  it("refuse un chiffre arabo-indien", () => {
    expect(msgs("العدد ٣").join()).toContain("Eastern Arabic digit");
  });
  it("refuse une flèche à contresens dans la phrase arabe : elle montre le mot d'avant", () => {
    for (const line of [
      "عشب → أرنب",
      "**نبتةٌ** → «غزال»",
      "$$ نبتة → أرنب $$",
      "المقام 10 → رقمٌ واحد",
      "متساويان ⇒ المثلث قائم",
      "| الحلقة | عشب → أرنب |",
    ])
      expect(msgs(line).join(), line).toContain("next to an Arabic word points backwards");
    expect(
      auditFieldResidues("ما الجواب؟\nعشب → أرنب", "s/c/01-pratique")
        .map((f) => f.msg)
        .join(),
    ).toContain("points backwards");
  });
  it("refuse une flèche à contresens dans une formule, isolée de gauche à droite", () => {
    for (const line of ["نضاعف: 1 ← 2 ← 4 ثمّ", "نحلّ: 3x − 2 = 19 ← 3x = 21.", "من 3 ⟸ 5 ثمّ"])
      expect(msgs(line).join(), line).toContain("between two numbers or formulas");
  });
  it("accepte la flèche dans le sens de lecture, la flèche de formule et la flèche nommée", () => {
    for (const line of [
      "عشب ← أرنب",
      "المقام 10 ← رقمٌ واحد",
      "من (21 → 16,4) إلى",
      "2Al + 3Cl₂ → 2AlCl₃",
      "plante → lapin",
      "يربط بينها سهم (←) معناه الثابت",
      "$$ IA = BC/2 ⇒ المثلث ABC قائم $$",
      "| حساب سابقة k | ax + b = k ⟹ x = (k − b)/a |",
    ])
      expect(msgs(line), line).toEqual([]);
    // Parcours publics non repris : la règle les attend, elle ne les bloque pas.
    expect(auditRenderResidues("عشب → أرنب", "fiqh/c/cours")).toEqual([]);
  });
});

describe("champs de question", () => {
  it("refuse un backtick, accepte un texte propre", () => {
    expect(auditFieldResidues("la boucle `While`", "w")).toHaveLength(1);
    expect(auditFieldResidues("la boucle While", "w")).toHaveLength(0);
  });
  it("accepte un bloc de code refermé, pas un bloc laissé ouvert", () => {
    expect(auditFieldResidues("Lis :\n```python\nx = 1\n```\nQue vaut x ?", "w")).toEqual([]);
    expect(auditFieldResidues("Lis :\n```python\nx = 1", "w")).toHaveLength(1);
    expect(auditFieldResidues("```\nx = 1\n```\nla variable `x`", "w")).toHaveLength(1);
  });
  it("refuse un tableau d'énoncé que l'élève lirait en barres et en tirets", () => {
    const table = (sep: string) => auditFieldResidues(`Mesures\n| a | b |\n${sep}\n| 1 | 2 |`, "w");
    expect(table("|---|---|")).toHaveLength(0);
    expect(table("|---|---|---|")[0].msg).toContain("table");
  });
  it("parcourt le quiz et les exercices", () => {
    const flags = auditQuestionFieldResidues(
      {
        quiz: { questions: [{ prompt: "ok", options: [{ id: "a", text: "x" }] }] },
        exercises: [{ slug: "01-pratique", data: { questions: [{ explanation: "a `b`" }] } }],
      },
      "s/c",
    );
    expect(flags).toHaveLength(1);
    expect(flags[0].where).toContain("01-pratique");
  });
});
