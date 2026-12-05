/**
 * Refuse une NOUVELLE migration qui prendrait un verrou lourd sur une table chaude sans le dire.
 *
 * POURQUOI (panne du 2026-12-02, 11:10 → 11:22 UTC — docs/stabilisation-2026-12/
 * fiabilite-connexion.md § 5). Un `ALTER TABLE` sur `exercises`, tenu le temps d'une transaction,
 * a mis l'API en 503 : il prend un verrou ACCESS EXCLUSIVE, et le rechargement du cache de schéma
 * de PostgREST — que tout DDL déclenche — attend derrière. Le correctif (#1389) a fermé CE cas dans
 * le SQL de contenu. Rien ne gardait l'autre chemin qui écrit du DDL en production : les
 * migrations, appliquées à chaque merge sur `main`, en plein trafic, sans `lock_timeout`.
 *
 * CE QUE LE CONTRÔLE EXIGE d'une migration qui touche une table chaude :
 *   - DDL bloquant (`ALTER TABLE`, `CREATE INDEX` sans `CONCURRENTLY`, `TRUNCATE`, `LOCK TABLE`)
 *     → la migration pose `SET [LOCAL] lock_timeout` : si le verrou ne vient pas, elle ÉCHOUE vite
 *     au lieu de faire attendre tout le monde derrière elle ;
 *   - écriture de toute la table (`UPDATE` / `DELETE` sans `WHERE`) et `REFRESH MATERIALIZED VIEW`
 *     sans `CONCURRENTLY` → un délai de verrou n'y change rien, il faut une dérogation ÉCRITE.
 *   - Dans tous les cas, `-- lock-ok: <raison>` (dix caractères au moins) vaut dérogation : la
 *     raison est lue par le relecteur, c'est elle la garde.
 *
 * QUELLES MIGRATIONS. Celles dont l'horodatage suit `RULE_SINCE` : la règle vaut pour l'avenir,
 * les ~400 migrations déjà appliquées ne se réécrivent pas. Pas de `git diff` — le checkout de CI
 * est en profondeur 1, la base n'y est pas, et un contrôle qui saute en silence est un vert qui ne
 * prouve rien.
 *
 *   node scripts/db/check-migration-locks.mjs        (npm run db:check-locks, dans `verify`)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** La règle s'applique aux migrations horodatées APRÈS cet instant (son introduction). */
export const RULE_SINCE = "20261205000000";

/**
 * Les tables lues ou écrites par chaque page : un verrou lourd dessus se voit tout de suite.
 * Liste fermée, à dessein — une table froide n'a pas à payer la cérémonie.
 */
export const HOT_TABLES = [
  "profiles",
  "themes",
  "grades",
  "parcours",
  "subjects",
  "chapters",
  "exercises",
  "questions",
  "attempts",
];

const MIN_WAIVER_REASON = 10;
const HOT = `(?:public\\.)?"?(${HOT_TABLES.join("|")})"?\\b`;

/** Le SQL sans commentaires ni littéraux : un `ALTER` cité dans un texte n'est pas un `ALTER`. */
export function stripSql(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/'(?:[^']|'')*'/g, "''");
}

/** La raison d'une dérogation `-- lock-ok: <raison>`, ou null si elle manque ou est trop courte. */
export function waiverOf(sql) {
  const reason = /^\s*--\s*lock-ok\s*:\s*(.+)$/im.exec(sql)?.[1]?.trim() ?? "";
  return reason.length >= MIN_WAIVER_REASON ? reason : null;
}

export function setsLockTimeout(sql) {
  return /\bset\s+(?:local\s+)?lock_timeout\b/i.test(stripSql(sql));
}

/**
 * Les opérations à risque d'une migration. `kind` : "ddl" (un `lock_timeout` suffit) ou
 * "rewrite" (seule une dérogation écrite l'excuse).
 *
 * @returns {Array<{ kind: "ddl" | "rewrite", what: string, table: string }>}
 */
export function findLockRisks(sql) {
  const risks = [];
  for (const raw of stripSql(sql).split(";")) {
    const statement = raw.replace(/\s+/g, " ").trim();
    if (!statement) continue;
    let m;
    if ((m = new RegExp(`\\balter table (?:if exists )?(?:only )?${HOT}`, "i").exec(statement))) {
      risks.push({ kind: "ddl", what: "ALTER TABLE", table: m[1].toLowerCase() });
    }
    if (
      /\bcreate (?:unique )?index\b/i.test(statement) &&
      !/\bconcurrently\b/i.test(statement) &&
      (m = new RegExp(`\\bon (?:only )?${HOT}`, "i").exec(statement))
    ) {
      risks.push({
        kind: "ddl",
        what: "CREATE INDEX sans CONCURRENTLY",
        table: m[1].toLowerCase(),
      });
    }
    if ((m = new RegExp(`\\btruncate (?:table )?(?:only )?${HOT}`, "i").exec(statement))) {
      risks.push({ kind: "ddl", what: "TRUNCATE", table: m[1].toLowerCase() });
    }
    if ((m = new RegExp(`\\block table (?:only )?${HOT}`, "i").exec(statement))) {
      risks.push({ kind: "ddl", what: "LOCK TABLE", table: m[1].toLowerCase() });
    }
    if (
      !/\bwhere\b/i.test(statement) &&
      (m =
        new RegExp(`\\bupdate (?:only )?${HOT} (?:as \\w+ )?set\\b`, "i").exec(statement) ??
        new RegExp(`\\bdelete from (?:only )?${HOT}`, "i").exec(statement))
    ) {
      risks.push({ kind: "rewrite", what: "UPDATE/DELETE sans WHERE", table: m[1].toLowerCase() });
    }
    if (/\brefresh materialized view\b/i.test(statement) && !/\bconcurrently\b/i.test(statement)) {
      risks.push({
        kind: "rewrite",
        what: "REFRESH MATERIALIZED VIEW sans CONCURRENTLY",
        table: "*",
      });
    }
  }
  return risks;
}

/**
 * Les manquements d'une migration : ses risques que ni un `lock_timeout` ni une dérogation
 * n'excusent. Vide = la migration passe.
 */
export function lockViolations(sql) {
  const risks = findLockRisks(sql);
  if (risks.length === 0 || waiverOf(sql)) return [];
  return setsLockTimeout(sql) ? risks.filter((risk) => risk.kind === "rewrite") : risks;
}

/** La migration est-elle soumise à la règle ? (horodatage à 14 chiffres, après `RULE_SINCE`) */
export function isSubjectToRule(file, since = RULE_SINCE) {
  const version = /^(\d{14})_/.exec(file.split("/").pop() ?? "")?.[1];
  return version !== undefined && version > since;
}

const MIGRATIONS_DIR = "supabase/migrations";

function main() {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql") && isSubjectToRule(file))
    .sort();
  let failed = 0;
  for (const file of files) {
    const violations = lockViolations(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    for (const v of violations) {
      failed += 1;
      const remedy =
        v.kind === "ddl"
          ? "pose `SET LOCAL lock_timeout = '5s';` en tête de migration"
          : "écris la dérogation `-- lock-ok: <raison>`";
      console.error(
        `::error file=${MIGRATIONS_DIR}/${file}::${v.what} sur ${v.table} : verrou lourd sur une ` +
          `table chaude, appliqué en plein trafic (panne du 2026-12-02). ${remedy} — ou, pour un ` +
          `cas voulu, \`-- lock-ok: <raison>\`. Voir scripts/db/check-migration-locks.mjs.`,
      );
    }
  }
  if (failed > 0) process.exit(1);
  console.log(
    `[migration-locks] OK — ${files.length} migration(s) après ${RULE_SINCE}, aucun verrou lourd non déclaré.`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
