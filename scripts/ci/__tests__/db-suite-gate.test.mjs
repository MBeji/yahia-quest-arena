// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const wf = (name) => readFileSync(resolve(process.cwd(), ".github/workflows", name), "utf8");
const MOTIF = "^supabase/(migrations|tests)/";

describe("pgTAP bloque l'auto-merge des PR qui touchent la base (R1c)", () => {
  it("les deux chemins d'armement s'effacent devant db-tests.yml, avec le même motif", () => {
    for (const name of ["auto-pr.yml", "automerge.yml"]) {
      expect(wf(name), name).toContain(`grep -qE '${MOTIF}'`);
    }
  });

  it("le motif couvre exactement les chemins qui déclenchent la suite sur une PR", () => {
    const db = wf("db-tests.yml");
    expect(db).toContain('paths: ["supabase/migrations/**", "supabase/tests/**"]');
    const re = new RegExp(MOTIF);
    expect(re.test("supabase/migrations/20261206170000_x.sql")).toBe(true);
    expect(re.test("supabase/tests/122_cron_purge.sql")).toBe(true);
    expect(re.test("supabase/config.toml")).toBe(false);
    expect(re.test("docs/supabase/migrations.md")).toBe(false);
  });

  it("db-tests.yml désarme au départ et n'arme que sur une suite verte", () => {
    const db = wf("db-tests.yml");
    expect(db).toMatch(/hold:[\s\S]*--disable-auto/);
    expect(db).toMatch(/release:[\s\S]*needs: \[pgtap, hold\]/);
    expect(db).toMatch(/if \[ "\$PGTAP" != "success" \]; then[\s\S]*exit 1/);
    expect(db).toContain('.name == "no-automerge"');
    expect(db).toContain("MERGE_FREEZE");
  });

  it("la suite appelée par le nightly et le guard est en lecture seule, sans le verrou (R1d)", () => {
    // Commentaires retirés : seul ce que GitHub exécute compte.
    const suite = wf("pgtap-suite.yml").replace(/^\s*#.*$/gm, "");
    expect(suite).toMatch(/^on:\n  workflow_call:/m);
    expect(suite).not.toMatch(/pull_request|workflow_dispatch|schedule/);
    expect(suite).not.toMatch(/: write/);
    expect(suite).toContain("name: pgTAP suite");
    for (const name of ["nightly.yml", "upgrade-guard.yml", "db-tests.yml"]) {
      expect(wf(name), name).toContain("uses: ./.github/workflows/pgtap-suite.yml");
    }
    // Plus personne n'appelle db-tests.yml : il est seul à porter des droits d'écriture.
    expect(wf("db-tests.yml")).not.toContain("workflow_call");
    for (const name of ["nightly.yml", "upgrade-guard.yml"]) {
      expect(wf(name), name).not.toContain("workflows/db-tests.yml");
    }
  });
});
