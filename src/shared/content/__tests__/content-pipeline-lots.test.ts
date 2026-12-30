// @vitest-environment node
import { describe, expect, it } from "vitest";
import { UPSERT_BATCH_MAX_CHARS, buildMigrationSql } from "../sql-builder.ts";

// La publication envoie une instruction par aller-retour : une question par `INSERT` coûtait 28 min
// pour onze matières (2026-12-30). Ces tests tiennent le groupement, et ce qu'il ne doit pas casser.

const question = (prompt: string) => ({
  type: "mcq" as const,
  prompt,
  options: [
    { id: "a", text: "1" },
    { id: "b", text: "2" },
  ],
  correctOption: "a" as const,
  explanation: "e",
});

const chapter = (n: number, padding: string) => ({
  slug: `0${n}-chapitre`,
  meta: { title: `t${n}`, description: "d", displayOrder: n, sources: [] },
  lesson: "l",
  summary: "s",
  quiz: { questions: [question(`Q-${n}-quiz`)] },
  exercises: [
    {
      slug: "ex1",
      data: {
        title: "exo",
        difficulty: 1,
        mode: "practice" as const,
        xpReward: 50,
        rewardCoins: 10,
        displayOrder: 1,
        questions: [1, 2, 3].map((i) => question(`Q-${n}-${i} ${padding}`)),
      },
    },
  ],
});

const build = (padding = "") =>
  buildMigrationSql({
    meta: {
      id: "math",
      nameFr: "M",
      description: "d",
      attribute: "Force",
      colorToken: "subject-math",
      icon: "Calculator",
      displayOrder: 1,
      contentLanguage: "fr" as const,
      themeId: "ecole-tn",
      gradeSlug: "9eme-base",
      isPremium: false,
    },
    chapters: [chapter(1, padding), chapter(2, padding)],
  });

const inserts = (sql: string, table: string) =>
  sql.match(new RegExp(`^INSERT INTO public\\.${table} [\\s\\S]*?;$`, "gm")) ?? [];

describe("buildMigrationSql — lignes groupées", () => {
  it("écrit chapitres, exercices et questions en une instruction chacun, sous la borne", () => {
    const sql = build();
    expect(inserts(sql, "chapters")).toHaveLength(1);
    expect(inserts(sql, "exercises")).toHaveLength(1);
    expect(inserts(sql, "questions")).toHaveLength(1);
  });

  it("coupe au-delà de la borne sans perdre, doubler ni déplacer une question", () => {
    const sql = build("x".repeat(UPSERT_BATCH_MAX_CHARS / 2));
    const batches = inserts(sql, "questions");
    expect(batches.length).toBeGreaterThan(1);
    for (const batch of batches) expect(batch).toContain("ON CONFLICT (id) DO UPDATE SET");
    expect(sql.match(/Q-\d-\w+/g)).toEqual(
      ["quiz", 1, 2, 3].map((i) => `Q-1-${i}`).concat(["quiz", 1, 2, 3].map((i) => `Q-2-${i}`)),
    );
  });

  it("émet seule une ligne plus longue que la borne", () => {
    const batches = inserts(build("x".repeat(UPSERT_BATCH_MAX_CHARS + 1)), "questions");
    expect(batches.filter((b) => b.length > UPSERT_BATCH_MAX_CHARS)).toHaveLength(6);
  });

  it("écrit les parents avant les enfants (clés étrangères)", () => {
    const sql = build("x".repeat(UPSERT_BATCH_MAX_CHARS / 2));
    const last = (table: string) => sql.lastIndexOf(`INSERT INTO public.${table} `);
    expect(last("chapters")).toBeLessThan(sql.indexOf("INSERT INTO public.exercises "));
    expect(last("exercises")).toBeLessThan(sql.indexOf("INSERT INTO public.questions "));
  });
});
