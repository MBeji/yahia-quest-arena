# CI/CD & branch protection

This repo auto-deploys: **pushing to `main` deploys to Vercel production.** Therefore
`main` must only ever receive code that passed CI and whose DB migrations are already
applied. The guardrails below enforce that. (Background: AGENTS.md §7; the full
end-of-dev → production walkthrough lives in [passation.md](./passation.md).)

## Merge automation (push → PR → checks → merge — zéro geste humain)

- **`auto-pr.yml`** — pushing any non-`main` branch auto-opens its PR **ready with
  auto-merge armed** (squash + delete branch): it merges alone once the ruleset's
  required checks are green on an up-to-date head. Nobody marks ready, nobody merges
  by hand (décision 2026-07-12 — AGENTS.md DoD §8: the session that pushed watches
  its checks until the merge lands). Deliberate WIP opts out: `[wip]` / `[draft]` /
  `[no-automerge]` in the head-commit subject, or a `wip/` / `draft/` / `rescue/`
  branch prefix, opens a **draft** instead (promote with `gh pr ready`). A repeat
  push re-arms a ready-but-unarmed PR (self-healing) but never promotes an existing
  draft. À chaque PR qu'il ouvre, le workflow **peut aussi dispatcher** les workflows
  de checks requis sur la branche — c'est le FILET, et depuis l'étude 32 (D-3) il ne se
  déploie plus qu'**après constat**.
  Trois formes se sont succédé, et l'ordre explique la bonne. (1) Sautée dès qu'un PAT
  existait, en pariant qu'une PR de collaborateur émet de vrais événements
  `pull_request` — le 2026-08-23 ces événements ont cessé de produire le moindre run
  pendant ~9 h sans que le PAT cesse de répondre, et la PR #823 est restée gelée avec
  ses 4 checks requis en « Expected ». (2) **Inconditionnelle** à partir du 2026-08-24,
  au prix de **deux runs par check requis** (le natif sur `refs/pull/N/merge`, le
  dispatché sur `refs/heads/<branche>` — les groupes de concurrence sont indexés sur le
  ref, donc ils ne s'annulent pas) : 38 dispatchs pour 71 runs natifs sur les 795
  derniers runs. (3) **Après constat** : l'étape attend 90 s, puis demande à l'API quels
  runs existent sur le SHA de tête et ne dispatche que les workflows qui n'en ont pas.
  L'argument de (2) — « l'absence définitive d'un run ne se distingue pas de son simple
  retard » — était vrai à l'instant zéro et faux quatre-vingt-dix secondes plus tard.
  Le test est celui du dépôt de corpus, et c'est le seul qui tranche : un run à **zéro
  job** n'a rien évalué. **Le doute dispatche** : API muette, `jq` en échec, run sans
  job encore créé — tout ce qui n'est pas « oui, un run réel existe » vaut dispatch, le
  pire cas restant le doublon d'avant.
- **Un workflow qui _pousse_ une branche doit se checkouter avec le PAT** —
  `actions/checkout` avec `token: ${{ secrets.GH_AUTOMATION_PAT || secrets.GITHUB_TOKEN }}`.
  Le piège du bot non-collaborateur ne se joue pas à l'ouverture de la PR mais **au push** :
  une branche poussée sous l'identité `github-actions[bot]` produit une PR dont **tous** les
  runs `pull_request` (CI, CodeQL, Migration gate, Auto-merge) restent en conclusion
  `action_required`, en attente d'un « Approve and run » manuel. Aucun check requis ne
  rapporte, l'auto-merge ne s'arme jamais, et la PR est gelée sans que rien ne soit rouge.
  Constaté le 2026-07-28 : #657/#659/#661/#662 immobilisées, et un `report-triage` non
  déterministe (#647 gelée, #653 passée). Les quatre gardes nocturnes
  (`upgrade-guard`, `regression-guard`, `report-triage`) sont câblés ainsi depuis.
  Corollaire : leur push **déclenche** désormais `auto-pr.yml` — une branche qui doit rester
  draft prend un préfixe `draft/`, et `claude/upgrade-patch-minor-*` est explicitement
  exclue de `auto-pr.yml` parce qu'`upgrade-guard` ouvre cette PR lui-même.
- ⚠️ **Une PR en conflit ne déclenche PLUS aucun run `pull_request` — et gèle sans rien de rouge.**
  Constaté le 2026-08-13 sur #717. GitHub n'exécute les workflows `pull_request` que contre la
  **ref de merge** `refs/pull/N/merge` ; si la PR entre en **conflit** avec `main`, cette ref ne
  peut plus être calculée et **plus aucun** check requis ne démarre. Les workflows sur `push`
  (`auto-pr`, Vercel), eux, continuent de tourner — d'où l'illusion que « la CI marche ».
  - **Symptôme** : sur la tête courante, 0 check requis sur 4, aucun rouge, auto-merge jamais armé.
    Même gel que le cas `action_required` ci-dessus, cause différente.
  - **Piège 1** : passer la PR « ready » ne répare rien — `ready_for_review` n'est pas dans les
    types par défaut de `pull_request` (`opened`/`synchronize`/`reopened`).
  - **Piège 2, vécu** : pousser un commit de plus **ne répare rien non plus** tant que le conflit
    est là. La première rédaction de cette note prescrivait exactement ce remède, et il a échoué —
    c'est ce qui a mis sur la piste de la vraie cause.
  - **Remède** : `git fetch origin main` puis **merger `main`** dans la branche et résoudre.
    La ref de merge redevient calculable et les checks repartent au push suivant.
  - **Diagnostic en une ligne** : `git rev-list --count HEAD..origin/main` (retard) et
    `git merge-tree $(git merge-base HEAD origin/main) HEAD origin/main | grep -c '^changed in both'`.
  - **Réflexe de fin de session** : vérifier que les **4 checks requis sont présents** sur la tête,
    pas seulement qu'aucun n'est rouge. « Pas de rouge » et « c'est vert » ne sont pas la même chose.
- ⚠️ **Auto-merge ARMÉ, tout vert, et la PR ne merge jamais — le gel sans symptôme.**
  Constaté le 2026-09-16 sur #1052. Les 4 checks requis verts à 20:24:52, `mergeable_state: clean`,
  `auto_merge: true` — et rien pendant 30 min, là où #1050 et #1051 avaient mergé en 4-5 min le
  matin même. **Aucun des diagnostics ci-dessus ne s'applique** : les checks sont présents ET verts,
  la ref de merge se calcule, rien n'est `action_required`.
  - **Cause** : `automerge.yml` ne merge pas, il **arme** (`gh pr merge --auto`, l.134). L'armement
    a eu lieu à 20:21:03, pendant que `verify` tournait encore — donc l'armement natif était le bon
    geste. Mais l'auto-merge natif de GitHub n'a pas déclenché à la complétion du dernier check, et
    le seul autre balayage prévu, le job « Update armed PRs left behind by this push », ne tourne
    **que sur `push: main`**. Quand la PR gelée est la seule ouverte, aucun push sur `main` ne vient
    jamais : le filet ne se déploie pas, faute d'événement.
  - **Piège** : désarmer puis ré-armer NE MARCHE PAS. `PUT …/ccr/auto_merge` répond **422 « Pull
    request is in clean status »** — l'auto-merge natif ne s'applique qu'à une PR encore **bloquée**.
    Une fois tout vert, il n'y a plus rien à armer, et un désarmement est irréversible dans cet état.
  - **Piège 2** : `gh pr merge --auto` depuis une session Claude Code échoue en **403** — la commande
    passe par GraphQL, indisponible ici (utiliser les routes REST/CCR).
  - **Remède, et il respecte « personne ne merge à la main »** : `automerge.yml` écoute
    `pull_request: [labeled, unlabeled]`. Poser une étiquette puis la retirer envoie **deux
    événements**, le job d'armement re-tourne **dans le workflow** (où GraphQL fonctionne) et
    `gh pr merge --auto --squash --delete-branch` merge sur place puisque la PR est propre.
    C'est l'automation du dépôt qui merge, avec sa méthode et son nettoyage de branche ; on lui
    rend seulement l'événement qui lui manquait.
    ```bash
    gh api -X POST   repos/OWNER/REPO/issues/N/labels -f 'labels[]=documentation'
    gh api -X DELETE repos/OWNER/REPO/issues/N/labels/documentation
    ```
  - **Ne PAS** faire un `PUT …/pulls/N/merge` : le gate est vert, mais merger par l'API est
    exactement le geste que la DoD §8 interdit, et il contourne le `--delete-branch`.
  - **Diagnostic en une ligne** : `gh api repos/OWNER/REPO/pulls/N --jq '{mergeable_state,auto_merge:(.auto_merge!=null),merged}'`
    — `clean` + `true` + `false` pendant plus de dix minutes, c'est ce gel-ci.

- ⚠️ **Une clé YAML dupliquée tue le workflow AVANT tout job — et il n'y a rien à lire.**
  Constaté le 2026-08-24 sur `auto-pr.yml` : conclusion `failure`, **zéro job**, et
  `gh run view --log-failed` qui répond « log not found ». Les PR #830 et #832 avaient
  diagnostiqué le même défaut (la dispatch tournait avec le PAT, qui n'a pas la portée
  `actions: write`) et appliqué **deux fois** la même correction — deux `GH_TOKEN:` à treize
  lignes d'écart dans le même bloc `env:`, chacun derrière son mur de commentaires. Le
  parseur d'Actions refuse un doublon de clé et termine le run en `startup_failure`.
  - **Pourquoi rien ne l'a vu** : `yaml.safe_load` et la plupart des linters **acceptent** un
    doublon (dernière clé gagne), donc « le YAML est valide » était vrai et inutile ; la garde
    des gardes (#831) compte les runs rouges des **crons**, or `auto-pr.yml` se déclenche sur
    `push` ; et un run sans job ne produit **aucune annotation** à lire. Cinquième cas de la
    série « une garde qui se tait est indistinguable d'une garde qui passe ».
  - **Le filet** : [`scripts/ci/check-workflow-yaml.mjs`](../scripts/ci/check-workflow-yaml.mjs),
    appelé par `npm run harness:check` (donc `ci:verify` et le check requis `verify`). Il charge
    chaque YAML de `.github/**` avec `uniqueKeys` — la règle même qu'applique Actions — et nomme
    fichier, clé et les **deux** lignes. Il couvre aussi `dependabot.yml`, et toute autre erreur
    de syntaxe : elles produisent le même `startup_failure` sans log.
  - **Corollaire de conduite** : avant d'écrire un correctif CI, chercher si une session
    concurrente ne l'a pas déjà mergé (`git log origin/main`) — c'est la collision, pas le
    diagnostic, qui a cassé le dépôt ce jour-là.
- **`automerge.yml`** — (re)arms GitHub native auto-merge on every ready, same-repo
  PR; the `no-automerge` label opts out (and disarms). Its `keep-up-to-date` job
  runs on every push to `main` and updates armed PRs left behind (the ruleset's strict
  mode only merges an up-to-date head, and GitHub never updates a branch by itself),
  re-dispatching their checks when no PAT is configured. **"Behind" is decided by the
  compare API (`behind_by`), never by `mergeStateStatus`** — that field is recomputed
  lazily after a push to `main` and reads stale/UNKNOWN in the very seconds the job
  runs, which stranded armed PRs before 2026-07-12. If update-branch fails (merge
  conflict), the PR is labelled **`needs-rebase`**: the next working session rebases
  it (AGENTS.md DoD §8) — never Mohamed.
- **`MERGE_FREEZE`** (repository **variable**) — the kill-switch for this whole chain. Set to
  `1`, every pushed branch opens as a **draft**, nothing arms, armed PRs get disarmed and
  `keep-up-to-date` stops advancing them: no merge can reach `main`, so no deploy can undo a
  production rollback. `hotfix/` and `revert/` branches are **exempt** (the fix that ends an
  incident must still ship — through the same required checks as ever). Set/cleared by
  `rollback-prod.yml` (modes `freeze-only` / `unfreeze`) or by hand
  (`gh variable set MERGE_FREEZE --body 1|0`). Why it exists and when to use it:
  [prod-rollback-runbook.md](./prod-rollback-runbook.md).
- Repo-settings prerequisites (one-time, all in place): "Allow GitHub Actions to create
  and approve pull requests" (Settings → Actions → General), "Allow auto-merge"
  (Settings → General), and the `GH_AUTOMATION_PAT` secret (since 2026-07-06 — see
  [passation.md](./passation.md), « Le piège du bot non-collaborateur »). For the freeze,
  that PAT also needs the repository **Variables: read and write** permission.

## Required status checks

| Check                | Workflow / job                                                    | What it guarantees                                                                                                                                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify`             | `.github/workflows/ci.yml` → job `verify`                         | lint + typecheck + tests&nbsp;+ coverage + anti-leak (`leak:check`) + migration chain (`db:check-chain`) + harness anti-drift (dont le YAML strict de `.github/**`) + perf-harness sync + build + bundle budget + prod-shell browser smoke + runtime dep audit all pass |
| `Migration presence` | `.github/workflows/migration-gate.yml` → job `migration-presence` | informational: surfaces which `supabase/migrations/*.sql` a PR adds — they **auto-apply** to prod on merge via `db-migrate-prod.yml`. Always green                                                                                                                      |
| `Migration order`    | `.github/workflows/migration-gate.yml` → job `migration-order`    | **blocking**: rejects a migration whose timestamp sorts at/before one already on `main` — a back-dated file silently jams `db-migrate-prod` and leaves prod behind code (#97 → #227 → #229)                                                                             |
| `CodeQL`             | `.github/workflows/codeql.yml` → job `analyze` (name `CodeQL`)    | static security analysis (SAST, `security-extended` suite) of the JS/TS codebase — the code-level complement to `audit:deps` (packages) and pgTAP (SQL grants/RLS)                                                                                                      |

> The **content** gates (`content:check`, `content:qa:strict`, `content:audit:strict`) and the
> transcription registry gate (`programme:check`) are **no longer part of `verify`**: since
> étude 24 they run in the private repo's Content CI, which checks this repo out for the engine.

> **`Second opinion`** (`second-opinion.yml`) runs on PRs but is **not** a required check — a
> red there does not block the merge.

> **Check names are the values GitHub actually reports** (verified via the checks API), which
> may differ from the lowercase job key — e.g. the job `migration-presence` surfaces as the
> check **`Migration presence`**. The ruleset's `required_status_checks[].context` values must
> match these reported names exactly; they only appear in the settings picker once each
> workflow has run at least once.

> **pgTAP and Playwright E2E are not PR gates.** Both are slow suites: they run in the
> nightly build (`nightly.yml`), on demand, and inside the upgrade guard's own gate.
> The pgTAP suite still proves every migration applies cleanly on a fresh DB before it can
> reach prod (nightly + upgrade-guard), just not per-PR. It lives in the reusable, read-only
> `pgtap-suite.yml` (job `pgTAP suite`); its check reads `pgTAP / pgTAP suite` on a PR
> (`db-tests.yml`), `DB integration (pgTAP) / pgTAP suite` in the nightly.
>
> **Exception since 2026-12-06 (R1c): pgTAP blocks the auto-merge of a PR that touches
> `supabase/migrations/**` or `supabase/tests/**`.** It is still not a required check of the
> ruleset (out of a session's reach), but `auto-pr.yml` and `automerge.yml` no longer arm such a
> PR; `db-tests.yml` disarms it at the start of each run (`hold`) and arms it only when the suite
> is green on that head (`release`). Why: on 2026-12-06 auto-merge shipped three PRs with the
> suite red (#1416, #1422, #1424). Cost: 5-8 min more before a migration PR merges.
> Those two jobs ask for `contents`/`pull-requests: write`, so **no workflow calls
> `db-tests.yml`** (R1d): a called workflow's rights are checked at startup against its caller,
> `if:` or not, and the read-only nightly died as a whole three nights running (2026-12-07 →
> 09). Callers use `pgtap-suite.yml`; `harness:check` refuses a callee that asks for more.

> **Authenticated E2E** (`e2e-auth.yml`) is **not** a PR gate: it runs on `main`/manually and
> **skips green** until the four `TEST_SUPABASE_*` / `E2E_USER_PASSWORD` repo secrets are set
> (it targets a dedicated TEST Supabase project, never prod). See "Authenticated E2E" below.
> The Playwright suite (config, `e2e/**`, the `e2e*.yml` workflows, `scripts/e2e/**`) is owned
> by the E2E test track — see `e2e/README.md`.

## Enabling protection on `main`

Branch protection is a repository **setting** (not code), so it must be turned on once in
GitHub. Two equivalent options:

### Option A — import the ruleset (fastest)

GitHub → **Settings → Rules → Rulesets → New ruleset → Import a ruleset** → upload
[`.github/rulesets/main-protection.json`](../.github/rulesets/main-protection.json) → **Create**.

It encodes:

- **Require a pull request** before merging to `main` (no direct pushes).
- **Require status checks**: `verify`, `Migration presence`, `Migration order`, `CodeQL`,
  with _strict_ mode (the PR branch must be up to date with `main` before merge).
- **Block force-pushes** (`non_fast_forward`) and **block branch deletion**.
- **Dismiss stale approvals** on new pushes.
- **No bypass actors** — the rules apply to **administrators too** (the whole point: even an
  admin can't merge red code straight to prod).

> After importing, confirm the four check names resolve in the picker (run each workflow once
> if not). If GitHub shows a check prefixed (e.g. `CI / verify`), update the matching
> `required_status_checks[].context` to that exact string. Re-import (or hand-edit the
> existing ruleset) after ANY change to the JSON — the file is the versioned intent, the
> imported ruleset is the enforcement.

### Option B — classic branch protection (manual)

Settings → Branches → Add rule for `main`: ✅ Require a pull request before merging ·
✅ Require status checks to pass (`verify`, `Migration presence`, `Migration order`,
`CodeQL`) · ✅ Require branches to be up to date · ✅ Do not allow bypassing the above
settings (include administrators) · ✅ Block force pushes · ✅ Restrict deletions.

### Notes

- **Required approvals = 0.** With a solo maintainer you can't approve your own PR, so the
  ruleset requires the _PR + green checks_ flow without a human approval. Raise
  `required_approving_review_count` to `1` once a second maintainer joins.
- **Emergency bypass.** If you ever need a break-glass path, add an entry to `bypass_actors`
  (e.g. the Repository **admin** role with `bypass_mode: "pull_request"`), rather than
  disabling the ruleset. Prefer fixing CI over bypassing.
- **Merge method.** We squash-merge; you can also pin this under Settings → General →
  Pull Requests (allow squash only) so history stays linear. Consequence worth spelling out:
  `main` receives a **brand-new commit**, never the branch’s own. So **never check that a PR
  landed with `git merge-base --is-ancestor <head-sha> origin/main`** (nor `git branch --merged`)
  — that test fails on every real merge. Verify the **content** on `main` instead
  (`git log --oneline origin/main -1`, then `git show origin/main:<file>`) — see
  [passation.md](./passation.md) § 7, point 1.

## The deploy-ordering workflow (how a migration PR flows)

Prod migrations **auto-apply** on merge — nobody runs SQL by hand (AGENTS.md §7).

1. Open the PR. The `Migration presence` check lists any `supabase/migrations/*.sql`
   it adds (informational, always green); the `pgTAP / pgTAP suite` check proves they apply
   cleanly on a fresh DB.
2. Merge → `db-migrate-prod.yml` takes a pre-apply `pg_dump` backup of prod, then
   `supabase db push` applies the new migration(s) to production (prod-ref guard,
   reuses `PROD_SUPABASE_DB_URL`). Vercel deploys the code in parallel.
3. Additive migrations are safe ahead of their code, so this order holds. Ship a
   **destructive** migration (DROP/REVOKE) in a separate merge **after** the
   dependent code is gone.

   ⚠️ « Safe ahead » vaut pour la MIGRATION, pas automatiquement pour le code livré
   avec elle. L'étape 2 le dit sans en tirer la conséquence : Vercel et
   `db-migrate-prod` partent **en parallèle**, donc il existe une fenêtre — le temps
   d'un `pg_dump` de sauvegarde, soit plusieurs minutes — où le code est déployé et
   la colonne n'existe pas encore. Ce que le code y fait dépend de la façon dont il
   lit :

   | Lecture                  | Colonne absente                       | Verdict                                        |
   | ------------------------ | ------------------------------------- | ---------------------------------------------- |
   | `select("*")`            | la ligne revient sans le champ        | tolérant — peut voyager avec sa migration      |
   | `select("a, b, domain")` | PostgREST rend **42703**, donc un 500 | exige que la migration soit **déjà appliquée** |

   Une liste de colonnes explicite n'est donc pas un détail de style : elle décide
   si le lot peut partir avec sa migration ou doit attendre le merge suivant. Cas
   réel : `chapters.domain` (#766) a livré colonne + hub d'un coup — le hub lit
   `select("*")` — mais le lecteur de cours, en liste explicite, a été **découpé
   dans un second lot** (#767) plutôt que de risquer un 500 sur tous les
   `/chapitre/*` pendant la fenêtre.

4. Manual control when needed: `gh workflow run db-migrate-prod.yml` (or the Actions
   tab) with mode `push` / read-only `list` / one-time `repair-all`.

## Quand la chaîne semble morte : trois pannes qui ne se soignent pas pareil

Une PR qui ne merge pas a trois causes très différentes, et **le mauvais diagnostic coûte plus
cher que l'attente**. La question qui les sépare tient en une commande :

```bash
gh api "repos/MBeji/yahia-quest-arena/actions/runs?branch=<branche>&per_page=5" \
  --jq '.workflow_runs[] | "\(.created_at) \(.name) \(.event) \(.status)"'
```

1. **Les runs ne sont pas créés du tout** → l'événement n'est pas arrivé. C'est la panne du
   2026-08-23 (le PAT d'`auto-pr.yml`) et celle du 2026-08-26 (livraison d'événements retardée
   chez GitHub, jusqu'à **22 minutes** entre un push et le run qu'il déclenche). Dans le second
   cas, **tout arrive, dans l'ordre, avec du retard** : il n'y a rien à faire qu'attendre.
2. **Les runs sont créés mais restent `queued`** → aucun runner ne les prend. C'est une panne de
   capacité GitHub, pas du dépôt : un `workflow_dispatch` est resté une heure en `queued` le
   2026-08-26 pendant que les crons s'arrêtaient. Rien à réparer ici non plus.
3. **Les runs tournent et échouent** → là seulement, c'est le diff. Lire le log.

⛔ **Dispatcher les checks requis ne débloque PAS une PR.** C'est le réflexe naturel dans les cas
1 et 2, et il ne marche pas — mesuré sur #885 le 2026-08-26. `ci.yml` et `migration-gate.yml`
dispatchés sur la branche rendent bien trois check-runs **verts sur le SHA de tête** (l'API
`commits/<sha>/check-runs` les montre), et la PR reste `BLOCKED` : le **rollup de la PR** ne
contient que les check-runs issus d'un vrai événement `pull_request`.

```
avant l'événement natif : CodeQL, Vercel                       -> BLOCKED
après (22 min plus tard) : + verify, Migration order/presence  -> merge automatique
```

`CodeQL` fait exception et apparaît quand même : son check vient de l'app **code-scanning**, pas
de la suite Actions. La dispatch reste donc utile pour **savoir** si le code passe — jamais pour
faire merger.

⚠️ Et **ne pas fermer/rouvrir la PR** pour forcer un événement : ça désarme l'auto-merge, et
l'événement `reopened` subira le même retard que les autres.

## Vercel : 100 déploiements par jour, et la production en fait partie

Le projet est sur le plan gratuit de Vercel : **100 déploiements créés par 24 heures, tous
environnements confondus**. Passé ce plafond, Vercel refuse tout — aperçus ET production — avec
le statut de commit « Deployment rate limited — retry in 24 hours ». Les PR continuent de
fusionner (ce statut n'est pas un contrôle requis), les migrations continuent de s'appliquer à la
base, mais **le code ne part plus en production** : la prod reste figée sur le dernier
déploiement réussi.

Vécu le 2026-11-12 : onze sessions en parallèle ont épuisé le plafond en une heure. Chaque push
créait un aperçu, chaque fusion sur `main` remettait à jour toutes les PR armées (un aperçu de
plus par PR), et le dépôt était relié à **deux** projets Vercel (`na9ranal3ab`, qui sert la
production, et `yahia-quest-arena`) — chaque événement comptait double. Le second projet, sans
domaine propre ni variables, a été supprimé par le propriétaire le 2026-11-13 : le dépôt n'est
plus relié qu'à `na9ranal3ab`.

Ce qui en découle :

- **Les branches d'agents ne créent plus d'aperçu** (`vercel.json`, `git.deploymentEnabled` :
  `claude/**`, `codex/**`, `copilot/**`, `dependabot/**`, `wip/**`, `draft/**`, `rescue/**`).
  Personne ne les ouvrait : une PR fusionne en cinq minutes, et la CI ne teste jamais un aperçu
  Vercel. `main` n'est dans aucune règle, donc déploie toujours ; une branche `humain/**` garde
  son aperçu. Il reste un déploiement par fusion : ~100 fusions par jour.
- **Constater avant de croire** : `vercel-diagnose.yml` (dispatch, lecture seule) imprime le
  dernier déploiement `READY` de production et son commit. « Fusionné » ne veut pas dire « en
  ligne ».
- **Pendant un gel du déploiement, une migration ne doit rien changer que le code en ligne
  appelle** : la base avance, le code non. Objets neufs seulement ; toute modification d'une
  fonction, d'un droit ou d'une table existante attend la reprise.
- Lever le plafond (plan payant) est un geste du propriétaire. Ne pas relier le dépôt à un
  second projet Vercel : chaque fusion y compterait de nouveau double.

## When the chain ships something broken (rollback)

The same automation that makes shipping free makes an outage self-perpetuating: a rollback
performed on Vercel is undone by the next PR that merges itself. So the recovery path is
**freeze first, then roll back** — both driven by `rollback-prod.yml`, with the full decision
tree, the database caveat and the drill in
[prod-rollback-runbook.md](./prod-rollback-runbook.md).

- **`checkpoint-tag.yml`** — once per ISO week, as soon as a green nightly ends (a Monday
  18:43 UTC cron is only the safety net), tags the newest commit on `main` that has
  BOTH a green `verify` and a green nightly (E2E + pgTAP) **on that exact commit**, as
  `checkpoint/YYYY-Www`. The tip of `main` only ever proves `verify`; the suites that catch a
  dead browser or an unappliable migration run at night. No qualifying commit ⇒ **no tag** and a
  `checkpoint-missing` issue. Selection logic: `scripts/release/pick-checkpoint.mjs` (unit-tested).
- **`rollback-prod.yml`** — manual dispatch, modes `rollback` / `freeze-only` / `unfreeze`. Sets
  `MERGE_FREEZE`, disarms armed PRs, re-promotes the previous (or a named) Vercel production
  deployment, re-checks that prod answers, and opens a `prod-incident` issue carrying the rest
  of the checklist. Needs `VERCEL_TOKEN` / `VERCEL_PROJECT_ID` / `VERCEL_ORG_ID`; without them
  it fails with the dashboard instructions rather than half-acting.

> **Rolling the code back never rolls the schema back.** Migrations are forward-only and
> `db-migrate-prod.yml` has already applied them. Additive ones are safe under older code by
> construction (that's why DoD §7 orders them that way); a destructive one needs the
> pre-migration dump artifact. Runbook, § « L'axe base de données ».

## Authenticated E2E

⚠️ **Aucune suite Playwright n'est un check de PR.** `e2e.yml` comme `e2e-auth.yml` n'ont que
`workflow_call` et `workflow_dispatch` : elles tournent dans le **nightly**, jamais sur une PR —
ce qui fait du nightly le seul filet du navigateur, et d'un nightly annulé une nuit aveugle.

Les quatre secrets ci-dessous, qui pointent le projet Supabase **TEST dédié** et jamais la
production, sont **posés depuis le 2026-06-08** ; cette section les liste pour qui reconstruit
le dépôt, plus comme une action en attente :

- `TEST_SUPABASE_URL`
- `TEST_SUPABASE_ANON_KEY`
- `TEST_SUPABASE_SERVICE_ROLE_KEY`
- `E2E_USER_PASSWORD`

Until they are set, `e2e-auth.yml` skips green (it never blocks). Full details and the
anti-prod guard are documented in `e2e/README.md`.

_Observability: the **`/api/health` probe** is live (200 ok / 503 degraded, checks the database,
served **before** the bot guard so a monitor is never 403'd). **Since 2026-12-02 the monitor is
`uptime-watch.yml`, in this repo**: every 5 minutes, four rounds 60 s apart, three layers
(`/api/health`, the rendered home page, `/matiere/arabic-2eme` with at least one chapter link);
two failed rounds in a row open an issue `prod-down` that mentions the owner, and it closes itself
on recovery. Why it replaced the external **UptimeRobot** monitor declared here as "verified
2026-07-27": on 2026-12-02 the owner's mailbox held **no UptimeRobot alert ever** — only the
account confirmation e-mail — not even for that morning's outage (finding R1-P0-02). A monitor
that detects without notifying is invisible on its own dashboard; this one is proven by an
exercise against a simulated target (`workflow_dispatch` → `base_url`, label `exercice-sonde`).
What remains is client-side: a browser crash leaves every server probe green (the 2026-07-01
outage); `client-errors-watch.yml` covers part of it. See `docs/mode-run.md` and the rollback
runbook, § « Détection ». The DB-integration test job is already live — it is the `pgTAP / pgTAP suite`
check above._
