// @vitest-environment node
import { describe, expect, it } from "vitest";
import { heroClassLabel } from "../hero-class";
import { fr } from "../fr";
import { en } from "../en";
import { ar } from "../ar";

describe("heroClassLabel", () => {
  it("traduit le code de classe dans la langue de l'interface", () => {
    expect(heroClassLabel(ar, "candidat")).toBe("مترشّح");
    expect(heroClassLabel(fr, "candidat")).toBe("Candidat Civil");
    expect(heroClassLabel(en, "s_rank")).toBe(en.dashboard.heroClasses.s_rank);
  });

  it("laisse telle quelle une valeur hors de la liste fermée", () => {
    expect(heroClassLabel(ar, "Guerrier des Equations")).toBe("Guerrier des Equations");
  });
});
