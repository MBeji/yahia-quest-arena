// @vitest-environment node
import { describe, it, expect } from "vitest";
import { isYoungReaderGrade, YOUNG_READER_GRADE_SLUGS } from "../young-readers";
import { OFFICIAL_PROGRAMME } from "../programme-officiel";

describe("isYoungReaderGrade — l'énoncé « petit lecteur » des 6-9 ans", () => {
  it("vaut pour les quatre premières années de base", () => {
    for (const slug of ["1ere-base", "2eme-base", "3eme-base", "4eme-base"]) {
      expect(isYoungReaderGrade(slug)).toBe(true);
    }
  });

  it("s'arrête à la 4ᵉ : 5ᵉ, 6ᵉ, collège, lycée et thèmes sans niveau gardent l'énoncé courant", () => {
    for (const slug of ["5eme-base", "6eme-base", "9eme-base", "bac-math", "", null, undefined]) {
      expect(isYoungReaderGrade(slug)).toBe(false);
    }
  });

  it("ne désigne que des niveaux qui existent au programme officiel (un slug renommé ne doit pas éteindre le style en silence)", () => {
    for (const slug of YOUNG_READER_GRADE_SLUGS) {
      expect(Object.keys(OFFICIAL_PROGRAMME)).toContain(slug);
    }
  });
});
