/**
 * Helpers behind `npm run content:manuel:split` and `content:manuel:join` — how a textbook PDF
 * too big for the Google Drive connector still travels through it, in byte pieces.
 *
 * The two limits, measured on 2026-12-24 against the project's Drive folder:
 *   - DOWN: the connector refuses to download a file over 10 MiB ("over Google's 10 MB limit for
 *     downloads through this connector") — 10 125 717 bytes came down, 10 583 890 did not;
 *   - UP: one call carries 10 MB in all, base64 included, which "leaves room for about 7.5 MB of
 *     files" — 7 400 000 bytes went up, 9 000 000 did not.
 * A piece must fit both, hence `PART_BYTES`.
 *
 * Why raw bytes and not page ranges: `cat` rebuilds the SAME file, proven by its sha256, so the
 * page numbers a transcription registry cites stay the real ones; it needs no PDF library; a
 * piece never grows because a font is shared by every page; and it is the convention the
 * national-exam archives already follow on that Drive (`<name>.pdf.part01`…).
 *
 * Why a manifest: the connector saves a download under an opaque local name, so neither the
 * order nor the identity of a piece can be read from its file name once it is on disk. The
 * manifest carries the sha256 of every piece and of the whole; `join` recognises the pieces by
 * CONTENT, in whatever order they are handed over.
 *
 * Kept free of `node:` imports: the hashing and the file I/O live in
 * `scripts/content/manuel-parts.ts`; what is here is arithmetic and validation.
 */

/** The largest piece that fits one upload call AND one download call of the connector. */
export const PART_BYTES = 7_000_000;

/** Two digits in the suffix (`.part01` … `.part99`) — 693 MB at `PART_BYTES`. */
export const MAX_PARTS = 99;

/**
 * The file name of a manuel as the CNP corpus registry spells it (`225432P00.pdf`) — the same
 * charset as a book code, so a name can only ever designate a file inside the folder it is
 * written to.
 */
const SOURCE_FILE_RE = /^[A-Za-z0-9_-]+\.pdf$/;

const SHA256_RE = /^[0-9a-f]{64}$/;

export function isSourceFileName(name: string): boolean {
  return SOURCE_FILE_RE.test(name);
}

/** `225432P00.pdf`, 2 → `225432P00.pdf.part02`. */
export function partFileName(sourceFile: string, index: number): string {
  return `${sourceFile}.part${String(index).padStart(2, "0")}`;
}

/** `225432P00.pdf` → `225432P00.pdf.parts.json`. */
export function manifestFileName(sourceFile: string): string {
  return `${sourceFile}.parts.json`;
}

export type PartPlan = { index: number; offset: number; bytes: number };

/**
 * Where each piece starts and how long it is — `null` when the size is not a positive integer
 * or would need more pieces than the two-digit suffix can number.
 */
export function planParts(totalBytes: number, partBytes = PART_BYTES): PartPlan[] | null {
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 1) return null;
  if (!Number.isSafeInteger(partBytes) || partBytes < 1) return null;
  const count = Math.ceil(totalBytes / partBytes);
  if (count > MAX_PARTS) return null;
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    offset: i * partBytes,
    bytes: Math.min(partBytes, totalBytes - i * partBytes),
  }));
}

export type FileDigest = { file: string; bytes: number; sha256: string };

/** What `split` writes next to the pieces, and what `join` trusts to rebuild the source. */
export type PartsManifest = { schema: 1; source: FileDigest; parts: FileDigest[] };

function isDigest(value: unknown): value is FileDigest {
  if (typeof value !== "object" || value === null) return false;
  const { file, bytes, sha256 } = value as Record<string, unknown>;
  return (
    typeof file === "string" &&
    typeof bytes === "number" &&
    Number.isSafeInteger(bytes) &&
    bytes > 0 &&
    typeof sha256 === "string" &&
    SHA256_RE.test(sha256)
  );
}

/**
 * Reads a manifest, or returns `null` for anything that is not one: other JSON, a piece, a
 * manifest whose pieces are not named `<source>.partNN` in order, or whose sizes do not add up
 * to the source's. A manifest that passes describes exactly one way to rebuild exactly one file.
 */
export function parseManifest(text: string): PartsManifest | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const { schema, source, parts } = raw as Record<string, unknown>;
  if (schema !== 1 || !isDigest(source) || !isSourceFileName(source.file)) return null;
  if (!Array.isArray(parts) || parts.length < 1 || parts.length > MAX_PARTS) return null;
  const digests: FileDigest[] = [];
  let sum = 0;
  for (const [i, part] of parts.entries()) {
    if (!isDigest(part) || part.file !== partFileName(source.file, i + 1)) return null;
    digests.push(part);
    sum += part.bytes;
  }
  if (sum !== source.bytes) return null;
  return { schema: 1, source, parts: digests };
}

/** A file on disk, identified by what it contains — its name says nothing. */
export type HashedFile = { path: string; sha256: string };

export type PartsOrder =
  { ok: true; paths: string[] } | { ok: false; missing: string[]; unknown: string[] };

/**
 * Puts the files handed over in the manifest's order, by content. `missing` names the pieces no
 * file matches (not downloaded, or corrupted on the way); `unknown` lists the files that are no
 * piece of this manuel. The same piece downloaded twice is not an error.
 */
export function orderParts(manifest: PartsManifest, files: HashedFile[]): PartsOrder {
  const bySha = new Map<string, string>();
  for (const { path, sha256 } of files) if (!bySha.has(sha256)) bySha.set(sha256, path);
  const wanted = new Set(manifest.parts.map((part) => part.sha256));
  const unknown = files.filter(({ sha256 }) => !wanted.has(sha256)).map(({ path }) => path);
  const paths: string[] = [];
  const missing: string[] = [];
  for (const part of manifest.parts) {
    const path = bySha.get(part.sha256);
    if (path === undefined) missing.push(part.file);
    else paths.push(path);
  }
  if (missing.length > 0 || unknown.length > 0) return { ok: false, missing, unknown };
  return { ok: true, paths };
}
