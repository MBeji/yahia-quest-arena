// @vitest-environment node
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  findCalledPermissionExcess,
  formatCalledPermissionExcess,
  normalizePermissions,
} from "../check-called-permissions.mjs";

const wfDir = resolve(process.cwd(), ".github/workflows");
const repoWorkflows = () =>
  new Map(
    readdirSync(wfDir)
      .filter((f) => /\.ya?ml$/.test(f))
      .map((f) => [f, readFileSync(resolve(wfDir, f), "utf8")]),
  );

const caller = (perms, jobPerms = "") => `
on: push
${perms}
jobs:
  suite:
    uses: ./.github/workflows/callee.yml
${jobPerms}
`;

describe("normalizePermissions", () => {
  it("absent = héritage, carte explicite = none pour le reste, raccourcis", () => {
    expect(normalizePermissions(undefined)).toBeNull();
    expect(normalizePermissions({})).toEqual({});
    expect(normalizePermissions({ contents: "read" })).toEqual({ contents: 1 });
    expect(normalizePermissions("read-all").issues).toBe(1);
    expect(normalizePermissions("write-all")["pull-requests"]).toBe(2);
  });
});

describe("findCalledPermissionExcess", () => {
  const callee = `
on: workflow_call
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps: [{ run: "true" }]
  lock:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
    steps: [{ run: "true" }]
`;

  it("rejoue le nightly mort : un job de l'appelé qui écrit, sauté par son `if:`, suffit", () => {
    const hits = findCalledPermissionExcess(
      new Map([
        ["caller.yml", caller("permissions:\n  contents: read\n  issues: write")],
        ["callee.yml", callee],
      ]),
    );
    expect(hits.map((h) => `${h.calleeJob}:${h.scope}:${h.granted}`).sort()).toEqual([
      "lock:contents:read",
      "lock:pull-requests:none",
    ]);
    expect(formatCalledPermissionExcess(hits[0])).toMatch(/startup_failure/);
  });

  it("les droits du job appelant priment sur ceux du workflow", () => {
    const ok = caller(
      "permissions:\n  contents: read",
      "    permissions:\n      contents: write\n      pull-requests: write",
    );
    expect(
      findCalledPermissionExcess(
        new Map([
          ["caller.yml", ok],
          ["callee.yml", callee],
        ]),
      ),
    ).toEqual([]);
  });

  it("un appelant sans permissions (défaut du dépôt) n'est pas jugé ; un appelé introuvable l'est", () => {
    expect(
      findCalledPermissionExcess(
        new Map([
          ["caller.yml", caller("")],
          ["callee.yml", callee],
        ]),
      ),
    ).toEqual([]);
    const hits = findCalledPermissionExcess(
      new Map([["caller.yml", caller("permissions: read-all")]]),
    );
    expect(hits).toEqual([expect.objectContaining({ missing: true, callee: "callee.yml" })]);
  });

  it("le dépôt est propre aujourd'hui", () => {
    expect(findCalledPermissionExcess(repoWorkflows())).toEqual([]);
  });

  it("l'état de main avant R1d (4f55f2f) est refusé", () => {
    let old;
    try {
      old = execFileSync("git", ["show", "4f55f2f:.github/workflows/db-tests.yml"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return; // clone superficiel sans ce commit : les cas synthétiques ci-dessus suffisent
    }
    const wfs = repoWorkflows();
    wfs.set("db-tests.yml", old);
    wfs.set(
      "nightly.yml",
      wfs.get("nightly.yml").replace("workflows/pgtap-suite.yml", "workflows/db-tests.yml"),
    );
    const hits = findCalledPermissionExcess(wfs).filter((h) => h.caller === "nightly.yml");
    expect(hits.map((h) => `${h.calleeJob}:${h.scope}`).sort()).toEqual([
      "hold:contents",
      "hold:pull-requests",
      "release:contents",
      "release:pull-requests",
    ]);
  });
});
