// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  collectWindow,
  decideAfterGate,
  decideSkip,
  isDocsOnlyPath,
  isOwnedCodePath,
  isTestPath,
  renderBrief,
  uncoveredCommits,
} from "../regression-guard-pregate.mjs";

describe("isDocsOnlyPath", () => {
  it("treats markdown (anywhere) and docs/** as documentation", () => {
    for (const f of [
      "README.md",
      "STATUS.md",
      "docs/agents/etude-ia-vs-deterministe.md",
      "docs/diagram.svg",
      ".claude/skills/verify/SKILL.md",
      "guide.MDX",
    ]) {
      expect(isDocsOnlyPath(f)).toBe(true);
    }
  });

  it("treats code / DB / config / workflows as test-relevant (not docs)", () => {
    for (const f of [
      "src/features/quest/quest.server.ts",
      "supabase/migrations/20260721_add.sql",
      "scripts/ci/regression-guard-pregate.mjs",
      "e2e/quest.spec.ts",
      "package.json",
      ".github/workflows/regression-guard.yml",
      "eslint.config.js",
    ]) {
      expect(isDocsOnlyPath(f)).toBe(false);
    }
  });
});

describe("decideSkip", () => {
  it("skips an empty window", () => {
    expect(decideSkip([])).toMatchObject({ skip: true, reason: "empty-window" });
  });

  it("skips a documentation-only window (single commit)", () => {
    const commits = [{ sha: "a1", files: ["docs/x.md", "README.md"] }];
    expect(decideSkip(commits)).toMatchObject({ skip: true, reason: "docs-only" });
  });

  it("skips a documentation-only window (several commits)", () => {
    const commits = [
      { sha: "a1", files: ["docs/a.md"] },
      { sha: "a2", files: ["STATUS.md"] },
      { sha: "a3", files: [] }, // empty commit — no code either
    ];
    expect(decideSkip(commits)).toMatchObject({ skip: true, reason: "docs-only" });
  });

  it("wakes the agent when any commit touches a test-relevant file", () => {
    const commits = [
      { sha: "a1", files: ["docs/a.md"] },
      { sha: "a2", files: ["src/features/quest/quest.server.ts"] },
    ];
    expect(decideSkip(commits)).toMatchObject({ skip: false, reason: "work-found" });
  });

  it("wakes the agent for a commit mixing docs AND code (not provably inert)", () => {
    const commits = [{ sha: "a1", files: ["docs/a.md", "src/app.ts"] }];
    expect(decideSkip(commits)).toMatchObject({ skip: false, reason: "work-found" });
  });

  it("wakes the agent for a migration-only change", () => {
    const commits = [{ sha: "a1", files: ["supabase/migrations/20260721_x.sql"] }];
    expect(decideSkip(commits).skip).toBe(false);
  });
});

describe("collectWindow", () => {
  it("parses git output into {sha, files} and passes the window to git log", () => {
    const calls = [];
    const runGit = (args) => {
      calls.push(args);
      if (args[0] === "log") return "sha1\nsha2\n";
      if (args[0] === "diff-tree" && args.includes("sha1")) return "src/a.ts\ndocs/b.md\n";
      if (args[0] === "diff-tree" && args.includes("sha2")) return "README.md\n";
      return "";
    };
    const commits = collectWindow(runGit, 26);
    expect(commits).toEqual([
      { sha: "sha1", files: ["src/a.ts", "docs/b.md"] },
      { sha: "sha2", files: ["README.md"] },
    ]);
    // The log call must be non-merge and scoped to the requested window.
    expect(calls[0]).toEqual(["log", "--no-merges", "--since=26 hours ago", "--format=%H"]);
  });

  it("returns an empty array when no commits are in the window", () => {
    const runGit = (args) => (args[0] === "log" ? "\n" : "");
    expect(collectWindow(runGit, 26)).toEqual([]);
  });
});

describe("collectWindow — fenêtre depuis le dernier balayage réussi (R1f)", () => {
  it("passe la date ISO à git quand elle est fournie", () => {
    const calls = [];
    const runGit = (args) => {
      calls.push(args);
      return "";
    };
    collectWindow(runGit, 26, "2026-12-04T11:25:57Z");
    expect(calls[0]).toEqual(["log", "--no-merges", "--since=2026-12-04T11:25:57Z", "--format=%H"]);
  });
});

/**
 * R1f — le 2026-12-11, l'agent a épuisé ses 40 tours sur 12 commits sans verdict. Le gate et
 * le tri « commit sans test » se calculent sans IA ; l'agent ne reçoit que le reste.
 */
describe("tri après le gate (R1f)", () => {
  const c = (sha, files) => ({ sha, files });

  it("reconnaît les tests des trois suites", () => {
    expect(isTestPath("src/features/quest/__tests__/a.test.ts")).toBe(true);
    expect(isTestPath("scripts/ci/__tests__/x.test.mjs")).toBe(true);
    expect(isTestPath("src/lib/a.spec.tsx")).toBe(true);
    expect(isTestPath("supabase/tests/123_x.test.sql")).toBe(true);
    expect(isTestPath("e2e/parcours.spec.ts")).toBe(true);
    expect(isTestPath("src/lib/a.ts")).toBe(false);
  });

  it("le code possédé : src, scripts, migrations — pas la doc, pas les workflows", () => {
    expect(isOwnedCodePath("src/features/quest/quest.server.ts")).toBe(true);
    expect(isOwnedCodePath("scripts/ci/check-push-cron.mjs")).toBe(true);
    expect(isOwnedCodePath("supabase/migrations/20261211140000_x.sql")).toBe(true);
    expect(isOwnedCodePath("docs/a.md")).toBe(false);
    expect(isOwnedCodePath(".github/workflows/a.yml")).toBe(false);
    expect(isOwnedCodePath("src/features/quest/__tests__/a.test.ts")).toBe(false);
  });

  it("⭐ un commit qui change du code ET un test est couvert ; sans test, il ne l'est pas", () => {
    const commits = [
      c("aaa", ["src/lib/a.ts", "src/lib/__tests__/a.test.ts"]),
      c("bbb", ["src/lib/b.ts"]),
      c("ccc", ["docs/x.md", ".github/workflows/y.yml"]),
    ];
    expect(uncoveredCommits(commits)).toEqual([{ sha: "bbb", code: ["src/lib/b.ts"] }]);
  });

  it("les fichiers générés ne sont pas du code à couvrir", () => {
    expect(
      uncoveredCommits([
        c("ddd", ["src/routeTree.gen.ts", "src/shared/integrations/supabase/types.ts"]),
      ]),
    ).toEqual([]);
  });

  it("⭐ gate vert et chaque commit porte ses tests → l'agent dort", () => {
    const d = decideAfterGate(true, [c("aaa", ["src/lib/a.ts", "e2e/a.spec.ts"])]);
    expect(d).toMatchObject({ skip: true, reason: "gate-green-covered" });
  });

  it("⭐ gate rouge → l'agent se réveille, même si tout est couvert", () => {
    const d = decideAfterGate(false, [c("aaa", ["src/lib/a.ts", "e2e/a.spec.ts"])]);
    expect(d).toMatchObject({ skip: false, reason: "gate-red" });
  });

  it("gate vert mais un commit sans test → l'agent se réveille sur ce commit seul", () => {
    const d = decideAfterGate(true, [c("aaa", ["src/lib/a.ts"]), c("bbb", ["docs/b.md"])]);
    expect(d).toMatchObject({ skip: false, reason: "uncovered-commits" });
    expect(d.uncovered.map((u) => u.sha)).toEqual(["aaa"]);
  });

  it("le brief nomme le gate, les commits à instruire, et la fin de sortie quand il est rouge", () => {
    const red = decideAfterGate(false, [c("abcdef1234567", ["src/lib/a.ts"])]);
    const brief = renderBrief(red, "FAIL src/lib/a.test.ts > casse", { abcdef1234567: "fix: a" });
    expect(brief).toContain("**ROUGE**");
    expect(brief).toContain("`abcdef1234` fix: a");
    expect(brief).toContain("src/lib/a.ts");
    expect(brief).toContain("FAIL src/lib/a.test.ts");
    const green = renderBrief(decideAfterGate(true, []), "ignoré", {});
    expect(green).toContain("vert");
    expect(green).not.toContain("ignoré");
  });
});
