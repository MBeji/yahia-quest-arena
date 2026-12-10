/**
 * Un workflow APPELÉ ne demande jamais plus de droits que son appelant n'en accorde.
 *
 * CE QUI L'A FAIT ÉCRIRE — du 2026-12-07 au 2026-12-09, « Nightly tests » a fini en
 * `startup_failure` trois nuits de suite : zéro job, ni E2E, ni pgTAP, ni charge, ni preuve
 * d'envoi push. #1431 avait ajouté à `db-tests.yml` deux jobs (`hold`, `release`) qui
 * demandent `contents: write` + `pull-requests: write`. `nightly.yml` appelle `db-tests.yml`
 * sous `contents: read` + `issues: write`. GitHub valide AU DÉMARRAGE les droits de chaque
 * job du workflow appelé contre ceux du job appelant — sans tenir compte des `if:` qui
 * auraient sauté ces jobs — et refuse le run entier. Aucun journal, aucune annotation.
 * `upgrade-guard.yml`, déclenché par la fin du nightly, n'a pas tourné non plus : un run
 * `startup_failure` ne déclenche pas `workflow_run`.
 *
 * Règle (celle de GitHub) : pour chaque job `uses: ./.github/workflows/<x>.yml`, les droits
 * accordés par l'appelant (`permissions` du job, sinon du workflow) doivent couvrir, scope par
 * scope, ceux que l'appelé demande au niveau workflow ET au niveau de chacun de ses jobs.
 * `none < read < write`. Un scope absent d'une carte explicite vaut `none`.
 *
 * Limite assumée : un appelant sans AUCUN `permissions` reçoit les droits par défaut du dépôt,
 * qu'un fichier ne dit pas — il n'est pas jugé (tous les appelants de ce dépôt sont explicites).
 * Un appelé sans `permissions` hérite de l'appelant : rien à comparer.
 */

import { parse as parseYaml } from "yaml";

const LEVEL = { none: 0, read: 1, write: 2 };
const SCOPES = [
  "actions",
  "attestations",
  "checks",
  "contents",
  "deployments",
  "discussions",
  "id-token",
  "issues",
  "models",
  "packages",
  "pages",
  "pull-requests",
  "repository-projects",
  "security-events",
  "statuses",
];
const LOCAL_CALL_RE = /^\.\/\.github\/workflows\/([^@]+\.ya?ml)$/;

/**
 * `permissions` → carte scope → niveau (0, 1, 2), ou `null` quand le bloc est absent
 * (héritage / défaut du dépôt).
 */
export function normalizePermissions(perms) {
  if (perms === undefined || perms === null) return null;
  if (perms === "read-all" || perms === "write-all") {
    const lvl = perms === "read-all" ? LEVEL.read : LEVEL.write;
    return Object.fromEntries(SCOPES.map((s) => [s, lvl]));
  }
  const out = {};
  if (typeof perms === "object") {
    for (const [scope, lvl] of Object.entries(perms)) out[scope] = LEVEL[lvl] ?? 0;
  }
  return out;
}

const NAME = ["none", "read", "write"];

/** Scopes où `asked` dépasse `granted`. */
function excess(asked, granted) {
  const out = [];
  for (const [scope, lvl] of Object.entries(asked)) {
    const have = granted[scope] ?? 0;
    if (lvl > have) out.push({ scope, asked: NAME[lvl], granted: NAME[have] });
  }
  return out;
}

function safeParse(text) {
  try {
    return parseYaml(text);
  } catch {
    return null; // Le YAML illisible est le métier de `check-workflow-yaml.mjs`.
  }
}

/**
 * `workflows` : Map nom de fichier (`db-tests.yml`) → contenu. Rend une violation par
 * (appelant, job appelant, job appelé, scope en trop).
 */
export function findCalledPermissionExcess(workflows) {
  const parsed = new Map([...workflows].map(([name, text]) => [name, safeParse(text)]));
  const out = [];
  for (const [callerFile, doc] of parsed) {
    const jobs = doc?.jobs;
    if (!jobs || typeof jobs !== "object") continue;
    const callerWf = normalizePermissions(doc.permissions);
    for (const [jobId, job] of Object.entries(jobs)) {
      const m = typeof job?.uses === "string" ? LOCAL_CALL_RE.exec(job.uses) : null;
      if (!m) continue;
      const granted = normalizePermissions(job.permissions) ?? callerWf;
      if (granted === null) continue; // défaut du dépôt : indécidable depuis le fichier
      const callee = parsed.get(m[1]);
      if (callee === undefined) {
        out.push({ caller: callerFile, job: jobId, callee: m[1], missing: true });
        continue;
      }
      if (!callee) continue;
      const asks = [["(workflow)", normalizePermissions(callee.permissions)]];
      for (const [cid, cjob] of Object.entries(callee.jobs ?? {})) {
        asks.push([cid, normalizePermissions(cjob?.permissions)]);
      }
      for (const [calleeJob, asked] of asks) {
        if (asked === null) continue;
        for (const e of excess(asked, granted)) {
          out.push({ caller: callerFile, job: jobId, callee: m[1], calleeJob, ...e });
        }
      }
    }
  }
  return out;
}

/** Message d'erreur lisible, qui nomme l'appelant, l'appelé et le scope. */
export function formatCalledPermissionExcess(hit) {
  if (hit.missing) {
    return `.github/workflows/${hit.caller}: job \`${hit.job}\` appelle \`${hit.callee}\`, introuvable — le run finirait en \`startup_failure\`.`;
  }
  return (
    `.github/workflows/${hit.caller}: job \`${hit.job}\` appelle \`${hit.callee}\` dont ` +
    `${hit.calleeJob === "(workflow)" ? "le niveau workflow" : `le job \`${hit.calleeJob}\``} ` +
    `demande \`${hit.scope}: ${hit.asked}\` alors que l'appelant n'accorde que ` +
    `\`${hit.granted}\` — GitHub refuse le run entier au démarrage (\`startup_failure\`, zéro ` +
    "job), même si ce job serait sauté par son `if:`. Sortir les jobs qui écrivent du workflow " +
    "appelé plutôt qu'élargir l'appelant (nightly mort du 2026-12-07 au 2026-12-09, R1d)."
  );
}
