/**
 * Apply Supabase migrations to the PRODUCTION database — the ONLY sanctioned way
 * to run prod migrations. Mirrors scripts/e2e/setup-test-db.mjs but targets prod
 * and carries the INVERSE safety guard (must be prod, never test).
 *
 * Driven by .github/workflows/db-migrate-prod.yml (auto on merge to `main` when
 * supabase/migrations/** change, or manual dispatch). NEVER run prod migrations
 * by hand — author the migration, let the workflow apply it. See AGENTS.md §7.
 *
 * Needs PROD_SUPABASE_DB_URL (the prod Postgres URI — the same secret that
 * the private repo's db-backup.yml uses). Modes:
 *   --mode push          (default) apply pending migrations  (`supabase db push`)
 *   --mode list          read-only diff local vs remote      (`supabase migration list`)
 *   --mode repair-all    one-time bootstrap: record every local migration as
 *                        already-applied WITHOUT running it — adopts a DB whose
 *                        history table is out of sync after manual SQL-editor applies.
 *   --mode repair-revert --versions "<v> …"  targeted reconciliation: mark the
 *                        given remote-only PHANTOM version(s) as `reverted` in the
 *                        history table (bookkeeping only — runs NO down-SQL, touches
 *                        no data), then `db push` the genuinely-pending migrations.
 *                        Fixes the "remote has a version with no local file" abort
 *                        left behind when an already-applied migration file is later
 *                        removed/renamed on main (it jams every later migration).
 */
import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { normalizeDbUrl } from "../shared/db-url.mjs";
import { PROD_SUPABASE_REF } from "../shared/prod-targets.mjs";

/**
 * The prod project ref the URL MUST contain. This is the ONE tool that requires
 * production; it reads the same constant every other guard refuses, so the two
 * directions can never disagree about which project is prod.
 */
export const PROD_REF = PROD_SUPABASE_REF;
/** The TEST project ref the URL must NEVER contain. */
export const TEST_REF = "pqegdnwdtbjtplcthxyp";

/**
 * Fail closed unless the URL unambiguously targets PRODUCTION: present, carries
 * the prod ref, and does not carry the test ref. Returns the url on success;
 * throws otherwise. Pure + exported so it is unit-tested.
 */
export function assertProdDbUrl(url) {
  if (!url) {
    throw new Error("PROD_SUPABASE_DB_URL is empty — set the prod Postgres URI secret.");
  }
  if (url.includes(TEST_REF)) {
    throw new Error(`Refusing to run: the URL targets the TEST project (${TEST_REF}), not prod.`);
  }
  if (!url.includes(PROD_REF)) {
    throw new Error(
      `Refusing to run: the URL does not contain the known prod ref (${PROD_REF}). ` +
        `Aborting to avoid touching the wrong database.`,
    );
  }
  return url;
}

/**
 * Plafond d'attente de verrou pour chaque connexion de la CLI à la prod (chantier de
 * stabilisation, R1b, 2026-12-06). La panne du 2026-12-02 : une écriture qui attend un verrou
 * `ACCESS EXCLUSIVE` met en file TOUTES les lectures derrière elle, et l'API rend des 503.
 * Avec ce plafond, une migration qui ne peut pas prendre son verrou en 10 s échoue proprement
 * (sa transaction est annulée, la réconciliation horaire la rejoue) au lieu de bloquer la prod.
 * Même valeur que l'application du contenu (privé#975).
 */
export const LOCK_TIMEOUT = "10s";

/**
 * Ajoute `options=-c lock_timeout=…` à l'URL : paramètre de démarrage Postgres, honoré par
 * pgx (la CLI Supabase, `db push`) comme par libpq. Prouvé le 2026-12-06 sur un Postgres local
 * avec la CLI de la prod (2.109.1) : verrou tenu par une autre session → `db push` échoue en
 * ~10 s sur « canceling statement due to lock timeout » au lieu d'attendre. Pure, testée.
 *
 * ⚠️ Le pooler de Supabase (Supavisor), par lequel passe l'URL de la prod, NE transmet PAS ce
 * paramètre de démarrage (premier vrai run du pré-vol, 2026-12-06 : `lock_timeout = 0`). En
 * prod, le plafond vient du défaut du rôle de connexion, posé par `db-migrate-prod.yml`
 * (« Plafond de verrou — défaut du rôle de migration ») et vérifié par son pré-vol. L'option
 * reste ici : elle vaut pour une connexion directe et ne coûte rien à travers le pooler.
 */
export function withLockTimeout(url, timeout = LOCK_TIMEOUT) {
  const option = `options=${encodeURIComponent(`-c lock_timeout=${timeout}`)}`;
  return `${url}${url.includes("?") ? "&" : "?"}${option}`;
}

/** All distinct 14-digit migration versions present locally, ascending. */
export function localMigrationVersions(migrationsDir) {
  const versions = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => f.match(/^(\d{14})_/)?.[1])
    .filter((v) => Boolean(v));
  return [...new Set(versions)].sort();
}

function main() {
  const modeArg = process.argv.indexOf("--mode");
  const mode = modeArg !== -1 ? process.argv[modeArg + 1] : "push";
  const url = withLockTimeout(assertProdDbUrl(normalizeDbUrl(process.env.PROD_SUPABASE_DB_URL)));

  // The user's global npm registry may be a mirror lacking the Supabase CLI
  // binary; force the public registry just for the CLI fetch (see e2e/README.md).
  const env = { ...process.env, npm_config_registry: "https://registry.npmjs.org" };
  // Prefer a CLI already on PATH (CI installs it via supabase/setup-cli); fall
  // back to npx for local runs without a global install.
  const cli = (() => {
    try {
      execSync("supabase --version", { stdio: "ignore" });
      return "supabase";
    } catch {
      return "npx --yes supabase";
    }
  })();
  const run = (cmd) => execSync(cmd, { stdio: "inherit", env });

  if (mode === "list") {
    console.log("[db] PROD migration status (read-only):");
    run(`${cli} migration list --db-url "${url}"`);
    return;
  }

  if (mode === "repair-all") {
    const migrationsDir = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "..",
      "..",
      "supabase",
      "migrations",
    );
    const versions = localMigrationVersions(migrationsDir);
    if (versions.length === 0) throw new Error(`No migrations found under ${migrationsDir}`);
    console.log(
      `[db] BOOTSTRAP: marking ${versions.length} local migration(s) as already-applied on PROD ` +
        `(no SQL executed)…`,
    );
    run(`${cli} migration repair --status applied ${versions.join(" ")} --db-url "${url}"`);
    console.log("[db] Done. Re-run with `--mode list` to confirm 0 pending.");
    return;
  }

  if (mode === "repair-revert") {
    const vArg = process.argv.indexOf("--versions");
    const raw = vArg !== -1 ? process.argv[vArg + 1] : process.env.REPAIR_VERSIONS || "";
    const versions = raw.split(/[\s,]+/).filter(Boolean);
    if (versions.length === 0) {
      throw new Error(
        'repair-revert needs --versions "<14-digit> …" (the remote-only phantom version(s)).',
      );
    }
    const bad = versions.filter((v) => !/^\d{14}$/.test(v));
    if (bad.length) {
      throw new Error(`Invalid version(s) ${bad.join(", ")} — each must be a 14-digit timestamp.`);
    }
    console.log(
      `[db] REPAIR: marking ${versions.length} remote-only phantom migration(s) as reverted on ` +
        `PROD (bookkeeping only, NO SQL run): ${versions.join(" ")}`,
    );
    run(`${cli} migration repair --status reverted ${versions.join(" ")} --db-url "${url}"`);
    console.log("[db] Phantom cleared. Applying genuinely-pending migrations via `db push`…");
    run(`${cli} db push --db-url "${url}"`);
    console.log("[db] PROD history reconciled and up to date.");
    return;
  }

  if (mode !== "push") {
    throw new Error(
      `Unknown --mode "${mode}" (expected push | list | repair-all | repair-revert).`,
    );
  }

  console.log("[db] Applying PENDING migrations to PRODUCTION via `supabase db push`…");
  run(`${cli} db push --db-url "${url}"`);
  console.log("[db] PROD database is up to date.");
}

// Run only when executed directly (`node scripts/db/push-prod.mjs`), never on
// import — the unit test imports the pure helpers above and must not trigger a
// real run / process.exit inside the test worker.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (err) {
    console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
