/**
 * Découpe un manuel trop gros pour le connecteur Google Drive en morceaux d'octets, et le
 * recolle à l'identique — le connecteur refuse de télécharger un fichier de plus de 10 Mio et
 * ne porte qu'environ 7,5 Mo par envoi (mesures du 2026-12-24, src/shared/content/manuel-parts.ts).
 *
 *   npm run content:manuel:split -- <scratch de la session>/225432P00.pdf
 *       → <scratch>/decoupes/225432P00.pdf.part01, .part02 et 225432P00.pdf.parts.json,
 *         avec pour chacun la référence de fichier à passer au connecteur
 *   npm run content:manuel:join -- <manifeste et morceaux téléchargés, dans n'importe quel ordre>
 *       → ~/.cache/yqa-manuels/225432P00.pdf, vérifié par son empreinte
 *
 * ⚠️ Découper dans le scratch de la session : le connecteur n'envoie par référence qu'un fichier
 * de ce dossier-là — un morceau rangé sous ~/.cache est refusé (mesuré le 2026-12-24).
 *
 * Trois propriétés :
 *   1. le recollage rend le MÊME fichier — taille et sha256 du manifeste, vérifiés avant que le
 *      PDF prenne son nom ; un morceau manquant, abîmé ou étranger se nomme et rien n'est écrit ;
 *   2. un morceau se reconnaît à son CONTENU, jamais à son nom : le connecteur range un
 *      téléchargement sous un nom opaque, on lui passe donc les chemins tels qu'il les donne ;
 *   3. rien n'entre dans git et rien n'est écrasé — mêmes dossiers privés (0700) que
 *      content:manuel:fetch, écriture exclusive.
 *
 * Code de sortie : 0 fait ; 1 usage ou fichier d'entrée refusé ; 2 le recollage ne peut pas être
 * prouvé (morceau manquant, étranger, ou PDF déjà présent et différent).
 */
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { argv, exit, stderr, stdout } from "node:process";
import { pathToFileURL } from "node:url";
import { looksLikePdf } from "../../src/shared/content/manuel-fetch.ts";
import {
  type FileDigest,
  type PartsManifest,
  PART_BYTES,
  isSourceFileName,
  manifestFileName,
  orderParts,
  parseManifest,
  partFileName,
  planParts,
} from "../../src/shared/content/manuel-parts.ts";
import { defaultOutDir } from "./fetch-manuel.ts";

/** Un manifeste de 99 morceaux pèse ~14 Ko : au-delà, un fichier est un morceau. */
const MANIFEST_MAX_BYTES = 64 * 1024;
const CHUNK_BYTES = 1024 * 1024;

type Failure = { ok: false; code: 1 | 2; message: string };

export type SplitResult = { ok: true; manifest: PartsManifest; files: FileDigest[] } | Failure;

export type JoinResult =
  { ok: true; file: string; bytes: number; parts: number; already: boolean } | Failure;

/** Lit exactement `length` octets à `position` — `readSync` peut en rendre moins d'un coup. */
function readExactly(fd: number, buffer: Buffer, length: number, position: number): void {
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buffer, done, length - done, position + done);
    if (n === 0) throw new Error("fin de fichier inattendue");
    done += n;
  }
}

/**
 * Ouvre en lecture, ou `null`. On ouvre d'abord et on interroge le descripteur ensuite : tester un
 * chemin puis l'ouvrir laisserait le fichier changer entre les deux.
 */
function openForRead(file: string): number | null {
  try {
    return openSync(file, "r");
  } catch {
    return null;
  }
}

/** Taille et empreinte d'un fichier, lues en flux : un manuel fait jusqu'à 60 Mo. */
export function hashFile(file: string): { bytes: number; sha256: string } {
  const hash = createHash("sha256");
  const buffer = Buffer.alloc(CHUNK_BYTES);
  const fd = openSync(file, "r");
  let bytes = 0;
  try {
    for (;;) {
      const n = readSync(fd, buffer, 0, CHUNK_BYTES, bytes);
      if (n === 0) break;
      hash.update(buffer.subarray(0, n));
      bytes += n;
    }
  } finally {
    closeSync(fd);
  }
  return { bytes, sha256: hash.digest("hex") };
}

/**
 * Découpe `file` en morceaux de `partBytes` octets au plus dans `outDir`, et écrit le manifeste.
 * Refuse ce qui n'est pas un PDF nommé comme au registre, et ne remplace jamais un morceau déjà
 * écrit ; une découpe interrompue ne laisse rien derrière elle.
 */
export function splitManuel(file: string, outDir: string, partBytes = PART_BYTES): SplitResult {
  const name = basename(file);
  if (!isSourceFileName(name)) {
    return {
      ok: false,
      code: 1,
      message: `« ${name} » n'est pas un nom de manuel — attendu <code><tome>.pdf (225432P00.pdf)`,
    };
  }
  const fd = openForRead(file);
  if (fd === null) return { ok: false, code: 1, message: `${file} est introuvable` };

  const written: string[] = [];
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) return { ok: false, code: 1, message: `${file} est introuvable` };
    const plan = planParts(stat.size, partBytes);
    if (!plan) {
      return { ok: false, code: 1, message: `${file} est vide ou demanderait plus de 99 morceaux` };
    }
    const targets = [
      ...plan.map((part) => join(outDir, partFileName(name, part.index))),
      join(outDir, manifestFileName(name)),
    ];
    const taken = targets.find((target) => existsSync(target));
    if (taken) {
      return {
        ok: false,
        code: 1,
        message: `${taken} existe déjà — manuel déjà découpé ; supprimer ses morceaux ou passer un autre --out`,
      };
    }
    const whole = createHash("sha256");
    const buffer = Buffer.alloc(plan[0].bytes);
    const parts: FileDigest[] = [];
    const head = Buffer.alloc(8);
    if (!looksLikePdf(head.subarray(0, readSync(fd, head, 0, 8, 0)))) {
      return {
        ok: false,
        code: 1,
        message: `${file} n'est pas un PDF — page d'erreur ou téléchargement tronqué ?`,
      };
    }
    mkdirSync(outDir, { recursive: true, mode: 0o700 });
    for (const part of plan) {
      readExactly(fd, buffer, part.bytes, part.offset);
      const bytes = buffer.subarray(0, part.bytes);
      const target = join(outDir, partFileName(name, part.index));
      writeFileSync(target, bytes, { flag: "wx" });
      written.push(target);
      whole.update(bytes);
      parts.push({
        file: basename(target),
        bytes: part.bytes,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      });
    }
    const source: FileDigest = {
      file: name,
      bytes: parts.reduce((sum, part) => sum + part.bytes, 0),
      sha256: whole.digest("hex"),
    };
    const manifest: PartsManifest = { schema: 1, source, parts };
    const manifestFile = join(outDir, manifestFileName(name));
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    written.push(manifestFile);
    const files = [...parts, { file: basename(manifestFile), ...hashFile(manifestFile) }];
    return { ok: true, manifest, files };
  } catch (error) {
    for (const target of written) rmSync(target, { force: true });
    return { ok: false, code: 1, message: `découpe interrompue : ${String(error)}` };
  } finally {
    closeSync(fd);
  }
}

/** Le manifeste parmi les fichiers passés — reconnu à son contenu, comme les morceaux. */
function findManifest(paths: string[]): { manifest: PartsManifest; path: string }[] {
  const found: { manifest: PartsManifest; path: string }[] = [];
  for (const path of paths) {
    const fd = openSync(path, "r");
    try {
      if (fstatSync(fd).size > MANIFEST_MAX_BYTES) continue;
      const manifest = parseManifest(readFileSync(fd, "utf8"));
      if (manifest) found.push({ manifest, path });
    } finally {
      closeSync(fd);
    }
  }
  return found;
}

/**
 * Recolle les morceaux passés (avec leur manifeste, dans n'importe quel ordre et sous n'importe
 * quel nom) en `outDir/<manuel>.pdf`. Le PDF ne prend son nom qu'une fois sa taille et son
 * empreinte égales à celles du manifeste ; un PDF déjà présent et identique compte comme fait.
 */
export function joinManuel(paths: string[], outDir: string): JoinResult {
  const absent = paths.find((path) => !existsSync(path) || !statSync(path).isFile());
  if (absent) return { ok: false, code: 1, message: `${absent} est introuvable` };

  const manifests = findManifest(paths);
  const sources = new Set(manifests.map(({ manifest }) => manifest.source.sha256));
  if (sources.size === 0) {
    return {
      ok: false,
      code: 2,
      message:
        "aucun manifeste parmi ces fichiers — télécharger aussi <manuel>.pdf.parts.json, il dit l'ordre et les empreintes",
    };
  }
  if (sources.size > 1) {
    return {
      ok: false,
      code: 2,
      message: `plusieurs manuels à la fois (${manifests.map(({ manifest }) => manifest.source.file).join(", ")}) — un seul par commande`,
    };
  }
  const { manifest } = manifests[0];
  const manifestPaths = new Set(manifests.map(({ path }) => path));
  const pieces = paths
    .filter((path) => !manifestPaths.has(path))
    .map((path) => ({ path, sha256: hashFile(path).sha256 }));
  const order = orderParts(manifest, pieces);
  if (!order.ok) {
    const lines = [
      ...order.missing.map((file) => `morceau manquant ou abîmé : ${file}`),
      ...order.unknown.map((path) => `fichier étranger à ${manifest.source.file} : ${path}`),
    ];
    return { ok: false, code: 2, message: lines.join("\n") };
  }

  const target = join(outDir, manifest.source.file);
  const result = { ok: true as const, file: target, bytes: manifest.source.bytes };
  if (existsSync(target)) {
    if (hashFile(target).sha256 === manifest.source.sha256) {
      return { ...result, parts: manifest.parts.length, already: true };
    }
    return {
      ok: false,
      code: 2,
      message: `${target} existe déjà et n'est pas ce manuel — le déplacer, ou passer un autre --out`,
    };
  }

  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const partial = `${target}.partial`;
  rmSync(partial, { force: true });
  const out = openSync(partial, "wx");
  try {
    for (const path of order.paths) writeSync(out, readFileSync(path));
  } finally {
    closeSync(out);
  }
  const rebuilt = hashFile(partial);
  if (rebuilt.bytes !== manifest.source.bytes || rebuilt.sha256 !== manifest.source.sha256) {
    rmSync(partial, { force: true });
    return {
      ok: false,
      code: 2,
      message: `le fichier recollé n'a pas l'empreinte de ${manifest.source.file} — manifeste et morceaux ne vont pas ensemble`,
    };
  }
  renameSync(partial, target);
  return { ...result, parts: manifest.parts.length, already: false };
}

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} Mo`;

function readFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function fail(failure: Failure): never {
  for (const line of failure.message.split("\n")) stderr.write(`[manuel] ✗ ${line}\n`);
  exit(failure.code);
}

function main(): void {
  const [command, ...rest] = argv.slice(2);
  const out = readFlag(rest, "--out");
  const paths = rest.filter((arg, i) => !arg.startsWith("--") && rest[i - 1] !== "--out");

  if (command === "split" && paths.length === 1) {
    const file = resolve(paths[0]);
    const outDir = resolve(out ?? join(dirname(file), "decoupes"));
    const result = splitManuel(file, outDir);
    if (!result.ok) fail(result);
    const { source, parts } = result.manifest;
    stdout.write(
      `[manuel] ✓ ${source.file} — ${megabytes(source.bytes)} en ${parts.length} morceau(x) de ` +
        `${megabytes(PART_BYTES)} au plus, dans ${outDir}\n` +
        "[manuel] à envoyer tels quels, un fichier par appel — titre, octets, référence de fichier :\n",
    );
    for (const { file: title, bytes, sha256 } of result.files) {
      stdout.write(`  ${title}  ${bytes}  sha256:${sha256}:${join(outDir, title)}\n`);
    }
    return;
  }

  if (command === "join" && paths.length > 0) {
    const result = joinManuel(
      paths.map((path) => resolve(path)),
      resolve(out ?? defaultOutDir()),
    );
    if (!result.ok) fail(result);
    stdout.write(
      result.already
        ? `[manuel] déjà présent et identique : ${result.file}\n`
        : `[manuel] ✓ ${megabytes(result.bytes)} recollés de ${result.parts} morceau(x), empreinte vérifiée → ${result.file}\n`,
    );
    return;
  }

  stderr.write(
    "usage : npm run content:manuel:split -- <manuel.pdf> [--out <dir>]\n" +
      "        npm run content:manuel:join -- <manifeste et morceaux…> [--out <dir>]\n",
  );
  exit(1);
}

if (argv[1] && pathToFileURL(argv[1]).href === import.meta.url) main();
