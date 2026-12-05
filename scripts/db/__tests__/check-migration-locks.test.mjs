// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  RULE_SINCE,
  findLockRisks,
  isSubjectToRule,
  lockViolations,
  setsLockTimeout,
  stripSql,
  waiverOf,
} from "../check-migration-locks.mjs";

describe("findLockRisks", () => {
  it("LA PANNE DU 2026-12-02 : DROP puis ADD CONSTRAINT sur exercises", () => {
    const sql = `
      ALTER TABLE public.exercises DROP CONSTRAINT IF EXISTS exercises_mode_check;
      ALTER TABLE public.exercises ADD CONSTRAINT exercises_mode_check CHECK (mode IN ('a'));
    `;
    expect(findLockRisks(sql)).toEqual([
      { kind: "ddl", what: "ALTER TABLE", table: "exercises" },
      { kind: "ddl", what: "ALTER TABLE", table: "exercises" },
    ]);
  });

  it.each([
    ["ALTER TABLE IF EXISTS ONLY questions ADD COLUMN x int", "ALTER TABLE", "questions"],
    ['alter table "public"."profiles" add column y text', null, null],
    ["CREATE INDEX idx ON public.attempts (user_id)", "CREATE INDEX sans CONCURRENTLY", "attempts"],
    [
      "CREATE UNIQUE INDEX IF NOT EXISTS u ON chapters(subject_id)",
      "CREATE INDEX sans CONCURRENTLY",
      "chapters",
    ],
    ["TRUNCATE TABLE public.questions", "TRUNCATE", "questions"],
    ["LOCK TABLE profiles IN ACCESS EXCLUSIVE MODE", "LOCK TABLE", "profiles"],
    ["UPDATE public.profiles SET xp = 0", "UPDATE/DELETE sans WHERE", "profiles"],
    ["DELETE FROM attempts", "UPDATE/DELETE sans WHERE", "attempts"],
    [
      "REFRESH MATERIALIZED VIEW public.subject_leaderboard_totals",
      "REFRESH MATERIALIZED VIEW sans CONCURRENTLY",
      "*",
    ],
  ])("%s", (sql, what, table) => {
    const risks = findLockRisks(sql);
    if (what === null) {
      // Forme `"public"."profiles"` : non reconnue, et c'est assumé — le dépôt écrit `public.profiles`.
      expect(risks).toEqual([]);
    } else {
      expect(risks).toHaveLength(1);
      expect(risks[0]).toMatchObject({ what, table });
    }
  });

  it.each([
    ["une table froide", "ALTER TABLE public.rate_limit_events ADD COLUMN x int"],
    ["un index CONCURRENTLY", "CREATE INDEX CONCURRENTLY idx ON public.attempts (user_id)"],
    ["une écriture bornée", "UPDATE public.profiles SET xp = 0 WHERE id = 'x'"],
    [
      "une suppression bornée",
      "DELETE FROM public.attempts WHERE created_at < now() - interval '1 year'",
    ],
    [
      "un REFRESH CONCURRENTLY",
      "REFRESH MATERIALIZED VIEW CONCURRENTLY public.subject_leaderboard_totals",
    ],
    [
      "une fonction",
      "CREATE OR REPLACE FUNCTION public.f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$",
    ],
    [
      "une table dont le nom COMMENCE comme une table chaude",
      "ALTER TABLE public.profiles_archive ADD COLUMN x int",
    ],
    [
      "un ALTER cité dans un commentaire",
      "-- ALTER TABLE public.exercises ADD COLUMN x int\nSELECT 1",
    ],
    [
      "un ALTER cité dans un texte",
      "COMMENT ON COLUMN public.subjects.id IS 'ALTER TABLE public.exercises never'",
    ],
    ["une insertion", "INSERT INTO public.exercises (id) VALUES ('a') ON CONFLICT DO NOTHING"],
  ])("ne signale pas %s", (_label, sql) => {
    expect(findLockRisks(sql)).toEqual([]);
  });
});

describe("lockViolations", () => {
  const ddl = "ALTER TABLE public.exercises ADD COLUMN x int;";
  const rewrite = "UPDATE public.questions SET prompt = trim(prompt);";

  it("un DDL sans rien : refusé", () => {
    expect(lockViolations(ddl)).toHaveLength(1);
  });

  it("un DDL avec lock_timeout : accepté — il échouera vite au lieu de bloquer", () => {
    expect(lockViolations(`SET LOCAL lock_timeout = '5s';\n${ddl}`)).toEqual([]);
    expect(lockViolations(`set lock_timeout to '3s';\n${ddl}`)).toEqual([]);
  });

  it("un lock_timeout en COMMENTAIRE ne compte pas", () => {
    expect(setsLockTimeout("-- SET LOCAL lock_timeout = '5s';")).toBe(false);
    expect(lockViolations(`-- SET LOCAL lock_timeout = '5s';\n${ddl}`)).toHaveLength(1);
  });

  it("une réécriture de table : le lock_timeout ne suffit pas, il faut la dérogation", () => {
    expect(lockViolations(`SET LOCAL lock_timeout = '5s';\n${rewrite}`)).toEqual([
      { kind: "rewrite", what: "UPDATE/DELETE sans WHERE", table: "questions" },
    ]);
    expect(
      lockViolations(
        `-- lock-ok: 300 lignes, table gelée pendant la fenêtre de maintenance\n${rewrite}`,
      ),
    ).toEqual([]);
  });

  it("une dérogation sans raison n'en est pas une", () => {
    expect(waiverOf("-- lock-ok: ok")).toBeNull();
    expect(waiverOf("-- lock-ok:")).toBeNull();
    expect(lockViolations(`-- lock-ok: ok\n${ddl}`)).toHaveLength(1);
    expect(waiverOf("  -- lock-ok: colonne nullable, ajout instantané")).toBe(
      "colonne nullable, ajout instantané",
    );
  });

  it("une migration sans risque passe sans cérémonie", () => {
    expect(
      lockViolations("CREATE TABLE public.t (id int); GRANT SELECT ON public.t TO anon;"),
    ).toEqual([]);
  });
});

describe("isSubjectToRule", () => {
  it("la règle vaut pour l'avenir, pas pour les migrations déjà appliquées", () => {
    expect(isSubjectToRule("20260601120000_rebalance.sql")).toBe(false);
    expect(isSubjectToRule(`${RULE_SINCE}_pile.sql`)).toBe(false);
    expect(isSubjectToRule("20261206090000_nouvelle.sql")).toBe(true);
    expect(isSubjectToRule("supabase/migrations/20270101000000_x.sql")).toBe(true);
    expect(isSubjectToRule("sans-horodatage.sql")).toBe(false);
  });
});

describe("stripSql", () => {
  it("retire commentaires et littéraux, garde le code", () => {
    const out = stripSql(
      "SELECT 'it''s; ALTER' /* bloc\n ALTER */ FROM t; -- ALTER\nALTER TABLE x",
    );
    expect(out).not.toMatch(/it''s/);
    expect(out.match(/ALTER/g)).toHaveLength(1);
  });
});
