// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  NOMINAL_THRESHOLD_MB,
  QUOTA_MB,
  decide,
  formatIssueBody,
  isExercise,
  issueTitle,
  parseArgs,
  parseSizes,
} from "../db-size.mjs";

const MB = 1024 * 1024;
const base = (name, mb, tables = "") => parseSizes(`total|${mb * MB}\n${tables}`, name);

describe("db-size — lecture", () => {
  it("lit la taille et les plus grosses tables, bruit de psql compris", () => {
    const b = parseSizes(
      `BEGIN\ntotal|${222 * MB}\ntable|public.questions|${115 * MB}\ntable|public.chapters|${38 * MB}\n\nCOMMIT\n`,
      "PROD",
    );
    expect(b.mb).toBe(222);
    expect(b.tables).toEqual([
      { name: "public.questions", mb: 115 },
      { name: "public.chapters", mb: 38 },
    ]);
  });

  it("une base non lue LÈVE : jamais « sous le seuil » d'une mesure absente", () => {
    for (const text of ["", "total|\n", "total|0\n", "total|abc\n", "BEGIN\nCOMMIT\n"]) {
      expect(() => parseSizes(text, "TEST")).toThrow("taille illisible pour TEST");
    }
  });
});

describe("db-size — seuil", () => {
  it("compte la SOMME des deux bases : chacune seule passerait", () => {
    const bases = [base("PROD", 255), base("TEST", 150)];
    expect(decide(bases.slice(0, 1), NOMINAL_THRESHOLD_MB).over).toBe(false);
    expect(decide(bases.slice(1), NOMINAL_THRESHOLD_MB).over).toBe(false);
    expect(decide(bases, NOMINAL_THRESHOLD_MB)).toEqual({ totalMb: 405, over: true });
  });

  it("alerte AU seuil, se tait juste en dessous", () => {
    expect(decide([base("PROD", 300), base("TEST", 100)], 400).over).toBe(true);
    expect(decide([base("PROD", 300), base("TEST", 99)], 400).over).toBe(false);
  });

  it("le seuil reste sous le plafond, même si Supabase compte en Mo décimaux", () => {
    expect((NOMINAL_THRESHOLD_MB * MB) / 1e6).toBeLessThan(QUOTA_MB);
  });
});

describe("db-size — issue et arguments", () => {
  const bases = [base("PROD", 300, `table|public.questions|${115 * MB}`), base("TEST", 120)];

  it("dit le total, le détail par base et le geste", () => {
    const body = formatIssueBody({ bases, totalMb: 420, thresholdMb: 400, exercise: false });
    expect(issueTitle(420, false)).toBe("🗄️ Bases Supabase : 420 Mo sur 500");
    expect(body).toContain("| PROD | 300 Mo | `public.questions` 115 Mo |");
    expect(body).toContain("| TEST | 120 Mo | — |");
    expect(body).toContain("**Geste**");
    expect(body).not.toContain("Exercice");
  });

  it("un autre seuil que le nominal est un exercice, et le dit", () => {
    expect(isExercise(400)).toBe(false);
    expect(isExercise(100)).toBe(true);
    expect(issueTitle(420, true)).toMatch(/^\[EXERCICE\]/);
    expect(formatIssueBody({ bases, totalMb: 420, thresholdMb: 100, exercise: true })).toContain(
      "**Exercice** — seuil 100 Mo au lieu de 400",
    );
  });

  it("refuse un seuil ou un argument qui ne veut rien dire", () => {
    expect(parseArgs([]).thresholdMb).toBe(NOMINAL_THRESHOLD_MB);
    expect(() => parseArgs(["--threshold-mb", "abc"])).toThrow("--threshold-mb invalide");
    expect(() => parseArgs(["--threshold-mb", "0"])).toThrow("--threshold-mb invalide");
    expect(() => parseArgs(["--inconnu"])).toThrow("argument inconnu");
  });
});
