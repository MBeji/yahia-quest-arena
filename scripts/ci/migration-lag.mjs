#!/usr/bin/env node
/**
 * La DÉCISION de la garde « migration fusionnée sur `main` mais non appliquée en production »
 * (chantier de stabilisation, R1e, 2026-12-11) — `migration-lag-watch.yml`.
 *
 * POURQUOI LA RÉCONCILIATION HORAIRE NE SUFFIT PAS. `db-migrate-prod.yml` rattrape, à chaque
 * créneau planifié, les migrations qu'un merge par automerge (push par `GITHUB_TOKEN`, donc
 * aucun événement `push`) n'a pas déclenchées. Mais elle ne compare que deux nombres :
 * `max(version locale) > max(version appliquée)`. Deux trous :
 *   1. une migration fusionnée qui n'est PAS la plus récente — anti-datée, ou fusionnée après
 *      une autre plus jeune (le cas #97 : une migration mal horodatée a bloqué `db push` deux
 *      semaines) — laisse `max` égal des deux côtés : la réconciliation écrit « prod à jour »
 *      et n'ouvre rien. Si ce merge vient d'automerge, aucun run `push` n'a eu lieu non plus :
 *      personne ne la verra jamais ;
 *   2. le cron « horaire » est livré ~2,7 fois par jour (82 runs en 30 jours, trou maximal
 *      26,5 h, mesuré le 2026-12-11) : « horaire » n'est pas une promesse.
 * Cette garde compare des ENSEMBLES : toute version présente sur `main` et absente de
 * `supabase_migrations.schema_migrations` depuis plus de N heures est un retard.
 *
 * Ce module ne fait que ce qui se teste sans réseau (même partage que `guard-watch.mjs`) : le
 * workflow lit la base (lecture seule) et l'API GitHub, écrit deux fichiers, et ce module décide.
 *
 * ⚠️ LE SENS DE L'ERREUR : une date de merge illisible compte comme ANCIENNE — la garde se
 * trompe en criant, jamais en se taisant.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Seuil nominal ; toute autre valeur est un exercice (issue titrée [EXERCICE]). */
export const NOMINAL_MAX_AGE_HOURS = 2;

const VERSION = /^(\d{14})_.+\.sql$/;

/** Versions des fichiers de migration (noms de fichiers, chemins acceptés). */
export function localVersions(files) {
  const out = new Map();
  for (const f of files) {
    const name = String(f).split("/").pop();
    const m = VERSION.exec(name ?? "");
    if (m) out.set(m[1], name);
  }
  return out;
}

/** Versions appliquées, une par ligne (sortie de `psql -tA`). */
export function remoteVersions(text) {
  return new Set(
    String(text)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^\d{14}$/.test(l)),
  );
}

/** Fichiers présents sur `main` dont la version n'est pas appliquée, triés par version. */
export function unapplied(local, remote) {
  return [...local.entries()]
    .filter(([v]) => !remote.has(v))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([version, file]) => ({ version, file }));
}

/**
 * Classe chaque migration non appliquée : `overdue` si fusionnée depuis plus de `maxAgeHours`
 * (ou date inconnue), sinon `young` (l'application automatique a encore le temps de passer).
 */
export function classify(pending, mergedAt, now, maxAgeHours) {
  const overdue = [];
  const young = [];
  for (const p of pending) {
    const iso = mergedAt[p.file] ?? mergedAt[p.version];
    const t = iso ? Date.parse(iso) : NaN;
    const ageH = Number.isNaN(t) ? null : (now.getTime() - t) / 3_600_000;
    const item = { ...p, mergedAt: Number.isNaN(t) ? null : new Date(t).toISOString(), ageH };
    if (ageH === null || ageH > maxAgeHours) overdue.push(item);
    else young.push(item);
  }
  return { overdue, young };
}

export function isExercise(maxAgeHours, simulate = false) {
  return simulate || Number(maxAgeHours) !== NOMINAL_MAX_AGE_HOURS;
}

const fmtAge = (h) => (h === null ? "date de merge illisible" : `${h.toFixed(1)} h`);

export function issueTitle(overdue, exercise) {
  const p = exercise ? "[EXERCICE] " : "";
  return `${p}🚨 Migration(s) fusionnée(s) non appliquée(s) en production : ${overdue.length}`;
}

export function formatIssueBody({ overdue, young, maxAgeHours, runUrl, exercise, simulated }) {
  const lines = [];
  if (exercise) {
    lines.push(
      `> **Exercice** — seuil ${maxAgeHours} h${simulated ? `, absence simulée de \`${simulated}\` dans la base` : ""}. ` +
        "Rien n'est en retard pour de vrai ; cette issue se referme à la main.",
      "",
    );
  }
  lines.push(
    `Ces migrations sont sur \`main\` depuis plus de **${maxAgeHours} h** et absentes de ` +
      "`supabase_migrations.schema_migrations` en production :",
    "",
    "| Version | Fichier | Sur `main` depuis |",
    "| --- | --- | --- |",
    ...overdue.map((o) => `| \`${o.version}\` | \`${o.file}\` | ${fmtAge(o.ageH)} |`),
    "",
  );
  if (young.length) {
    lines.push(
      `(${young.length} autre(s), plus jeune(s) que le seuil, laissée(s) à l'application automatique.)`,
      "",
    );
  }
  lines.push(
    "**Pourquoi la réconciliation de `db-migrate-prod` ne l'a pas fait** : elle ne compare que la " +
      "version la plus récente des deux côtés — une migration anti-datée, ou fusionnée derrière une " +
      "plus jeune, lui reste invisible ; et son cron n'est livré que deux à trois fois par jour.",
    "",
    "**Geste** : lire le dernier run de `db-migrate-prod` (mode `list` en lecture seule) ; si la " +
      "migration est anti-datée, la ré-horodater dans une PR pour qu'elle trie après la dernière " +
      "appliquée (AGENTS.md § 7). Jamais de `supabase db push` à la main.",
    "",
    `Constaté par ${runUrl || "un run de migration-lag-watch"}.`,
  );
  return lines.join("\n");
}

export function parseArgs(argv) {
  const o = { maxAgeHours: NOMINAL_MAX_AGE_HOURS, simulate: "" };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === "--migrations-dir") ((o.dir = v), i++);
    else if (k === "--remote") ((o.remote = v), i++);
    else if (k === "--merged") ((o.merged = v), i++);
    else if (k === "--max-age-hours") ((o.maxAgeHours = Number(v)), i++);
    else if (k === "--simulate-missing") ((o.simulate = v ?? ""), i++);
    else if (k === "--out") ((o.out = v), i++);
    else if (k === "--pending-out") ((o.pendingOut = v), i++);
    else if (k === "--run-url") ((o.runUrl = v), i++);
    else throw new Error(`argument inconnu : ${k}`);
  }
  if (!Number.isFinite(o.maxAgeHours) || o.maxAgeHours < 0)
    throw new Error("--max-age-hours invalide");
  return o;
}

/**
 * Deux temps, parce que la date de merge se lit par l'API (réseau) et seulement pour les
 * migrations en attente : `--pending-out` écrit la liste à dater ; `--merged` + `--out`
 * décident et écrivent le corps de l'issue. Sortie standard : le nombre de retards.
 * `--simulate-missing latest` (exercice) retire de la base lue la version locale la plus
 * récente : la garde la voit alors en retard, sans qu'aucune base ne soit touchée.
 */
async function main() {
  const { readdirSync } = await import("node:fs");
  const o = parseArgs(process.argv.slice(2));
  const local = localVersions(readdirSync(o.dir ?? "supabase/migrations"));
  const remote = remoteVersions(readFileSync(o.remote, "utf8"));
  let simulated = "";
  if (o.simulate) {
    simulated = o.simulate === "latest" ? [...local.keys()].sort().pop() : o.simulate;
    remote.delete(simulated);
  }
  const pending = unapplied(local, remote);
  if (o.pendingOut) {
    writeFileSync(
      o.pendingOut,
      pending.map((p) => p.file).join("\n") + (pending.length ? "\n" : ""),
    );
  }
  if (!o.merged) {
    console.log(pending.length);
    return;
  }
  const mergedAt = JSON.parse(readFileSync(o.merged, "utf8"));
  const { overdue, young } = classify(pending, mergedAt, new Date(), o.maxAgeHours);
  const exercise = isExercise(o.maxAgeHours, Boolean(o.simulate));
  if (o.out) {
    writeFileSync(
      o.out,
      `${issueTitle(overdue, exercise)}\n${formatIssueBody({ overdue, young, maxAgeHours: o.maxAgeHours, runUrl: o.runUrl, exercise, simulated })}\n`,
    );
  }
  console.log(overdue.length);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exit(1);
  });
}
