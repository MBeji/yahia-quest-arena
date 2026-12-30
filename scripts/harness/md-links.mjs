/**
 * Liens morts des `.md` d'un dépôt — le contrôle 12 de `harness:check`.
 *
 * Pourquoi : la séparation du moteur et du corpus avait laissé 92 liens relatifs
 * morts au corpus, sans qu'aucun gate ne le dise (réparés le 2026-12-30).
 *
 * Deux formes jugées, sans aucun réseau :
 *   • un lien relatif doit désigner un fichier ou un dossier DU dépôt — sortir de sa
 *     racine est mort aussi, même si un clone voisin le résout sur ce poste-ci ;
 *   • une URL `github.com/<ce dépôt>/(blob|tree)/main/…` doit désigner un chemin présent.
 * Les URL vers un AUTRE dépôt et les ancres `#…` ne sont pas jugées. Le code (blocs
 * et `en ligne`) et les commentaires HTML sont ignorés.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

export const ENGINE_REPO = "MBeji/yahia-quest-arena";
export const CORPUS_REPO = "MBeji/yahia-quest-content";

const blank = (s) => s.replace(/[^\n]/g, " ");

/** Efface blocs de code, code en ligne et commentaires — les numéros de ligne restent. */
export function stripNonProse(markdown) {
  let fence = null;
  const prose = markdown.split("\n").map((line) => {
    // Une clôture peut vivre dans une citation (`>`) ou sous une puce.
    const mark = /^[\s>]*(?:(?:[-*+]|\d+\.)\s+)?(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (mark && mark[1].startsWith(fence) && mark[2].trim() === "") fence = null;
      return "";
    }
    if (mark && !(mark[1].startsWith("`") && mark[2].includes("`"))) {
      fence = mark[1];
      return "";
    }
    return line;
  });
  return (
    prose
      .join("\n")
      // Un code en ligne ne traverse pas une ligne vide.
      .replace(/(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[^])*?(?<!`)\1(?!`)/g, blank)
      .replace(/<!--[^]*?-->/g, blank)
  );
}

// `](cible)` et `](<cible>)`, titre optionnel ; une cible peut porter des parenthèses appariées.
const INLINE_RE =
  /\]\([ \t]*(?:<([^<>\n]*)>|((?:[^()\s]|\((?:[^()\s]|\([^()\s]*\))*\))+))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)/g;
// `[nom]: cible` — pas les notes `[^1]:`, ni une phrase qui commence par un crochet.
const REFERENCE_RE =
  /^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(?:<([^<>\n]*)>|(\S+))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*$/gm;
const AUTOLINK_RE = /<(https?:\/\/[^<>\s]+)>/g;

/** Toutes les cibles de lien d'un document, avec leur ligne. */
export function extractLinkTargets(markdown) {
  const prose = stripNonProse(markdown);
  return [INLINE_RE, REFERENCE_RE, AUTOLINK_RE].flatMap((re) =>
    [...prose.matchAll(re)].map((m) => ({
      target: m[1] ?? m[2],
      line: prose.slice(0, m.index).split("\n").length,
    })),
  );
}

const decode = (path) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

/** Les `.md` suivis par git ; hors dépôt git (les tests), tous ceux du dossier. */
function markdownFiles(root) {
  try {
    // `-z` : sans lui git met entre guillemets les chemins non ASCII, qui échapperaient au contrôle.
    return execFileSync("git", ["-C", root, "ls-files", "-z", "--", "*.md"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    })
      .split("\0")
      .filter((f) => f && existsSync(join(root, f)));
  } catch {
    return readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".md"))
      .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join("/"))
      .filter((f) => !/(^|\/)(node_modules|\.git)\//.test(f));
  }
}

/**
 * Rend un message par lien mort. `ignore` : préfixes de chemins dont on ne lit pas
 * les documents (ils restent des cibles valides).
 */
export function findDeadMarkdownLinks(root, { repo, ignore = [] }) {
  const base = resolve(root);
  const self = new RegExp(
    `^https?://github\\.com/${repo}/(?:blob|tree)/main(?:/([^?#]*))?(?:[?#]|$)`,
    "i",
  );
  const inside = (abs) => (abs === base || abs.startsWith(base + sep)) && existsSync(abs);
  const problems = [];

  for (const file of markdownFiles(base)) {
    if (ignore.some((prefix) => file.startsWith(prefix))) continue;
    for (const { target, line } of extractLinkTargets(readFileSync(join(base, file), "utf8"))) {
      let path;
      let from = dirname(join(base, file));
      const url = self.exec(target);
      if (url) {
        path = url[1] ?? "";
        from = base;
      } else if (/^([a-z][a-z0-9+.-]+:|\/\/|#)/i.test(target)) {
        continue;
      } else {
        path = target.split(/[?#]/)[0];
        // `/x` se lit depuis la racine du dépôt, comme GitHub le rend.
        if (path.startsWith("/")) from = base;
      }
      if (!inside(resolve(from, `./${decode(path)}`))) {
        problems.push(`${file}:${line}: lien mort → ${target}`);
      }
    }
  }
  return problems;
}
