#!/usr/bin/env node
// Claude Code PreToolUse hook (Bash + outils MCP GitHub) — les interdits de PRODUCTION d'AGENTS.md
// § Execution policy, tenus par du code.
//
// POURQUOI. Les règles `deny` de harness/policy.json se comparent au DÉBUT de la commande : elles
// arrêtent `gh workflow run db-migrate-prod.yml`, pas `gh api -X POST …/db-migrate-prod.yml/
// dispatches` — or c'est la seule forme qui marche en session cloud, où `gh` n'a que REST. Pareil
// pour `npx --yes supabase db push` et pour l'outil MCP de dispatch, qui reçoit le nom du workflow
// en paramètre. Ici la commande est DÉCOUPÉE, donc un texte qui cite un interdit (message de
// commit, corps de PR, `grep`) ne déclenche rien : seul le programme réellement lancé compte.
//
// Ce que ça ne couvre pas : une session ouverte sur PLUSIEURS dépôts ne lance pas les hooks de
// projet, et une commande peut toujours être cachée dans un script. La règle écrite reste donc la
// règle ; ce hook rattrape la distraction, pas la malveillance.
//
// Bloquer = stderr + code 2. Tout le reste, erreur de lecture comprise, laisse passer (code 0).
import { pathToFileURL } from "node:url";

const PROD_WORKFLOW = /^(db-migrate-prod|release)(\.ya?ml)?$/;
const PROD_DISPATCH_PATH = /\/workflows\/(db-migrate-prod|release)\.ya?ml\/dispatches\b/;

/** Ce qui précède le vrai programme : `sudo`, `npx --yes`, `timeout 60`, `VAR=x`… */
const WRAPPERS = new Set([
  "sudo",
  "env",
  "time",
  "timeout",
  "nohup",
  "command",
  "exec",
  "npx",
  "bunx",
  "pnpx",
  "xargs",
]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash"]);

/**
 * Découpe une ligne de shell en commandes simples (tableaux de mots). Les corps de heredoc
 * sautent — c'est du texte —, les guillemets se résolvent, et `;`, `&&`, `|`, `(`, `$(` ou un
 * retour à la ligne ouvrent une nouvelle commande. Ce n'est pas un shell : assez pour savoir
 * QUEL programme est lancé.
 */
export function simpleCommands(source) {
  const text = String(source ?? "").replace(
    /<<-?\s*(["']?)([A-Za-z_]\w*)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\n|$)/g,
    "$3",
  );
  const commands = [];
  let words = [];
  let word = null;
  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) commands.push(words);
    words = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      word = (word ?? "") + text.slice(i + 1, end < 0 ? undefined : end);
      i = end < 0 ? text.length : end;
    } else if (c === '"') {
      word ??= "";
      for (i += 1; i < text.length && text[i] !== '"'; i += 1) {
        if (text[i] === "\\" && i + 1 < text.length) i += 1;
        word += text[i];
      }
    } else if (c === "\\") {
      i += 1;
      if (text[i] !== "\n") word = (word ?? "") + (text[i] ?? "");
    } else if (c === " " || c === "\t") {
      endWord();
    } else if (/[;&|\n()`]/.test(c)) {
      endCommand();
    } else if (c === "$" && text[i + 1] === "(") {
      endCommand();
    } else {
      word = (word ?? "") + c;
    }
  }
  endCommand();
  return commands;
}

/** Le programme et ses arguments, une fois retirés affectations, enveloppes et leurs options. */
export function program(words) {
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    if (/^\w+=/.test(w)) i += 1;
    else if (WRAPPERS.has(w.split("/").at(-1))) {
      i += 1;
      while (i < words.length && (/^-/.test(words[i]) || /^\d+[smh]?$/.test(words[i]))) i += 1;
    } else break;
  }
  return { name: (words[i] ?? "").split("/").at(-1), args: words.slice(i + 1) };
}

const positional = (args) => args.filter((a) => !a.startsWith("-"));

/** L'interdit que cette commande enfreint, ou `null`. */
export function forbiddenCommand(source, depth = 0) {
  for (const words of simpleCommands(source)) {
    const { name, args } = program(words);
    const plain = positional(args);

    if (SHELLS.has(name) && depth < 3) {
      const inline = args.findIndex((a) => /^-[a-z]*c$/.test(a));
      const nested = inline >= 0 ? forbiddenCommand(args[inline + 1], depth + 1) : null;
      if (nested) return nested;
    }
    if (/^supabase(@.*)?$/.test(name)) {
      const db = plain.indexOf("db");
      const verb = db >= 0 ? plain[db + 1] : null;
      if (verb === "push" || verb === "reset") {
        return `\`supabase db ${verb}\` — la prod ne migre qu'au merge, par db-migrate-prod.yml (DoD §7)`;
      }
    }
    if (name === "node" && plain.some((a) => /(^|\/)scripts\/db\/push-prod\.mjs$/.test(a))) {
      return "`push-prod.mjs` écrit le schéma de PRODUCTION — la prod ne migre qu'au merge (DoD §7)";
    }
    if (name === "gh") {
      // `-R o/r` peut se glisser n'importe où : on cherche le couple, pas la position.
      const after = (noun, verb) => {
        const at = plain.findIndex((w, i) => w === noun && verb.test(plain[i + 1] ?? ""));
        return at < 0 ? null : plain.slice(at + 2);
      };
      if (after("secret", /^(delete|remove)$/)) {
        return "`gh secret delete` — supprimer un secret est une panne sans diff à relire";
      }
      const launched = after("workflow", /^run$/)?.find((w) => PROD_WORKFLOW.test(w));
      if (launched) return `dispatcher \`${launched}\` — il ne tourne qu'au merge sur \`main\``;
      if (plain.includes("api")) {
        const target = args.find((a) => PROD_DISPATCH_PATH.test(a) && !/\s/.test(a));
        if (target) {
          return `dispatcher \`${PROD_DISPATCH_PATH.exec(target)[1]}.yml\` par l'API — il ne tourne qu'au merge sur \`main\``;
        }
        const deletes = args.some(
          (a, i) =>
            /^(-X|--method=?)?DELETE$/i.test(a) &&
            (a.length > 6 || /^(-X|--method)$/.test(args[i - 1])),
        );
        if (deletes && args.some((a) => /\/(actions|dependabot|codespaces)\/secrets\//.test(a))) {
          return "supprimer un secret par l'API — c'est une panne sans diff à relire";
        }
      }
    }
    if (name === "curl" && args.some((a) => PROD_DISPATCH_PATH.test(a) && !/\s/.test(a))) {
      return "dispatcher un workflow de production par l'API — il ne tourne qu'au merge sur `main`";
    }
  }
  return null;
}

/** Même question pour un outil MCP GitHub : le nom du workflow est un paramètre. */
export function forbiddenToolCall(toolName, input) {
  if (!/^mcp__.*github/i.test(toolName ?? "")) return null;
  for (const key of ["workflow_id", "workflowId", "workflow", "workflow_file"]) {
    const value = String(input?.[key] ?? "")
      .split("/")
      .at(-1);
    // Relire un workflow est permis ; seul le lancer ne l'est pas.
    const runs = /dispatch|trigger|run_workflow/i.test(`${toolName} ${input?.method ?? ""}`);
    if (runs && PROD_WORKFLOW.test(value)) {
      return `dispatcher \`${value}\` — il ne tourne qu'au merge sur \`main\``;
    }
  }
  return null;
}

async function main() {
  let raw = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) raw += chunk;
  let payload;
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    return 0;
  }
  const why =
    payload.tool_name === "Bash"
      ? forbiddenCommand(payload.tool_input?.command)
      : forbiddenToolCall(payload.tool_name, payload.tool_input);
  if (!why) return 0;
  process.stderr.write(
    `✗ Interdit en session : ${why}.\n` +
      "Règle : AGENTS.md § Execution policy du dépôt moteur. Ne pas contourner par une autre " +
      "forme de la même commande — le dire au propriétaire si le besoin est réel.\n",
  );
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code),
    () => process.exit(0),
  );
}
