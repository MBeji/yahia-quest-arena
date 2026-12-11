// @vitest-environment node
import { describe, expect, it } from "vitest";
import { attributeLabel } from "../attributes";
import { fr } from "../fr";
import { en } from "../en";
import { ar } from "../ar";

/**
 * « Force / Sagesse » restaient en français dans l'interface arabe (audit de première
 * visite, 2026-11-12) : l'attribut d'une matière vient du contenu, écrit en français.
 */
describe("attributeLabel", () => {
  it("traduit les attributs connus dans la langue de l'interface", () => {
    expect(attributeLabel(ar, "Force")).toBe("القوة");
    expect(attributeLabel(ar, "Sagesse")).toBe("الحكمة");
    expect(attributeLabel(en, "Esprit")).toBe("Mind");
    expect(attributeLabel(fr, "Force")).toBe("Force");
  });

  it("reconnaît un attribut accentué ou en autre casse", () => {
    expect(attributeLabel(en, "Agilité")).toBe("Agility");
    expect(attributeLabel(ar, "LOGIQUE")).toBe("المنطق");
  });

  // Relecture des écrans connectés (S4c, 2026-12-11) : « VITALITE », « Mémoire »,
  // « Stratégie »… restaient en français dans l'interface arabe et anglaise — ce sont les
  // attributs que porte le catalogue en plus des six d'origine.
  it("traduit chaque attribut que le catalogue porte", () => {
    for (const raw of [
      "Vitalite",
      "Polyvalence",
      "Exploration",
      "Richesse",
      "Stratégie",
      "Mémoire",
      "قيم",
    ]) {
      expect(attributeLabel(ar, raw), raw).toMatch(/^[\u0600-\u06FF ]+$/);
      expect(attributeLabel(en, raw), raw).not.toMatch(/[\u0600-\u06FF]|é/);
    }
    expect(attributeLabel(ar, "Vitalite")).toBe("الحيوية");
    expect(attributeLabel(en, "Mémoire")).toBe("Memory");
    expect(attributeLabel(fr, "Vitalite")).toBe("Vitalité");
    expect(attributeLabel(fr, "قيم")).toBe("Valeurs");
  });

  it("laisse tel quel un attribut que le catalogue ne connaît pas", () => {
    expect(attributeLabel(ar, "Sciences")).toBe("Sciences");
    expect(attributeLabel(ar, "label")).toBe("label");
    expect(attributeLabel(ar, "")).toBe("");
  });
});
