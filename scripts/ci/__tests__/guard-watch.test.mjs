// @vitest-environment node
import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  RED_CONCLUSIONS,
  cell,
  collectBroken,
  collectSleepingPrs,
  createGhApi,
  evidence,
  failureOf,
  formatIssue,
  namesInBody,
  parseArgs,
  pickCause,
  syncIssue,
} from "../guard-watch.mjs";

/**
 * Le faux GitHub est calqué sur l'état RÉEL relevé le 2026-12-28 : gardes à agent mortes d'un
 * jeton révoqué et verdies par leur propre cadence, `manuel-health` tué par son délai dix
 * dimanches de suite sous la conclusion `cancelled`, nightly rouge deux nuits.
 */
const NOW = new Date("2026-12-28T12:00:00Z");
const REPO = "o/r";
const REVOKED = "Failed to authenticate. API Error: 401 OAuth access token has been revoked";
const EXPIRED_15M = "The job has exceeded the maximum execution time of 15m0s";

const step = (name, conclusion = "success") => ({ name, conclusion });
const job = (steps, over = {}) => ({
  id: 1,
  name: "Balayage",
  conclusion: steps.some((s) => s.conclusion === "failure") ? "failure" : "success",
  steps,
  ...over,
});

let nextId = 1;
/** Un run et ses jobs ; `annotations` se pose sur chacun de ses jobs. */
const run = (day, conclusion, jobs = [], over = {}) => {
  const id = nextId++;
  const start = `2026-12-${String(day).padStart(2, "0")}T01:00:00Z`;
  return {
    id,
    conclusion,
    created_at: start,
    run_started_at: start,
    updated_at: new Date(Date.parse(start) + (over.minutes ?? 1) * 60_000).toISOString(),
    html_url: `https://github.com/o/r/actions/runs/${id}`,
    jobs: jobs.map((j, i) => ({ ...j, id: id * 100 + i })),
    annotations: over.annotations ?? [],
  };
};

/** Un `api()` qui sert ces runs, et note chaque écriture. */
function fakeGitHub({ workflows = [], issues = [], prs = [], checks = {}, broken = [] } = {}) {
  const writes = [];
  const all = workflows.flatMap((w, i) => w.runs.map((r) => ({ ...r, workflow_id: i + 1 })));
  const api = async (path, { method = "GET", body } = {}) => {
    if (method !== "GET") {
      writes.push({ method, path, body });
      return { number: 99 };
    }
    const url = new URL(path, "https://x/");
    const p = url.pathname.replace(`/repos/${REPO}`, "");
    if (broken.some((b) => p.includes(b))) throw new Error(`refus ${p}`);
    if (p === "") return { default_branch: "main" };
    if (p === "/actions/workflows") {
      return {
        workflows: workflows.map((w, i) => ({
          id: i + 1,
          name: w.name,
          state: w.state ?? "active",
        })),
      };
    }
    let m = /^\/actions\/workflows\/(\d+)\/runs$/.exec(p);
    if (m) return { workflow_runs: all.filter((r) => r.workflow_id === Number(m[1])) };
    if (p === "/actions/runs") {
      const wanted = url.searchParams.get("status");
      const from = Date.parse((url.searchParams.get("created") ?? ">=2000-01-01").slice(2));
      return {
        workflow_runs: all.filter(
          (r) => r.conclusion === wanted && Date.parse(r.created_at) >= from,
        ),
      };
    }
    m = /^\/actions\/runs\/(\d+)\/jobs$/.exec(p);
    if (m) return { jobs: all.find((r) => r.id === Number(m[1])).jobs };
    m = /^\/check-runs\/(\d+)\/annotations$/.exec(p);
    if (m) {
      const messages = all.find((r) => r.jobs.some((j) => j.id === Number(m[1]))).annotations;
      return messages.map((message) => ({ annotation_level: "failure", message }));
    }
    if (p === "/pulls") return prs;
    m = /^\/commits\/(\w+)\/check-runs$/.exec(p);
    if (m) return { check_runs: checks[m[1]] ?? [] };
    if (p === "/issues") return issues;
    throw new Error(`route inattendue : ${path}`);
  };
  return { api, writes };
}

const broken = (workflows, extra) =>
  collectBroken({ api: fakeGitHub({ workflows, ...extra }).api, repo: REPO, now: NOW });

const swept = (conclusion) =>
  job([step("Cadence"), step("Checkout", conclusion), step("Agent", conclusion)]);
const agentDead = (day) =>
  run(day, "failure", [job([step("Cadence"), step("Checkout"), step("Agent", "failure")])], {
    annotations: ["Process completed with exit code 1.", REVOKED],
  });

describe("collectBroken — juger un état, pas une fenêtre", () => {
  it("garde en panne une garde dont les runs verts ont SAUTÉ l'étape tombée", async () => {
    // Le cœur du défaut : regression-guard rouge le 22 et le 25, verte entre-temps parce que
    // sa cadence n'avait pas tiré. L'ancienne issue se refermait au bout de 8 h.
    const out = await broken([
      {
        name: "Regression guard",
        runs: [
          agentDead(22),
          run(23, "success", [swept("skipped")]),
          agentDead(25),
          run(26, "success", [swept("skipped")]),
          run(27, "success", [swept("skipped")]),
        ],
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      workflow: "Regression guard",
      job: "Balayage",
      step: "Agent",
      count: 2,
      since: "2026-12-22T01:00:00Z",
      greenWithoutProof: 2,
    });
    expect(out[0].cause.wall.id).toBe("jeton-claude");
  });

  it("la déclare réparée dès que cette étape a réussi une fois", async () => {
    const runs = [
      agentDead(25),
      run(26, "success", [swept("success")]),
      run(27, "success", [swept("skipped")]),
    ];
    expect(await broken([{ name: "Regression guard", runs }])).toEqual([]);
  });

  it("compte la série depuis le dernier succès, pas depuis le premier rouge connu", async () => {
    const red = (day) => run(day, "failure", [job([step("E2E", "failure")])]);
    const green = (day) => run(day, "success", [job([step("E2E")])]);
    const out = await broken([
      { name: "Nightly", runs: [red(11), green(12), green(20), red(27), red(28)] },
    ]);
    expect(out[0]).toMatchObject({ count: 2, since: "2026-12-27T01:00:00Z" });
  });

  it("voit un job tué par son délai, que GitHub conclut `cancelled`", async () => {
    const killed = (day) =>
      run(day, "cancelled", [job([step("Sonder", "cancelled")], { conclusion: "cancelled" })], {
        minutes: 15,
        annotations: [EXPIRED_15M, "The operation was canceled."],
      });
    const out = await broken([
      { name: "Manuel health", runs: [killed(13), killed(20), killed(27)] },
    ]);
    expect(out[0]).toMatchObject({ step: "Sonder", count: 3 });
    expect(out[0].cause.wall.id).toBe("delai");
  });

  it("remonte la série au-delà de la fenêtre, sans y déterrer une panne ancienne", async () => {
    // Le 2026-12-28, `manuel-health` s'annonçait « 3 rouges depuis le 13 » pour dix depuis octobre.
    const red = (day, name) => run(day, "failure", [job([step(name, "failure")])]);
    const out = await collectBroken({
      api: fakeGitHub({
        workflows: [
          {
            name: "Manuel health",
            runs: [
              red(2, "Ancienne étape"),
              red(3, "Sonder"),
              red(10, "Sonder"),
              red(27, "Sonder"),
            ],
          },
        ],
      }).api,
      repo: REPO,
      now: NOW,
      windowDays: 7,
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ step: "Sonder", count: 3, since: "2026-12-03T01:00:00Z" });
  });

  it("ne réveille rien pour des rouges tous hors fenêtre", async () => {
    const old = [run(3, "failure", [job([step("Sonder", "failure")])])];
    const { api } = fakeGitHub({ workflows: [{ name: "Vieille garde", runs: old }] });
    expect(await collectBroken({ api, repo: REPO, now: NOW, windowDays: 7 })).toEqual([]);
  });

  it("ignore une annulation voulue, courte ou longue", async () => {
    const stopped = (day, minutes) =>
      run(day, "cancelled", [job([step("Attente", "cancelled")], { conclusion: "cancelled" })], {
        minutes,
        annotations: ["The operation was canceled."],
      });
    expect(await broken([{ name: "Automerge", runs: [stopped(26, 0), stopped(27, 40)] }])).toEqual(
      [],
    );
  });

  it("n'oublie pas un `startup_failure`, qui n'a aucun job (R1d)", async () => {
    // Runs réels : trois nuits de nightly mortes au démarrage, six passages verts de la garde.
    const dead = [7, 8, 9].map((d) => run(d, "startup_failure"));
    const out = await broken([{ name: "Nightly tests", runs: dead }]);
    expect(out[0]).toMatchObject({ job: null, step: null, count: 3 });
    const after = [...dead, run(10, "success", [job([step("E2E")])])];
    expect(await broken([{ name: "Nightly tests", runs: after }])).toEqual([]);
  });

  it("oublie un workflow supprimé ou désactivé", async () => {
    const runs = [run(20, "failure", [job([step("X", "failure")])])];
    expect(await broken([{ name: "Vieux", state: "disabled_manually", runs }])).toEqual([]);
  });

  it("dans le doute, CRIE : un run illisible ne répare rien", async () => {
    const red = run(25, "failure", [job([step("Agent", "failure")])]);
    const green = run(26, "success", [job([step("Agent")])]);
    const workflows = [{ name: "Garde", runs: [red, green] }];
    expect(await broken(workflows)).toEqual([]);
    expect(await broken(workflows, { broken: [`/actions/runs/${green.id}/jobs`] })).toHaveLength(1);
  });

  it("une annotation illisible tait la cause, pas la panne", async () => {
    const red = run(25, "failure", [job([step("Agent", "failure")])]);
    const out = await broken([{ name: "Garde", runs: [red] }], { broken: ["/annotations"] });
    expect(out[0].cause).toEqual({ text: null, wall: null });
  });

  it("une liste de runs illisible fait échouer la garde, jamais « tout va bien »", async () => {
    await expect(broken([], { broken: ["/actions/runs"] })).rejects.toThrow("refus");
  });
});

describe("evidence", () => {
  const alarm = failureOf(job([step("Mesurer"), step("Rouge si rien", "failure")]));

  it("une étape d'ALERTE sautée après une mesure réussie est une réparation", () => {
    // push-cron-watch, 2026-12-11 : « Rouge si aucun envoi réel n'est prouvé » ne tourne que
    // sur un mauvais résultat ; l'exiger verte aurait laissé la garde en panne pour toujours.
    const later = [job([step("Mesurer"), step("Rouge si rien", "skipped")])];
    expect(evidence({ ...alarm, cause: { wall: null } }, later, "success")).toBe("ok");
  });

  it("sauf derrière un mur : un agent sans travail n'a pas retrouvé son jeton", () => {
    const later = [job([step("Mesurer"), step("Rouge si rien", "skipped")])];
    const { wall } = pickCause([{ message: REVOKED }]);
    expect(evidence({ ...alarm, cause: { wall } }, later, "success")).toBeNull();
  });

  it("une étape disparue d'un run vert ne garde rien", () => {
    expect(evidence(alarm, [job([step("Mesurer")])], "success")).toBe("ok");
    expect(evidence(alarm, [], "success")).toBe("ok");
    expect(evidence(alarm, [], "failure")).toBeNull();
  });

  it("distingue un job sauté d'un job réussi", () => {
    expect(evidence(alarm, [job([], { conclusion: "skipped" })], "success")).toBeNull();
  });
});

describe("pickCause", () => {
  it("préfère l'annotation qui apprend quelque chose au code de sortie", () => {
    const cause = pickCause([
      { message: "Process completed with exit code 1.", annotation_level: "failure" },
      { message: "vendor-icons 37,42 kB > 32 kB", annotation_level: "failure" },
    ]);
    expect(cause.text).toBe("vendor-icons 37,42 kB > 32 kB");
  });

  it("ne prend pas un avertissement pour la cause", () => {
    expect(pickCause([{ message: "Node 20 déprécié", annotation_level: "warning" }]).text).toBe(
      null,
    );
  });

  it.each([
    [REVOKED, "jeton-claude"],
    ["Failed to authenticate: OAuth token revoked. Please log in again", "jeton-claude"],
    ["Your organization has disabled Claude subscription access", "abonnement-claude"],
    ["You've hit your weekly limit", "quota-claude"],
    [EXPIRED_15M, "delai"],
  ])("reconnaît le mur « %s »", (message, id) => {
    expect(pickCause([{ message }]).wall.id).toBe(id);
  });
});

describe("collectSleepingPrs", () => {
  const pr = (number, ref, over = {}) => ({
    number,
    title: `PR ${number}`,
    draft: false,
    head: { ref, sha: `sha${number}` },
    ...over,
  });
  const check = (conclusion, hoursAgo) => ({
    name: "content-ci",
    conclusion,
    completed_at: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
  });

  it("ne retient que les PR rouges que plus personne ne regarde", async () => {
    const { api } = fakeGitHub({
      prs: [
        pr(1, "claude/a"),
        pr(2, "claude/b"),
        pr(3, "wip/c"),
        pr(4, "claude/d", { draft: true }),
        pr(5, "claude/e"),
      ],
      checks: {
        sha1: [check("failure", 5), check("failure", 5)],
        sha2: [check("failure", 1)], // La session qui l'a poussée est encore dessus.
        sha3: [check("failure", 5)],
        sha4: [check("failure", 5)],
        sha5: [check("success", 5)],
      },
    });
    expect(await collectSleepingPrs({ api, repo: REPO, now: NOW })).toEqual([
      { number: 1, title: "PR 1", checks: ["content-ci"] },
    ]);
  });
});

const sample = (over = {}) => ({
  workflow: "Content audit",
  job: "Audit",
  step: "Agent",
  cause: pickCause([{ message: REVOKED }]),
  count: 5,
  capped: false,
  since: "2026-12-13T01:00:00Z",
  last: { created_at: "2026-12-27T01:23:00Z", url: "https://x/1" },
  greenWithoutProof: 0,
  ...over,
});

describe("formatIssue", () => {
  it("ne rend rien quand tout va bien", () => {
    expect(formatIssue({ broken: [], sleeping: [] })).toBeNull();
  });

  it("nomme les gardes dans le titre et regroupe celles qui ont la même cause", () => {
    const { title, body } = formatIssue({
      broken: [sample(), sample({ workflow: "Regression guard" })],
    });
    expect(title).toBe("🚨 2 garde(s) en panne : Content audit, Regression guard");
    expect(body.match(/Jeton Claude révoqué/g)).toHaveLength(1);
    expect(body).toContain("claude setup-token");
    expect(body).toContain(
      "| Content audit | Audit › Agent | 5 | 2026-12-13 | [2026-12-27T01:23](https://x/1) |",
    );
  });

  it("ne date pas le début d'une série plus longue que ce qui a été relu", () => {
    const { body } = formatIssue({ broken: [sample({ count: 12, capped: true })] });
    expect(body).toContain("| 12+ | avant le 2026-12-13 |");
  });

  it("montre la cause annotée quand aucun mur ne la reconnaît, ou dit qu'elle manque", () => {
    const cause = (text) => ({ text, wall: null });
    const { body } = formatIssue({
      broken: [sample({ cause: cause("a | b\nc") }), sample({ cause: cause(null) })],
    });
    expect(body).toContain("a \\| b c");
    expect(body).toContain("non annotée");
  });

  it("dit combien de runs ont suivi sans rien prouver", () => {
    expect(formatIssue({ broken: [sample({ greenWithoutProof: 3 })] }).body).toContain(
      "3 run(s) depuis, étape non réussie",
    );
  });

  it("liste les PR qui dorment, même sans garde en panne", () => {
    const out = formatIssue({ sleeping: [{ number: 7, title: "Lot", checks: ["content-ci"] }] });
    expect(out.title).toBe("🚨 1 PR rouge(s) qui dorment");
    expect(out.body).toContain("- #7 — Lot (content-ci)");
  });
});

describe("cell", () => {
  it("tronque, aplatit et désamorce les mentions d'un texte venu d'un log", () => {
    expect(cell("x".repeat(200))).toHaveLength(160);
    expect(cell("ping @someone")).not.toContain("@someone");
    // Un `\` déjà présent dans le log ne doit pas neutraliser l'échappement du `|`.
    expect(cell("a \\| b")).toBe("a \\\\\\| b");
    // La coupe se fait avant l'échappement : aucun `\` orphelin en fin de cellule.
    expect(cell(`${"x".repeat(158)}|yyy`)).toBe(`${"x".repeat(158)}\\|…`);
  });
});

describe("syncIssue", () => {
  const issue = formatIssue({ broken: [sample()] });

  it("ouvre une issue quand aucune ne l'est", async () => {
    const { api, writes } = fakeGitHub();
    expect(await syncIssue({ api, repo: REPO, label: "garde-rouge", issue })).toContain("ouverte");
    expect(writes.at(-1)).toMatchObject({ method: "POST", path: `repos/${REPO}/issues` });
    expect(writes.at(-1).body.labels).toEqual(["garde-rouge"]);
  });

  it("met à jour l'issue ouverte, et ne commente que les gardes NOUVELLES", async () => {
    const { api, writes } = fakeGitHub({ issues: [{ number: 4, body: issue.body }] });
    await syncIssue({ api, repo: REPO, label: "garde-rouge", issue });
    expect(writes.map((w) => w.method)).toEqual(["PATCH"]);

    const more = formatIssue({ broken: [sample(), sample({ workflow: "Nightly" })] });
    await syncIssue({ api, repo: REPO, label: "garde-rouge", issue: more });
    expect(writes.at(-1).body.body).toBe("➕ Nouvelle(s) garde(s) en panne : Nightly.");
  });

  it("referme avec un mot, et se tait quand il n'y a rien à refermer", async () => {
    const open = fakeGitHub({ issues: [{ number: 4, body: "" }] });
    await syncIssue({ api: open.api, repo: REPO, label: "garde-rouge", issue: null });
    expect(open.writes.at(-1)).toMatchObject({ method: "PATCH", body: { state: "closed" } });
    const none = fakeGitHub();
    await syncIssue({ api: none.api, repo: REPO, label: "garde-rouge", issue: null });
    expect(none.writes).toEqual([]);
  });

  it("relit les gardes d'une issue, et accepte celle de l'ancien format", () => {
    expect(namesInBody(issue.body)).toEqual(["Content audit"]);
    expect(namesInBody("### 🚨 Gardes en échec")).toBeNull();
  });
});

describe("createGhApi", () => {
  it("rend le JSON de la commande, et lève sur un échec", async () => {
    const ok = createGhApi({ command: "echo" });
    await expect(ok("repos/o/r")).rejects.toThrow(); // `echo` rend « api repos/o/r … » : pas du JSON.
    await expect(createGhApi({ command: "false" })("repos/o/r")).rejects.toThrow(
      "gh api repos/o/r",
    );
    expect(await createGhApi({ command: "true" })("repos/o/r")).toBeNull();
  });
});

describe("parseArgs", () => {
  it("lit les options des deux workflows", () => {
    expect(parseArgs(["--repo", "o/r", "--sleeping-prs", "--sync-issue"])).toEqual({
      repo: "o/r",
      label: "garde-rouge",
      sleepingPrs: true,
      sync: true,
      out: null,
    });
  });

  it("refuse une option inconnue ou l'absence de dépôt", () => {
    expect(() => parseArgs(["--repo", "o/r", "--window-hours", "8"])).toThrow("--window-hours");
    expect(() => parseArgs([])).toThrow("--repo");
  });
});

describe("le workflow du moteur", () => {
  const wf = readFileSync(resolve(process.cwd(), ".github/workflows/guard-watch.yml"), "utf8");

  it("appelle ce module, avec les droits de lire les annotations", () => {
    expect(wf).toContain("node scripts/ci/guard-watch.mjs --repo");
    expect(wf).toContain("--sync-issue");
    expect(wf).toMatch(/^\s+checks: read/m);
  });

  it("`failure`, `timed_out` et `startup_failure` sont les rouges listés", () => {
    expect(RED_CONCLUSIONS).toEqual(["failure", "timed_out", "startup_failure"]);
  });
});
