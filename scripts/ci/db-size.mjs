#!/usr/bin/env node
/**
 * La DÉCISION de la garde « la base approche-t-elle du plafond de l'offre gratuite ? »
 * (`db-size-watch.yml`, 2026-12-29).
 *
 * CE QUI SE COMPTE. Le plafond est de 500 Mo. La documentation de Supabase se contredit sur ce
 * qu'il couvre : `billing-on-supabase` écrit « 500 MB per project », `database-size` écrit que le
 * quota s'évalue PAR ORGANISATION, en sommant tous les projets, sur la moyenne quotidienne du mois.
 * La garde retient la lecture stricte : la somme de PROD et de TEST. Les projets en pause
 * n'accumulent pas d'usage et n'y entrent pas.
 *
 * L'UNITÉ. La mesure est en Mio (1 048 576 octets, ce que rend `pg_size_pretty`). Si Supabase compte
 * en Mo décimaux, 400 Mio font 419 Mo : le seuil reste sous le plafond dans les deux cas.
 *
 * Ce module ne fait que ce qui se teste sans réseau (même partage que `migration-lag.mjs`) : le
 * workflow lit les deux bases (lecture seule) et écrit deux fichiers, ce module décide.
 *
 * ⚠️ LE SENS DE L'ERREUR : une taille illisible ou nulle LÈVE — la garde devient rouge, elle ne
 * conclut jamais « sous le seuil » d'une base qu'elle n'a pas lue.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { normalizeDbUrl } from "../shared/db-url.mjs";

export const QUOTA_MB = 500;
/** Seuil nominal ; toute autre valeur est un exercice (issue titrée [EXERCICE]). */
export const NOMINAL_THRESHOLD_MB = 400;

const MB = 1024 * 1024;

/**
 * Lit la sortie de `psql -qtA` : une ligne `total|<octets>`, puis des lignes
 * `table|<nom>|<octets>`, la plus grosse d'abord.
 */
export function parseSizes(text, base) {
  let bytes = NaN;
  const tables = [];
  for (const line of String(text).split(/\r?\n/)) {
    const [kind, a, b] = line.trim().split("|");
    if (kind === "total") bytes = Number(a);
    else if (kind === "table" && a && Number(b) > 0) tables.push({ name: a, mb: Number(b) / MB });
  }
  if (!Number.isFinite(bytes) || bytes <= 0) throw new Error(`taille illisible pour ${base}`);
  return { base, mb: bytes / MB, tables };
}

export function decide(bases, thresholdMb) {
  const totalMb = bases.reduce((sum, b) => sum + b.mb, 0);
  return { totalMb, over: totalMb >= thresholdMb };
}

export function isExercise(thresholdMb) {
  return Number(thresholdMb) !== NOMINAL_THRESHOLD_MB;
}

const mo = (n) => `${Math.round(n)} Mo`;

export function issueTitle(totalMb, exercise) {
  const p = exercise ? "[EXERCICE] " : "";
  return `${p}🗄️ Bases Supabase : ${mo(totalMb)} sur ${QUOTA_MB}`;
}

export function formatIssueBody({ bases, totalMb, thresholdMb, runUrl, exercise }) {
  const lines = [];
  if (exercise) {
    lines.push(
      `> **Exercice** — seuil ${thresholdMb} Mo au lieu de ${NOMINAL_THRESHOLD_MB}. Rien n'est à faire ; ` +
        "cette issue se referme à la main.",
      "",
    );
  }
  lines.push(
    `Les bases PROD et TEST occupent ensemble **${mo(totalMb)}**, pour un seuil d'alerte de ` +
      `${thresholdMb} Mo et un plafond de ${QUOTA_MB} Mo (offre gratuite).`,
    "",
    "| Base | Taille | Plus grosses tables |",
    "| --- | --- | --- |",
    ...bases.map(
      (b) =>
        `| ${b.base} | ${mo(b.mb)} | ${b.tables.map((t) => `\`${t.name}\` ${mo(t.mb)}`).join(", ") || "—"} |`,
    ),
    "",
    "**Au-delà de 500 Mo**, Supabase prévient, laisse un délai, puis peut bloquer les requêtes (402). " +
      "Il juge sur la moyenne du mois : réduire la base ne lève pas le blocage le jour même.",
    "",
    "**Geste** : 1. comparer la taille de chaque table à ses données réelles " +
      "(`sum(pg_column_size(t.*))`) — l'écart est de l'espace vide, rendu par `VACUUM FULL` sur une table " +
      "que l'application ne lit pas, réutilisé tout seul par les publications sur une table de contenu ; " +
      "2. si c'est du contenu réel, présenter au propriétaire le choix de l'offre payante " +
      "(`docs/mode-run.md` § 5).",
    "",
    `Constaté par ${runUrl || "un run de db-size-watch"}. L'issue se referme seule sous le seuil.`,
  );
  return lines.join("\n");
}

export function parseArgs(argv) {
  const o = { thresholdMb: NOMINAL_THRESHOLD_MB };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === "--prod") ((o.prod = v), i++);
    else if (k === "--test") ((o.test = v), i++);
    else if (k === "--threshold-mb") ((o.thresholdMb = Number(v)), i++);
    else if (k === "--out") ((o.out = v), i++);
    else if (k === "--run-url") ((o.runUrl = v), i++);
    else if (k === "--print-url") ((o.printUrl = v), i++);
    else throw new Error(`argument inconnu : ${k}`);
  }
  if (!Number.isFinite(o.thresholdMb) || o.thresholdMb <= 0)
    throw new Error("--threshold-mb invalide");
  return o;
}

/**
 * `--print-url VAR` rend l'adresse de connexion de `$VAR` sous une forme que `psql` accepte (un mot de
 * passe brut avec `#` ou `@` la casse) — à capter dans une variable, jamais à afficher.
 * Sinon : lit les deux relevés, écrit le corps de l'issue, et rend `over=…` puis `total=…`.
 */
function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.printUrl) {
    process.stdout.write(normalizeDbUrl(process.env[o.printUrl] ?? ""));
    return;
  }
  const bases = [
    parseSizes(readFileSync(o.prod, "utf8"), "PROD"),
    parseSizes(readFileSync(o.test, "utf8"), "TEST"),
  ];
  const { totalMb, over } = decide(bases, o.thresholdMb);
  const exercise = isExercise(o.thresholdMb);
  if (o.out) {
    writeFileSync(
      o.out,
      `${issueTitle(totalMb, exercise)}\n${formatIssueBody({ bases, totalMb, thresholdMb: o.thresholdMb, runUrl: o.runUrl, exercise })}\n`,
    );
  }
  console.log(`over=${over}`);
  console.log(`exercice=${exercise}`);
  console.log(`total=${Math.round(totalMb)}`);
  console.log(`detail=${bases.map((b) => `${b.base} ${mo(b.mb)}`).join(" + ")}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main();
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exit(1);
  }
}
