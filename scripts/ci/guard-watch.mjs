#!/usr/bin/env node
/**
 * « La garde des gardes », partagée par les deux dépôts (étude 32 D-6/L3b, refondue par
 * l'étude 37 L3 le 2026-12-28).
 *
 * ELLE JUGE UN ÉTAT, PAS UNE FENÊTRE. Jusqu'au 2026-12-28 elle listait les runs rouges des
 * 8 dernières heures et refermait son issue dès que cette fenêtre se vidait. Or une garde
 * programmée deux fois par semaine quitte la fenêtre toute seule : l'issue s'est refermée cinq
 * fois en dix jours (18, 20, 22, 25 et 27 décembre) sur des gardes toujours mortes — jeton
 * Claude révoqué, cinq audits de contenu perdus d'affilée. Une garde reste désormais EN PANNE
 * tant qu'un run postérieur n'a pas fait RÉUSSIR l'étape qui avait échoué :
 *   • étape réussie depuis → réparée ;
 *   • étape sautée (cadence, rien à faire) → rien de prouvé, on continue de chercher — sauf si
 *     le run est arrivé jusqu'à elle et n'avait plus de raison de la lancer (`evidence`) ;
 *   • étape ou job disparu d'un run vert → réparée (le workflow a changé) ;
 *   • `startup_failure` → tout run vert postérieur suffit, puisqu'aucune étape n'avait tourné.
 *
 * ELLE VOIT LES JOBS TUÉS PAR LEUR DÉLAI. GitHub conclut `cancelled`, pas `timed_out`, un job
 * qui dépasse `timeout-minutes` : `manuel-health` est mort ainsi dix dimanches de suite sans
 * qu'aucune alarme ne parte. Un `cancelled` compte donc comme rouge quand l'annotation du job
 * dit qu'il a dépassé son temps — et seulement là : une annulation voulue n'est pas une panne.
 *
 * ELLE NOMME LA CAUSE. L'annotation utile du job est recopiée dans l'issue, et les murs connus
 * (`WALLS`) sont regroupés avec leur geste : trois gardes mortes du même jeton sont UN problème.
 *
 * ⚠️ LE SENS DE L'ERREUR. Une garde se trompe en CRIANT, jamais en se taisant : une sous-requête
 * qui échoue laisse la garde en panne, et une liste illisible fait rougir ce run.
 *
 * Tout le réseau passe par `api(path, options)`, asynchrone et injecté : la décision se teste
 * sans GitHub, et les workflows se lisent en parallèle.
 */
import { spawn } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Les conclusions qui valent « rouge » à elles seules. `startup_failure` (R1d, 2026-12-10) :
 * GitHub a refusé le run avant tout job ; le nightly est mort ainsi trois nuits sans alarme
 * parce que `--status failure` ne rend pas cette conclusion. `cancelled` se juge à part.
 */
export const RED_CONCLUSIONS = ["failure", "timed_out", "startup_failure"];

/** Assez long pour compter trois passages d'une garde hebdomadaire. */
export const WINDOW_DAYS = 21;

/** Au-delà, une annulation peut être un délai dépassé ; en deçà, c'est une file qui se vide. */
const TIMEOUT_CANDIDATE_MS = 4 * 60_000;
/** Runs relus par workflow, de chaque côté. Borne le coût, jamais le verdict (doute = panne). */
const REDS_READ = 12;
const PROOF_RUNS_READ = 12;
/** Une PR rouge a droit à ce répit : la session qui l'a poussée est encore dessus. */
const SLEEPING_PR_HOURS = 3;
const SAVEPOINT_BRANCH = /^(?:wip|draft|rescue)\//;

const TIMEOUT_ANNOTATION = /exceeded the maximum execution time/i;

/** Les annotations que GitHub ou l'action posent sur tout échec : elles n'apprennent rien. */
const GENERIC_ANNOTATIONS = [
  /^Process completed with exit code \d+/i,
  /^The operation was canceled/i,
  /^Action failed with error: Claude execution failed/i,
  /^Claude result reported subtype/i,
  /^Error: The operation was canceled/i,
];

/**
 * Les murs connus : une cause qu'aucune PR ne répare, et le geste qui la lève. Une ligne ici
 * vaut un diagnostic de moins à refaire (`docs/agents/zero-intervention.md`, tableau des murs).
 */
export const WALLS = [
  {
    id: "jeton-claude",
    match:
      /OAuth (?:access )?token (?:has been |was )?(?:revoked|expired)|OAuth authentication .*(?:invalid|expired)|401 .*OAuth|Please (?:log in|run \/login)/i,
    titre: "Jeton Claude révoqué ou expiré",
    geste:
      "**Geste du propriétaire** — le seul qu'une session ne peut pas faire : `claude setup-token` sur son poste, puis reposer le secret `CLAUDE_CODE_OAUTH_TOKEN` dans les **deux** dépôts (Settings → Secrets → Actions).",
  },
  {
    id: "abonnement-claude",
    match: /disabled Claude subscription access|subscription (?:is )?(?:inactive|suspended)/i,
    titre: "Accès par abonnement Claude suspendu",
    geste:
      "**Geste du propriétaire** — vérifier l'abonnement sur claude.ai ; le secret n'est pas en cause.",
  },
  {
    id: "quota-claude",
    match: /(?:usage|session|weekly|rate) limit|out of extra usage/i,
    titre: "Quota Claude atteint",
    geste: "Rien à réparer : la garde repart au passage qui suit la remise à zéro du quota.",
  },
  {
    id: "delai",
    match: TIMEOUT_ANNOTATION,
    titre: "Délai du job dépassé",
    geste:
      "Le job est tué par son `timeout-minutes`. Trouver l'étape qui s'éternise avant d'augmenter le délai : une source qui ne répond pas mangera aussi le suivant.",
  },
];

/**
 * La cause à montrer : la première annotation d'échec qui apprend quelque chose, et le mur
 * connu qu'elle désigne. Un mur l'emporte sur l'ordre des annotations.
 */
export function pickCause(annotations) {
  const messages = (Array.isArray(annotations) ? annotations : [])
    .filter((a) => a && (a.annotation_level === undefined || a.annotation_level === "failure"))
    .map((a) => String(a.message ?? "").trim())
    .filter(Boolean);
  for (const message of messages) {
    const wall = WALLS.find((w) => w.match.test(message));
    if (wall) return { text: message, wall };
  }
  const useful = messages.find((m) => !GENERIC_ANNOTATIONS.some((g) => g.test(m)));
  return { text: useful ?? null, wall: null };
}

const at = (run) => Date.parse(run?.created_at ?? "") || 0;
const byDateDesc = (a, b) => at(b) - at(a);
const durationMs = (run) =>
  (Date.parse(run?.updated_at ?? "") || 0) - (Date.parse(run?.run_started_at ?? "") || 0);

/**
 * `job › étape` : l'identité d'une panne. Le premier échec du job, les suivants en découlent.
 * `before` est la dernière étape réussie avant elle : jusqu'où le run était allé.
 */
export function failureOf(job) {
  const steps = job.steps ?? [];
  const i = steps.findIndex((s) => ["failure", "timed_out", "cancelled"].includes(s.conclusion));
  if (i < 0) return { job: job.name, step: null, before: null };
  const before = steps.slice(0, i).findLast((s) => s.conclusion === "success");
  return { job: job.name, step: steps[i].name, before: before?.name ?? null };
}

/**
 * Ce qu'un run postérieur dit d'une panne : `"ok"`, `"ko"`, ou `null` (rien de prouvé).
 *
 * Une étape SAUTÉE a deux sens. Hors cadence, tout ce qui la précède est sauté aussi : le run
 * n'a rien regardé, il ne prouve rien. Mais une étape d'alerte (« Rouge si… ») ne tourne que
 * sur un mauvais résultat : la mesure qui la précède a réussi et n'a plus rien trouvé, c'est
 * une réparation. Un mur connu fait exception — un agent sans travail ce jour-là n'a pas
 * retrouvé son jeton pour autant : il lui faut une vraie réussite.
 */
export function evidence(failure, jobs, runConclusion) {
  if (failure.startup) return runConclusion === "success" ? "ok" : null;
  const gone = runConclusion === "success" ? "ok" : null;
  const job = jobs.find((j) => j.name === failure.job);
  if (!job) return gone;
  if (job.conclusion === "skipped") return null;
  if (failure.step === null) return job.conclusion === "success" ? "ok" : null;
  const step = (job.steps ?? []).find((s) => s.name === failure.step);
  if (!step) return job.conclusion === "success" ? gone : null;
  if (step.conclusion === "success") return "ok";
  if (step.conclusion === "failure" || step.conclusion === "timed_out") return "ko";
  if (step.conclusion === "skipped" && !failure.cause?.wall && failure.before) {
    const reached = job.steps.find((s) => s.name === failure.before)?.conclusion === "success";
    if (reached && runConclusion === "success") return "ok";
  }
  return null;
}

const listOf = async (api, path, key) => (await api(path))?.[key] ?? [];

const jobsOf = (api, repo, run) =>
  listOf(api, `repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`, "jobs");

const annotationsOf = async (api, repo, job) => {
  try {
    return (await api(`repos/${repo}/check-runs/${job.id}/annotations?per_page=50`)) ?? [];
  } catch {
    return []; // Sans annotation, la panne reste signalée — sans sa cause.
  }
};

/** Les pannes d'UN run rouge, une par job tombé. Vide pour une annulation voulue. */
async function failuresOf(api, repo, run) {
  if (run.conclusion === "startup_failure") {
    const text = "GitHub a refusé le workflow avant tout job (YAML, droits, workflow appelé).";
    return [{ startup: true, job: null, step: null, cause: { text, wall: null } }];
  }
  const fallen = (await jobsOf(api, repo, run)).filter((job) =>
    ["failure", "timed_out", "cancelled"].includes(job.conclusion),
  );
  const read = await Promise.all(
    fallen.map(async (job) => {
      const annotations = await annotationsOf(api, repo, job);
      const killed = annotations.some((a) => TIMEOUT_ANNOTATION.test(String(a?.message ?? "")));
      if (job.conclusion === "cancelled" && !killed) return null;
      return { ...failureOf(job), cause: pickCause(annotations) };
    }),
  );
  return read.filter(Boolean);
}

const keyOf = (f) => (f.startup ? "startup" : `${f.job}\u0000${f.step ?? ""}`);

/** Un de ces runs prouve-t-il la réparation ? Rend aussi combien ont été lus. */
async function searchProof(api, repo, failure, runs) {
  const candidates = runs.slice(0, PROOF_RUNS_READ);
  for (let i = 0; i < candidates.length; i += 1) {
    const run = candidates[i];
    try {
      const jobs = failure.startup ? [] : await jobsOf(api, repo, run);
      if (evidence(failure, jobs, run.conclusion) === "ok") return { repaired: true, read: i + 1 };
    } catch {
      // Illisible : rien de prouvé, la garde reste en panne.
    }
  }
  return { repaired: false, read: candidates.length };
}

/**
 * Les rouges d'affilée d'une panne, du plus récent au plus ancien. Un run vert qui a SAUTÉ
 * l'étape ne rompt pas la série ; un run qui l'a réussie, si — sans quoi « depuis le 11 »
 * désignerait une panne réparée entre-temps.
 */
async function currentSeries(api, repo, failure, recent) {
  const series = [failure.runs[0]];
  for (const older of failure.runs.slice(1)) {
    const newer = series.at(-1);
    const between = recent.filter((r) => at(r) > at(older) && at(r) < at(newer)).sort(byDateDesc);
    if ((await searchProof(api, repo, failure, between)).repaired) break;
    series.push(older);
  }
  return series;
}

async function brokenInWorkflow({ api, repo, branch, since, workflow, reds }) {
  const recent = await listOf(
    api,
    `repos/${repo}/actions/workflows/${workflow.id}/runs?branch=${encodeURIComponent(branch)}` +
      `&status=completed&per_page=100`,
    "workflow_runs",
  );
  // Un job tué par son délai conclut `cancelled` ; les annulations d'une file de concurrence,
  // qui se comptent par centaines (automerge), durent quelques secondes et s'arrêtent ici.
  const killed = (run) => run.conclusion === "cancelled" && durationMs(run) >= TIMEOUT_CANDIDATE_MS;
  const inWindow = [...reds, ...recent.filter((run) => at(run) >= since && killed(run))];
  if (inWindow.length === 0) return [];
  // La fenêtre dit QUELLES pannes regarder ; elle ne doit pas raccourcir leur série. Le
  // 2026-12-28, `manuel-health` s'annonçait « 3 rouges depuis le 13 » pour dix depuis octobre.
  const older = recent.filter(
    (run) => at(run) < since && (RED_CONCLUSIONS.includes(run.conclusion) || killed(run)),
  );
  const suspects = [...inWindow, ...older].sort(byDateDesc).slice(0, REDS_READ);

  // Chaque panne distincte, du rouge le plus récent au plus ancien.
  const open = new Map();
  const failures = await Promise.all(suspects.map((run) => failuresOf(api, repo, run)));
  suspects.forEach((run, i) => {
    for (const failure of failures[i]) {
      const key = keyOf(failure);
      if (!open.has(key) && at(run) >= since) open.set(key, { ...failure, runs: [] });
      open.get(key)?.runs.push(run);
    }
  });

  const verdicts = await Promise.all(
    [...open.values()].map(async (failure) => {
      const [last] = failure.runs;
      const later = recent.filter((r) => at(r) > at(last)).sort(byDateDesc);
      return { failure, last, ...(await searchProof(api, repo, failure, later)) };
    }),
  );
  return Promise.all(
    verdicts
      .filter((v) => !v.repaired)
      .map(async ({ failure, last, read }) => {
        const series = await currentSeries(api, repo, failure, recent);
        return {
          workflow: workflow.name,
          job: failure.job,
          step: failure.step,
          cause: failure.cause,
          count: series.length,
          capped: series.length === REDS_READ,
          since: series.at(-1).created_at,
          last: { created_at: last.created_at, url: last.html_url },
          greenWithoutProof: read,
        };
      }),
  );
}

/**
 * Les gardes en panne sur la branche par défaut.
 *
 * Seule cette branche compte : un rouge sur une branche de travail a un propriétaire, la
 * session qui l'a poussée (DoD §8). Le 2026-12-27, 51 rouges de `content-ci` sur des branches
 * `wip/` ont noyé le seul qui comptait, l'audit de contenu mort de son jeton.
 */
export async function collectBroken({ api, repo, now = new Date(), windowDays = WINDOW_DAYS }) {
  const since = now.getTime() - windowDays * 86_400_000;
  const [{ default_branch: branch }, workflows] = await Promise.all([
    api(`repos/${repo}`),
    listOf(api, `repos/${repo}/actions/workflows?per_page=100`, "workflows"),
  ]);
  const created = encodeURIComponent(`>=${new Date(since).toISOString().slice(0, 19)}Z`);
  const reds = (
    await Promise.all(
      RED_CONCLUSIONS.map((status) =>
        listOf(
          api,
          `repos/${repo}/actions/runs?branch=${encodeURIComponent(branch)}` +
            `&created=${created}&status=${status}&per_page=100`,
          "workflow_runs",
        ),
      ),
    )
  ).flat();

  // Un workflow supprimé ou désactivé n'a plus rien à garder.
  const active = workflows.filter((w) => w.state === "active");
  const broken = await Promise.all(
    active.map((workflow) =>
      brokenInWorkflow({
        api,
        repo,
        branch,
        since,
        workflow,
        reds: reds.filter((r) => r.workflow_id === workflow.id),
      }),
    ),
  );
  return broken
    .flat()
    .sort((a, b) => a.since.localeCompare(b.since) || a.workflow.localeCompare(b.workflow));
}

/**
 * Les PR rouges qui dorment — au CORPUS seulement (`--sleeping-prs`). Le moteur a des checks
 * requis, donc une PR rouge y bloque visiblement ; le dépôt privé, sur un compte Free, n'en a
 * aucun : une PR rouge n'y arrête rien et personne ne la voit. Les branches `wip/`, `draft/` et
 * `rescue/`, comme les PR en brouillon, annoncent d'elles-mêmes qu'elles ne sont pas finies.
 */
export async function collectSleepingPrs({
  api,
  repo,
  now = new Date(),
  hours = SLEEPING_PR_HOURS,
}) {
  const limit = now.getTime() - hours * 3_600_000;
  const prs = ((await api(`repos/${repo}/pulls?state=open&per_page=100`)) ?? []).filter(
    (pr) => !pr.draft && !SAVEPOINT_BRANCH.test(pr.head.ref),
  );
  const read = await Promise.all(
    prs.map(async (pr) => {
      const checks = await listOf(
        api,
        `repos/${repo}/commits/${pr.head.sha}/check-runs?per_page=100`,
        "check_runs",
      );
      const red = checks.filter(
        (c) =>
          ["failure", "timed_out"].includes(c.conclusion) && Date.parse(c.completed_at) <= limit,
      );
      return {
        number: pr.number,
        title: pr.title,
        checks: [...new Set(red.map((c) => c.name))],
      };
    }),
  );
  return read.filter((p) => p.checks.length > 0).sort((a, b) => a.number - b.number);
}

/**
 * Une cellule de tableau tient sur une ligne et ne casse pas la colonne. On coupe AVANT
 * d'échapper : couper après pouvait séparer un `\` du `|` qu'il protège.
 */
export function cell(text, max = 160) {
  const flat = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const short = flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
  return short.replace(/[\\|]/g, "\\$&").replace(/@(?=\w)/g, "@\u200b");
}

const row = (b, withCause) => {
  const where =
    b.job === null ? "démarrage du workflow" : [b.job, b.step].filter(Boolean).join(" › ");
  const proof =
    b.greenWithoutProof > 0 ? ` (${b.greenWithoutProof} run(s) depuis, étape non réussie)` : "";
  const cols = [
    cell(b.workflow),
    cell(where),
    ...(withCause ? [cell(b.cause.text ?? "non annotée — lire le log du run")] : []),
    `${b.count}${b.capped ? "+" : ""}`,
    `${b.capped ? "avant le " : ""}${b.since.slice(0, 10)}`,
    `[${b.last.created_at.slice(0, 16)}](${b.last.url})${proof}`,
  ];
  return `| ${cols.join(" | ")} |`;
};

/** Titre et corps de l'issue, ou `null` quand tout va bien. Le corps doit tenir seul. */
export function formatIssue({ broken = [], sleeping = [] }) {
  if (broken.length === 0 && sleeping.length === 0) return null;
  const names = [...new Set(broken.map((b) => b.workflow))];
  const parts = [];
  if (names.length > 0) parts.push(`${names.length} garde(s) en panne : ${names.join(", ")}`);
  if (sleeping.length > 0) parts.push(`${sleeping.length} PR rouge(s) qui dorment`);

  const lines = [
    "### 🚨 Gardes en panne",
    "",
    "Une garde reste ici tant que l'étape qui a échoué n'a pas **réussi** depuis, sur la branche",
    "par défaut. Un run vert qui a sauté cette étape ne prouve rien.",
    "",
  ];
  const head = "| Garde | Où | Rouges | Depuis | Dernier |";
  const rule = "| --- | --- | --- | --- | --- |";
  for (const wall of WALLS) {
    const group = broken.filter((b) => b.cause.wall?.id === wall.id);
    if (group.length === 0) continue;
    lines.push(`#### ${wall.titre}`, "", wall.geste, "", head, rule);
    lines.push(...group.map((b) => row(b, false)), "");
  }
  const others = broken.filter((b) => !b.cause.wall);
  if (others.length > 0) {
    lines.push(
      "#### À diagnostiquer",
      "",
      "Un échec répété sur un arbre qui n'a pas bougé désigne presque toujours une entrée hors",
      "dépôt (secret, service tiers, dépendance). Échelle de traitement :",
      "`docs/agents/zero-intervention.md` du dépôt moteur.",
      "",
      "| Garde | Où | Cause annotée | Rouges | Depuis | Dernier |",
      "| --- | --- | --- | --- | --- | --- |",
      ...others.map((b) => row(b, true)),
      "",
    );
  }
  if (sleeping.length > 0) {
    lines.push(
      "#### PR rouges qui dorment",
      "",
      "Aucun check n'est requis dans ce dépôt : personne d'autre ne dira que ces PR attendent.",
      "",
      ...sleeping.map(
        (p) => `- #${p.number} — ${cell(p.title)} (${p.checks.map((c) => cell(c)).join(", ")})`,
      ),
      "",
    );
  }
  lines.push(
    "_Cette issue se referme toute seule quand chaque étape listée a réussi depuis._",
    `<!-- gardes: ${JSON.stringify(names)} -->`,
    "",
  );
  return { title: `🚨 ${parts.join(" · ")}`.slice(0, 250), body: lines.join("\n"), names };
}

/** Les gardes que l'issue ouverte nommait déjà — pour n'annoncer que les nouvelles. */
export function namesInBody(body) {
  const m = /<!-- gardes: (\[.*?\]) -->/.exec(String(body ?? ""));
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** Une seule issue par dépôt, ouverte, tenue à jour ou refermée. Rend ce qui a été fait. */
export async function syncIssue({ api, repo, label, issue }) {
  const open = await api(
    `repos/${repo}/issues?labels=${encodeURIComponent(label)}&state=open&per_page=1`,
  );
  const existing = open.find((i) => !i.pull_request);
  if (!issue) {
    if (!existing) return "rien à refermer";
    await api(`repos/${repo}/issues/${existing.number}/comments`, {
      method: "POST",
      body: { body: "✅ Chaque étape qui avait échoué a réussi depuis — fermeture automatique." },
    });
    await api(`repos/${repo}/issues/${existing.number}`, {
      method: "PATCH",
      body: { state: "closed" },
    });
    return `issue #${existing.number} refermée`;
  }
  const { title, body, names } = issue;
  if (existing) {
    await api(`repos/${repo}/issues/${existing.number}`, {
      method: "PATCH",
      body: { title, body },
    });
    // Éditer une issue ne prévient personne : une garde qui TOMBE se dit par un commentaire.
    const known = namesInBody(existing.body);
    const fresh = known ? names.filter((n) => !known.includes(n)) : [];
    if (fresh.length > 0) {
      await api(`repos/${repo}/issues/${existing.number}/comments`, {
        method: "POST",
        body: { body: `➕ Nouvelle(s) garde(s) en panne : ${fresh.join(", ")}.` },
      });
    }
    return `issue #${existing.number} mise à jour`;
  }
  try {
    await api(`repos/${repo}/labels`, {
      method: "POST",
      body: { name: label, color: "b60205", description: "Une garde programmée est en panne" },
    });
  } catch {
    // Le label existe déjà : c'est le cas normal.
  }
  const created = await api(`repos/${repo}/issues`, {
    method: "POST",
    body: { title, body, labels: [label] },
  });
  return `issue #${created.number} ouverte`;
}

/** Le client réel : `gh`, qui porte l'authentification. Un échec lève, jamais un vide muet. */
export function createGhApi({ command = "gh", parallel = 8 } = {}) {
  let running = 0;
  const waiting = [];
  const release = () => {
    running -= 1;
    waiting.shift()?.();
  };
  return async (path, { method = "GET", body } = {}) => {
    if (running >= parallel) await new Promise((resolve) => waiting.push(resolve));
    running += 1;
    try {
      const args = ["api", path, "-X", method, ...(body === undefined ? [] : ["--input", "-"])];
      const out = await new Promise((resolve, reject) => {
        const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", (d) => (stdout += d));
        child.stderr.setEncoding("utf8").on("data", (d) => (stderr += d));
        child.on("error", reject);
        child.on("close", (code) =>
          code === 0
            ? resolve(stdout)
            : reject(new Error(`gh api ${path.split("?")[0]} : ${stderr.trim().slice(0, 300)}`)),
        );
        // Une commande morte avant d'avoir lu son entrée se juge à son code de sortie.
        child.stdin.on("error", () => {});
        child.stdin.end(body === undefined ? "" : JSON.stringify(body));
      });
      return out.trim() === "" ? null : JSON.parse(out);
    } finally {
      release();
    }
  };
}

export function parseArgs(argv) {
  const out = { repo: null, label: "garde-rouge", sleepingPrs: false, sync: false, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--repo") out.repo = argv[++i] ?? null;
    else if (arg === "--label") out.label = argv[++i] ?? out.label;
    else if (arg === "--out") out.out = argv[++i] ?? null;
    else if (arg === "--sleeping-prs") out.sleepingPrs = true;
    else if (arg === "--sync-issue") out.sync = true;
    else throw new Error(`option inconnue : ${arg}`);
  }
  if (!out.repo) throw new Error("--repo <propriétaire/nom> est obligatoire");
  return out;
}

async function main() {
  const { repo, label, sleepingPrs, sync, out } = parseArgs(process.argv.slice(2));
  const api = createGhApi();
  const [broken, sleeping] = await Promise.all([
    collectBroken({ api, repo }),
    sleepingPrs ? collectSleepingPrs({ api, repo }) : [],
  ]);
  const issue = formatIssue({ broken, sleeping });
  const report = issue ? `${issue.title}\n\n${issue.body}` : "✅ Aucune garde en panne.\n";
  console.log(report);
  if (out) writeFileSync(out, report, "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (sync) console.log(`→ ${await syncIssue({ api, repo, label, issue })}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // Une garde ne se tait pas sur une erreur : le run rougit, et le suivant le relève.
    console.error(`::error::${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
