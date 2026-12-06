# Backup & restore runbook

> Why this exists: production runs on **Supabase Free, which has NO managed backups**. Until the
> paid tier takes over (see "Tier handoff"), the scheduled workflow `db-backup.yml` **of the
> private repo `MBeji/yahia-quest-content`** is the only safety net.
> Owner: Mohamed. Decided in go-live chantier 04 (S1 §7).
>
> ⚠️ **Since 2026-12-02 no plain dump is ever published by this repo** (finding R1-P0-01,
> stabilisation chantier). This repo is **public**: any signed-in GitHub account can download its
> Actions artifacts. Until that day `db-backup.yml` lived here and published the prod dump
> (`public` + `auth`) in clear, 14 days of retention — this runbook still called it a "private
> artifact". Now: the nightly backup runs in the private repo; the pre-migration dump of
> `db-migrate-prod.yml` is **encrypted** (`.dump.gpg`); `harness:check`
> (`findPlainDumpUpload`) fails on any job that uploads a `pg_dump` without encrypting it.

## What is covered — and what is not

| Covered (in every dump)                                                           | NOT covered                                                                        |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `public` schema — all app data (profiles, content, attempts, entitlements, shop…) | Supabase **Storage files** (none used today — revisit if file uploads ship)        |
| `auth` schema — accounts, identities (so users keep their logins)                 | Vercel env vars & platform config (re-create from `docs/environment-variables.md`) |
|                                                                                   | Code & migrations (that's git)                                                     |

Format: `pg_dump -Fc` (custom, compressed). Postgres server is **17.x** → always restore with
client tools ≥ 17.

## RPO / RTO

- **RPO ≈ 24 h** (about one dump a day, see below), **26 h guaranteed visible**: past 26 h without a
  successful backup a guard turns red and opens an issue. Acceptable for the free beta; first paid
  users → tier handoff.
- **RTO ≈ 1 h** (new Supabase project + restore + env swap), assuming the runbook below.

## Routine operation

- **Scheduled** (private repo `MBeji/yahia-quest-content`, `db-backup.yml`): a slot **every 4 h**
  (`17 */4 * * *` UTC). Each slot first checks the age of the last successful prod backup (the
  newest unexpired `db-prod-*` artifact — it is only uploaded after the restore drill passed) and
  **skips if it is under 20 h**; otherwise it dumps **prod** → artifact `db-prod-<stamp>`
  (retention 14 days, visible to collaborators only), **then restores it** into a throwaway
  Postgres 17 container and checks the invariants (profiles/subjects/exercises/questions/auth.users
  non-empty + `start_exercise_session` present). Why six slots: GitHub's scheduler is not reliable
  on these repos — the single 02:30 cron started between 03:24 and 19:36 and skipped the night of
  2026-12-03 (39 h without a backup). A lost slot now costs 4 h, not a night, and storage stays at
  about one dump a day.
- **Freshness guard** (same workflow, every run, skips included; and the private `guard-watch`,
  every 6 h — two independent crons): **red** if the last successful prod backup is older than
  **26 h**, plus an issue `sauvegarde-perimee` mentioning the owner, closed automatically once a
  fresh backup exists. Exercise: `gh workflow run db-backup.yml -R MBeji/yahia-quest-content -f
target=aucune -f max_age_hours=0.01` → red + an `[EXERCICE]` issue to close by hand.
  To prove the skip without waiting for the scheduler: `-f comme_planifie=true` (behaves as a
  scheduled slot). Requires `PROD_SUPABASE_DB_URL` there.
- **Manual dump**: `gh workflow run db-backup.yml -R MBeji/yahia-quest-content -f target=prod`
  (or `test`; a prod dump is always restored, `drill` only applies to `test`).
- **Pre-migration dump** (this repo, `db-migrate-prod.yml`, before every apply): artifact
  `prod-pre-migration-<stamp>` holding `…dump.gpg`, AES-256, passphrase = the value of
  `PROD_SUPABASE_DB_URL` (whoever can decrypt already holds the database). Decrypt:
  ```bash
  printf '%s' "$PROD_SUPABASE_DB_URL" | gpg --batch --pinentry-mode loopback \
    --passphrase-fd 0 -d prod-pre-migration-<stamp>.dump.gpg > restore.dump
  ```
  If the DB password is rotated, dumps made before stay readable only with the old URL: keep
  it 14 days.
- **Content apply dump** (private repo, `apply-content.yml`): artifact `prod-pre-content-<stamp>`
  before every content apply — a third restore point, same retention.

## Real restore — scenario A: corrupted/lost data, same project

1. **Stop the bleeding**: pause writes if needed (Vercel → pause deployments is not enough;
   worst case flip the Supabase project to read-only via dashboard, or accept the gap).
2. Download the latest good artifact (private repo → Actions → `db-backup` run → Artifacts;
   or the latest `prod-pre-migration-*` / `prod-pre-content-*` if more recent — decrypt the
   former first, see above).
3. Restore `public` (destructive — replaces app data):
   ```bash
   pg_restore --clean --if-exists --no-owner --schema=public \
     -d "$PROD_SUPABASE_DB_URL" db-prod-<stamp>.dump
   ```
4. `auth` data only if accounts were lost (auth SCHEMA already exists, managed by Supabase —
   restore data, not structure):
   ```bash
   pg_restore --data-only --schema=auth -d "$PROD_SUPABASE_DB_URL" db-prod-<stamp>.dump
   ```
   (If conflicts: truncate `auth.users` cascade first — extreme case, accounts re-imported.)
5. Smoke: login + start a quest + submit (the pgTAP-guarded RPC path), check admin consoles.

## Real restore — scenario B: project gone, rebuild from scratch

1. Create a new Supabase project (region **eu-north-1** to keep Vercel co-location).
2. Apply migrations: `supabase db push --db-url <new-url>` (full schema, RLS, RPCs, grants —
   the source of truth is the repo, NOT the dump's structure).
3. Restore **data only** on top:
   ```bash
   pg_restore --data-only --no-owner --schema=public -d "<new-url>" db-prod-<stamp>.dump
   pg_restore --data-only --schema=auth -d "<new-url>" db-prod-<stamp>.dump
   ```
4. Swap env vars (Vercel + local `.env`): `SUPABASE_URL`, both keys (see
   `docs/environment-variables.md`), **redeploy without build cache** (VITE\_\* are inlined).
5. Update the secrets (`PROD_SUPABASE_DB_URL`) and run a manual drill against the new project.
6. Smoke as in scenario A. Auth emails: re-check SMTP settings (dashboard config is NOT in the dump).

## Tier handoff (palier 2 — first real paying users)

Upgrade Supabase to Pro → managed daily backups (7-day retention) become primary;
this workflow stays as belt-and-suspenders (independent copy, in our hands, 14 days).
PITR only if an RPO < 24 h is ever required (paid add-on — decide on real stakes).

## Secrets required (GitHub → Settings → Secrets → Actions)

| Secret                 | Value                                                        | Status                             |
| ---------------------- | ------------------------------------------------------------ | ---------------------------------- |
| `PROD_SUPABASE_DB_URL` | Supabase prod → Connect → **Session pooler** URI (port 5432) | ✅ set, drill-validated 2026-06-12 |
| `TEST_SUPABASE_DB_URL` | already used by `e2e-auth.yml` self-provisioning             | ✅ set, drill-validated 2026-06-12 |

Pooler URI gotchas (each cost a failed run): the user MUST be `postgres.<project-ref>` (bare
`postgres` → "no tenant identifier"); any special character in the password MUST be
percent-encoded (`*` → `%2A`, `@` → `%40`, …) — or keep a generated alphanumeric password.
A wrong password fails as `password authentication failed for user "postgres"` even when the
tenant suffix is correct (the pooler strips the suffix before auth).
