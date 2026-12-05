/**
 * LE SQL DE CONTENU NE PREND AUCUN VERROU LOURD — le balayage partagé par les tests des builders.
 *
 * Panne du 2026-12-02 (11:10 → 11:22 UTC) : chaque fichier de sujet faisait un `DROP` puis `ADD
 * CONSTRAINT` sur `exercises`, tenu le temps de sa transaction. #1389 a mis CET `ALTER` sous une
 * garde ; son test ne regardait que le premier `ALTER` du premier bloc. Rien n'empêchait le
 * prochain DDL — un index, une colonne, un `TRUNCATE` « pour repartir propre » — d'entrer ailleurs
 * dans le SQL émis, ni dans les trois autres builders.
 *
 * Ce balayage lit TOUT le SQL émis. Le contenu s'applique en plein trafic : il n'a droit qu'à des
 * écritures de lignes (`INSERT … ON CONFLICT`, `UPDATE`, `DELETE`).
 */

/** Le seul DDL toléré : la contrainte de mode, sous sa garde « seulement si elle diffère ». */
const GUARDED_MODE_CHECK = /DO \$\$\nBEGIN\n {2}IF NOT EXISTS \([\s\S]*?\n {2}END IF;\nEND \$\$;/;

const FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ["ALTER", /\balter\s+(table|index|type|function|policy|sequence|view|materialized)\b/i],
  [
    "CREATE",
    /\bcreate\s+(or\s+replace\s+)?(unique\s+)?(table|index|type|function|policy|trigger|view|materialized|extension|schema)\b/i,
  ],
  [
    "DROP",
    /\bdrop\s+(table|index|type|function|policy|trigger|view|materialized|constraint|column)\b/i,
  ],
  ["TRUNCATE", /\btruncate\b/i],
  ["LOCK TABLE", /\block\s+table\b/i],
  ["REFRESH MATERIALIZED VIEW", /\brefresh\s+materialized\b/i],
  ["DISABLE/ENABLE TRIGGER", /\b(disable|enable)\s+trigger\b/i],
  ["VACUUM", /\bvacuum\b/i],
  ["NOTIFY", /\b(notify\s+\w|pg_notify\s*\()/i],
  ["GRANT/REVOKE", /\b(grant|revoke)\s+\w+[\w\s,]*\bon\b/i],
];

function stripCommentsAndLiterals(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/'(?:[^']|'')*'/g, "''");
}

/**
 * Les instructions à verrou lourd trouvées dans un SQL de contenu. Vide = rien à signaler.
 *
 * `allowGuardedModeCheck` : le SQL d'un SUJET porte le bloc gardé de la contrainte de mode, retiré
 * avant le balayage — à condition que son `ALTER` soit bien APRÈS la garde. Les autres builders
 * n'ont droit à aucun DDL du tout.
 */
export function heavyLockStatements(
  sql: string,
  { allowGuardedModeCheck = false }: { allowGuardedModeCheck?: boolean } = {},
): string[] {
  let scanned = sql;
  if (allowGuardedModeCheck) {
    const block = GUARDED_MODE_CHECK.exec(sql)?.[0];
    if (block && block.includes("exercises_mode_check")) scanned = sql.replace(block, "");
  }
  const code = stripCommentsAndLiterals(scanned);
  return FORBIDDEN.filter(([, pattern]) => pattern.test(code)).map(([name]) => name);
}
