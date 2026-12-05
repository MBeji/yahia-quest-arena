// @vitest-environment node
import { describe, expect, it } from "vitest";
import { heavyLockStatements } from "./sql-lock-scan";

// Le balayage garde les quatre builders : s'il ne voyait rien, leurs tests seraient verts pour rien.
describe("heavyLockStatements", () => {
  it.each([
    ["ALTER TABLE public.exercises ADD COLUMN x int;", "ALTER"],
    ["CREATE INDEX idx ON public.questions (exercise_id);", "CREATE"],
    ["CREATE OR REPLACE FUNCTION public.f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;", "CREATE"],
    ["ALTER TABLE public.exercises DROP CONSTRAINT exercises_mode_check;", "DROP"],
    ["TRUNCATE public.questions;", "TRUNCATE"],
    ["LOCK TABLE public.exercises IN ACCESS EXCLUSIVE MODE;", "LOCK TABLE"],
    ["REFRESH MATERIALIZED VIEW public.subject_leaderboard_totals;", "REFRESH MATERIALIZED VIEW"],
    ["ALTER TABLE public.questions DISABLE TRIGGER ALL;", "DISABLE/ENABLE TRIGGER"],
    ["VACUUM FULL public.questions;", "VACUUM"],
    ["NOTIFY pgrst, 'reload schema';", "NOTIFY"],
    ["SELECT pg_notify('pgrst', 'reload schema');", "NOTIFY"],
    ["GRANT SELECT ON public.exercises TO anon;", "GRANT/REVOKE"],
  ])("voit %s", (sql, name) => {
    expect(heavyLockStatements(sql)).toContain(name);
  });

  it("laisse passer les écritures de lignes", () => {
    const sql = `
      INSERT INTO public.exercises (id, title) VALUES ('a', 'b') ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title;
      UPDATE public.mock_exams SET updated_at = now() WHERE id = 'x';
      DELETE FROM public.questions WHERE exercise_id = 'a' AND id NOT IN ('q1');
    `;
    expect(heavyLockStatements(sql)).toEqual([]);
  });

  it("ne confond pas un texte de leçon avec du SQL", () => {
    const sql = `
      -- ALTER TABLE cité dans un commentaire
      INSERT INTO public.questions (prompt) VALUES ('Pour créer un index : CREATE INDEX … ; puis DROP TABLE, TRUNCATE et VACUUM');
    `;
    expect(heavyLockStatements(sql)).toEqual([]);
  });

  it("le bloc gardé n'est toléré que sur demande, et seulement lui", () => {
    const guarded = [
      "DO $$",
      "BEGIN",
      "  IF NOT EXISTS (",
      "    SELECT 1 FROM pg_constraint WHERE conname = 'exercises_mode_check'",
      "  ) THEN",
      "    ALTER TABLE public.exercises DROP CONSTRAINT IF EXISTS exercises_mode_check;",
      "  END IF;",
      "END $$;",
    ].join("\n");
    expect(heavyLockStatements(guarded)).toEqual(expect.arrayContaining(["ALTER", "DROP"]));
    expect(heavyLockStatements(guarded, { allowGuardedModeCheck: true })).toEqual([]);
    // Un second DDL, hors de la garde, reste vu.
    expect(
      heavyLockStatements(`${guarded}\nALTER TABLE public.questions ADD COLUMN x int;`, {
        allowGuardedModeCheck: true,
      }),
    ).toEqual(["ALTER"]);
    // Un `ALTER` posé AVANT la garde (le défaut d'origine) n'est pas couvert par elle.
    const unguarded =
      "DO $$\nBEGIN\n  ALTER TABLE public.exercises DROP CONSTRAINT IF EXISTS exercises_mode_check;\nEND $$;";
    expect(heavyLockStatements(unguarded, { allowGuardedModeCheck: true })).toContain("ALTER");
  });
});
