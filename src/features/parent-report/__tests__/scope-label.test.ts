import { describe, expect, it } from "vitest";
import { scopeLabel } from "../insights/scope-label";

// Valeurs de `parcours` après la migration 20261211160000 : le filtre tel que le parent
// le lit dans chacune des trois langues.
const grade = {
  label: "1re année de base",
  labels: { fr: "1re année de base", en: "Year 1", ar: "السنة الأولى أساسي" },
};
const theme = {
  label: "Culture générale",
  labels: { fr: "Culture générale", en: "General knowledge", ar: "الثقافة العامة" },
};

describe("scopeLabel — les filtres du rapport parent dans la langue du parent", () => {
  it.each([
    ["fr", "1re année de base", "Culture générale"],
    ["en", "Year 1", "General knowledge"],
    ["ar", "السنة الأولى أساسي", "الثقافة العامة"],
  ])("%s", (locale, gradeLabel, themeLabel) => {
    expect(scopeLabel(grade, locale)).toBe(gradeLabel);
    expect(scopeLabel(theme, locale)).toBe(themeLabel);
  });

  it("retombe sur le français quand le serveur n'a pas encore les trois noms", () => {
    expect(scopeLabel({ label: "Culture générale" }, "ar")).toBe("Culture générale");
    expect(scopeLabel({ label: "Culture générale", labels: null }, "en")).toBe("Culture générale");
    expect(scopeLabel({ label: "X", labels: { fr: "X", en: " ", ar: null } }, "en")).toBe("X");
  });
});
