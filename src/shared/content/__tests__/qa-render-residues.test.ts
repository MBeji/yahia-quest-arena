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
    expect(msgs("   | --- | --- |").join()).toContain("indented table");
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
  it("refuse une flèche → entre deux mots arabes, qui pointe en arrière à l'écran", () => {
    for (const line of ["عشب → أرنب", "**نبتةٌ** → «غزال»", "كيف؟ → مسرعًا", "$$ نبتة → أرنب $$"])
      expect(msgs(line).join(), line).toContain("points backwards");
    expect(
      auditFieldResidues("عشب → أرنب", "s/c/01-pratique")
        .map((f) => f.msg)
        .join(),
    ).toContain("points backwards");
  });
  it("accepte la flèche dans le sens de lecture et la flèche de formule", () => {
    for (const line of [
      "عشب ← أرنب",
      "من (21 → 16,4) إلى",
      "2Al + 3Cl₂ → 2AlCl₃",
      "plante → lapin",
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
