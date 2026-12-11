/**
 * Deterministic pre-gate for the regression-guard workflow (étude "IA → déterministe",
 * lot L3). It decides — for free, in < 1 s — whether the day's changes can POSSIBLY need
 * a test-suite reconciliation, BEFORE spending an agent (tokens + a runner held for many
 * minutes) only to conclude "all green".
 *
 * The regression-guard agent reconciles the Vitest / pgTAP / Playwright suites with the
 * code/content merged to `main` in roughly the last 26 h. If nothing test-relevant changed
 * in that window — an empty window, or documentation-only commits — the agent would find
 * nothing to reconcile and post "all green". This script proves that case deterministically
 * and skips the agent, staying green.
 *
 * SAFE BY CONSTRUCTION (§4.3 "le pré-gate ne peut que skipper un run qui aurait dit vert"):
 * it skips ONLY when every commit in the window is provably documentation-only (or the
 * window is empty). Anything else — a src/DB/e2e/script/config change, anything not proven
 * inert — wakes the agent, whose real job ("is this failing test stale or a real bug?")
 * stays IA (§4.6). Two fail-safes preserve today's behaviour on any doubt:
 *   - a manual `workflow_dispatch` run bypasses the pre-gate in the workflow (the operator
 *     asked for a sweep — mirrors report-triage's "dispatch instantané inchangé");
 *   - any error here reports skip=false (run the agent), never a silent skip.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * True when a changed path cannot affect any test suite: pure documentation.
 * Markdown anywhere, or anything under `docs/`. Kept deliberately narrow — an
 * unknown path is treated as test-relevant so the agent still runs (safe direction).
 */
export function isDocsOnlyPath(file) {
  return /\.mdx?$/i.test(file) || file.startsWith("docs/");
}

/**
 * Decide whether the agent sweep can be skipped, from the window's commits.
 *
 * @param {{ sha: string, files: string[] }[]} commits  non-merge commits in the window
 * @returns {{ skip: boolean, reason: string, detail: string }}
 */
export function decideSkip(commits) {
  if (commits.length === 0) {
    return { skip: true, reason: "empty-window", detail: "no non-merge commits in the window" };
  }
  // A commit is test-relevant as soon as ONE of its files is not pure documentation.
  // (An empty commit touches no files → not test-relevant → contributes to a skip.)
  const testRelevant = commits.filter((c) => c.files.some((f) => !isDocsOnlyPath(f)));
  if (testRelevant.length === 0) {
    return {
      skip: true,
      reason: "docs-only",
      detail: `${commits.length} commit(s) in the window, all documentation-only`,
    };
  }
  return {
    skip: false,
    reason: "work-found",
    detail: `${testRelevant.length}/${commits.length} commit(s) touch test-relevant files`,
  };
}

/**
 * Collect the non-merge commits of the last `hours` hours on the current HEAD, each with
 * its changed file list. `runGit(args) => stdout` is injected so the logic is unit-testable
 * without a real repository.
 */
export function collectWindow(runGit, hours, since) {
  const sinceArg = since ? `--since=${since}` : `--since=${hours} hours ago`;
  const shas = runGit(["log", "--no-merges", sinceArg, "--format=%H"])
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return shas.map((sha) => ({
    sha,
    files: runGit(["diff-tree", "--no-commit-id", "--name-only", "-r", sha])
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  }));
}

/**
 * R1f (stabilisation 2026-12-11) — LE TRI APRÈS LE GATE. Le 2026-12-11, l'agent a épuisé ses
 * 40 tours sur une fenêtre de 12 commits (8 pertinents) sans rendre de verdict : il re-dérivait
 * seul, commit par commit, ce que le dépôt sait déjà dire. Deux faits se calculent sans IA :
 *   1. le gate est-il vert sur `main` ? (le workflow joue `npm run verify` AVANT l'agent) ;
 *   2. quels commits ont changé du code possédé SANS toucher un seul test ? (la Definition of
 *      Done veut que les tests voyagent avec le code : un commit qui en porte a déjà fait le
 *      travail de couverture que l'agent ajouterait).
 * Gate vert et aucun commit « sans test » → rien à réconcilier : l'agent n'est pas réveillé
 * (vert, déterministe). Sinon l'agent reçoit un brief BORNÉ : le résultat du gate et la seule
 * liste des commits à instruire — il ne relance pas le gate pour le découvrir.
 */

/** Un fichier de test, quelle que soit la suite (Vitest, pgTAP, Playwright). */
export function isTestPath(file) {
  return (
    /(^|\/)__tests__\//.test(file) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(file) ||
    file.startsWith("supabase/tests/") ||
    file.startsWith("e2e/")
  );
}

/** Du code dont un comportement peut changer : ce que la couverture doit suivre. */
export function isOwnedCodePath(file) {
  if (isTestPath(file)) return false;
  return (
    /^src\/.+\.[cm]?[jt]sx?$/.test(file) ||
    /^scripts\/.+\.[cm]?[jt]s$/.test(file) ||
    /^supabase\/migrations\/.+\.sql$/.test(file)
  );
}

/**
 * Les commits qui ont changé du code possédé sans toucher aucun test. Les fichiers générés
 * (`routeTree.gen.ts`, `types.ts` de Supabase) ne comptent pas comme du code à couvrir.
 * @param {{ sha: string, files: string[] }[]} commits
 */
export function uncoveredCommits(commits) {
  const generated = (f) =>
    f === "src/routeTree.gen.ts" || f === "src/shared/integrations/supabase/types.ts";
  return commits
    .map((c) => ({ sha: c.sha, code: c.files.filter((f) => isOwnedCodePath(f) && !generated(f)) }))
    .filter((c, i) => c.code.length > 0 && !commits[i].files.some(isTestPath));
}

/**
 * @param {boolean} gateGreen  `npm run verify` vert sur la tête balayée
 * @param {{ sha: string, files: string[] }[]} commits
 * @returns {{ skip: boolean, reason: string, detail: string, uncovered: { sha: string, code: string[] }[] }}
 */
export function decideAfterGate(gateGreen, commits) {
  const uncovered = uncoveredCommits(commits);
  if (gateGreen && uncovered.length === 0) {
    return {
      skip: true,
      reason: "gate-green-covered",
      detail: `gate vert, et aucun des ${commits.length} commit(s) ne change du code sans test`,
      uncovered,
    };
  }
  return {
    skip: false,
    reason: gateGreen ? "uncovered-commits" : "gate-red",
    detail: `${gateGreen ? "gate vert" : "gate ROUGE"} ; ${uncovered.length} commit(s) changent du code sans test`,
    uncovered,
  };
}

/** Le brief remis à l'agent : ce que le dépôt sait déjà, pour qu'il ne le re-dérive pas. */
export function renderBrief(decision, gateTail, subjects) {
  const lines = [
    "# Brief déterministe du balayage (calculé avant toi — ne le recalcule pas)",
    "",
    `- Gate \`npm run verify\` sur cette tête : ${decision.reason === "gate-red" ? "**ROUGE**" : "vert"}.`,
    `- Commits de la fenêtre qui changent du code SANS toucher un test : ${decision.uncovered.length}.`,
    "",
  ];
  if (decision.reason === "gate-red") {
    lines.push("## Fin de la sortie du gate", "", "```", gateTail.trim(), "```", "");
  }
  if (decision.uncovered.length > 0) {
    lines.push("## Commits à instruire (et eux seuls)", "");
    for (const c of decision.uncovered) {
      lines.push(`- \`${c.sha.slice(0, 10)}\` ${subjects[c.sha] ?? ""}`);
      for (const f of c.code.slice(0, 15)) lines.push(`  - ${f}`);
      if (c.code.length > 15) lines.push(`  - … et ${c.code.length - 15} autre(s)`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function emitOutput(key, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${key}=${value}\n`);
}

function emitSummary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${markdown}\n`);
}

export function run(runGit = (args) => execFileSync("git", args, { encoding: "utf8" })) {
  const hours = Number(process.env.WINDOW_HOURS || 26);
  const commits = collectWindow(runGit, hours, process.env.WINDOW_SINCE || undefined);
  const decision = decideSkip(commits);

  console.log(
    `[regression-pregate] window=${hours}h commits=${commits.length} → skip=${decision.skip} (${decision.reason}: ${decision.detail})`,
  );
  emitOutput("skip", String(decision.skip));
  emitOutput("reason", decision.reason);
  emitSummary(
    decision.skip
      ? `✅ **Regression guard — no sweep needed.** ${decision.detail} in the last ${hours} h (${decision.reason}); the agent would have reported all-green. Use **Run workflow** to force a sweep.`
      : `🔍 **Regression guard — running the sweep.** ${decision.detail} in the last ${hours} h.`,
  );
  return decision;
}

/**
 * `--after-gate` : lit GATE_EXIT (code de `npm run verify`) et GATE_LOG (sa sortie), décide,
 * écrit le brief dans BRIEF_FILE. Toute erreur ici réveille l'agent (jamais un vert muet).
 */
export function runAfterGate(runGit = (args) => execFileSync("git", args, { encoding: "utf8" })) {
  const hours = Number(process.env.WINDOW_HOURS || 26);
  const commits = collectWindow(runGit, hours, process.env.WINDOW_SINCE || undefined);
  const gateGreen = process.env.GATE_EXIT === "0";
  const decision = decideAfterGate(gateGreen, commits);
  const subjects = Object.fromEntries(
    decision.uncovered.map((c) => [c.sha, runGit(["log", "-1", "--format=%s", c.sha]).trim()]),
  );
  let tail = "";
  try {
    tail = readFileSync(String(process.env.GATE_LOG), "utf8").split("\n").slice(-60).join("\n");
  } catch {
    tail = "(sortie du gate illisible)";
  }
  writeFileSync(
    String(process.env.BRIEF_FILE || "regression-brief.md"),
    renderBrief(decision, tail, subjects),
  );
  console.log(
    `[regression-after-gate] commits=${commits.length} → skip=${decision.skip} (${decision.reason}: ${decision.detail})`,
  );
  emitOutput("skip", String(decision.skip));
  emitOutput("reason", decision.reason);
  emitSummary(
    decision.skip
      ? `✅ **Regression guard — rien à réconcilier.** ${decision.detail} (fenêtre ${process.env.WINDOW_SINCE ? `depuis ${process.env.WINDOW_SINCE}` : `${hours} h`}).`
      : `🔍 **Regression guard — balayage borné.** ${decision.detail}.`,
  );
  return decision;
}

// CLI only — the pure helpers above stay importable from tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.includes("--after-gate")) runAfterGate();
    else run();
  } catch (err) {
    // A pre-gate error must NEVER silently skip the sweep. Fail toward running the agent
    // (skip=false) and exit 0 so the workflow proceeds exactly as it does today.
    console.error(`[regression-pregate] error: ${err?.message ?? err} → not skipping (fail-safe).`);
    emitOutput("skip", "false");
    emitOutput("reason", "pregate-error");
  }
}
