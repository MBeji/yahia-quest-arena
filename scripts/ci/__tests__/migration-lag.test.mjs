// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  NOMINAL_MAX_AGE_HOURS,
  classify,
  formatIssueBody,
  isExercise,
  issueTitle,
  localVersions,
  parseArgs,
  remoteVersions,
  unapplied,
} from "../migration-lag.mjs";

const NOW = new Date("2026-12-11T12:00:00Z");
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

describe("migration-lag — versions", () => {
  it("lit les versions des fichiers et ignore le reste", () => {
    const l = localVersions([
      "supabase/migrations/20261206170000_public_correction_server_only.sql",
      "20261101000000_a.sql",
      "README.md",
      "2026_bad.sql",
    ]);
    expect([...l.keys()].sort()).toEqual(["20261101000000", "20261206170000"]);
    expect(l.get("20261206170000")).toBe("20261206170000_public_correction_server_only.sql");
  });

  it("lit la sortie psql -tA, lignes vides et bruit compris", () => {
    expect([...remoteVersions("20261101000000\n\n 20261206170000 \nBEGIN\n")].sort()).toEqual([
      "20261101000000",
      "20261206170000",
    ]);
  });
});

describe("migration-lag — ce que la réconciliation ne voit pas", () => {
  it("une migration ANTI-DATÉE non appliquée est trouvée alors que max(local) == max(remote)", () => {
    // Le cas #97 : la plus récente est appliquée, une plus ancienne fusionnée après ne l'est pas.
    const local = localVersions([
      "20261101000000_a.sql",
      "20261105000000_antidatee.sql",
      "20261110000000_c.sql",
    ]);
    const remote = remoteVersions("20261101000000\n20261110000000\n");
    const maxLocal = [...local.keys()].sort().pop();
    const maxRemote = [...remote].sort().pop();
    expect(maxLocal > maxRemote).toBe(false); // la réconciliation conclut « prod à jour »
    expect(unapplied(local, remote)).toEqual([
      { version: "20261105000000", file: "20261105000000_antidatee.sql" },
    ]);
  });

  it("rien en attente quand tout est appliqué (et une version seulement distante ne compte pas)", () => {
    const local = localVersions(["20261101000000_a.sql"]);
    expect(unapplied(local, remoteVersions("20261101000000\n20261102000000\n"))).toEqual([]);
  });
});

describe("migration-lag — seuil", () => {
  const pending = [
    { version: "20261210000000", file: "20261210000000_vieille.sql" },
    { version: "20261211000000", file: "20261211000000_jeune.sql" },
    { version: "20261211100000", file: "20261211100000_sans_date.sql" },
  ];
  const merged = {
    "20261210000000_vieille.sql": hoursAgo(3),
    "20261211000000_jeune.sql": hoursAgo(1),
  };

  it("plus de 2 h = en retard ; moins = laissée à l'application ; date illisible = en retard", () => {
    const { overdue, young } = classify(pending, merged, NOW, 2);
    expect(overdue.map((o) => o.version)).toEqual(["20261210000000", "20261211100000"]);
    expect(young.map((o) => o.version)).toEqual(["20261211000000"]);
    expect(overdue[1].ageH).toBeNull();
  });

  it("seuil forcé à 0 (exercice) : tout est en retard", () => {
    expect(classify(pending, merged, NOW, 0).overdue).toHaveLength(3);
  });
});

describe("migration-lag — exercice et issue", () => {
  it("seuil nominal = 2 h ; autre seuil ou simulation = exercice", () => {
    expect(NOMINAL_MAX_AGE_HOURS).toBe(2);
    expect(isExercise(2)).toBe(false);
    expect(isExercise("2")).toBe(false);
    expect(isExercise(0)).toBe(true);
    expect(isExercise(2, true)).toBe(true);
  });

  it("le titre d'exercice est préfixé [EXERCICE], le corps nomme la migration et le geste", () => {
    const overdue = [{ version: "20261210000000", file: "20261210000000_x.sql", ageH: 3.2 }];
    expect(issueTitle(overdue, true)).toMatch(/^\[EXERCICE\] /);
    expect(issueTitle(overdue, false)).not.toMatch(/EXERCICE/);
    const body = formatIssueBody({
      overdue,
      young: [],
      maxAgeHours: 2,
      runUrl: "R",
      exercise: false,
    });
    expect(body).toContain("20261210000000_x.sql");
    expect(body).toContain("3.2 h");
    expect(body).toContain("Jamais de `supabase db push`");
  });

  it("parseArgs refuse un seuil invalide et un argument inconnu", () => {
    expect(parseArgs(["--max-age-hours", "0"]).maxAgeHours).toBe(0);
    expect(() => parseArgs(["--max-age-hours", "x"])).toThrow();
    expect(() => parseArgs(["--nope"])).toThrow();
  });
});
