// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { hashFile, joinManuel, splitManuel } from "../../../../scripts/content/manuel-parts.ts";
import {
  MAX_PARTS,
  PART_BYTES,
  type PartsManifest,
  isSourceFileName,
  manifestFileName,
  orderParts,
  parseManifest,
  partFileName,
  planParts,
} from "../manuel-parts";

const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

/** Un « manuel » de 10 000 octets : la signature PDF, puis du bruit — aucun morceau ne se ressemble. */
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(10_000 - 9)]);

/** Un manifeste à deux morceaux, cohérent, pour les tests de lecture. */
const MANIFEST: PartsManifest = {
  schema: 1,
  source: { file: "225432P00.pdf", bytes: 10, sha256: sha("whole") },
  parts: [
    { file: "225432P00.pdf.part01", bytes: 7, sha256: sha("one") },
    { file: "225432P00.pdf.part02", bytes: 3, sha256: sha("two") },
  ],
};

function inTmp(run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "manuel-parts-"));
  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Découpe PDF en morceaux de 4 096 octets et rend les chemins écrits. */
function splitFixture(dir: string): { source: string; out: string; files: string[] } {
  const source = join(dir, "225432P00.pdf");
  writeFileSync(source, PDF);
  const out = join(dir, "decoupes");
  const result = splitManuel(source, out, 4096);
  if (!result.ok) throw new Error(result.message);
  return { source, out, files: result.files.map(({ file }) => join(out, file)) };
}

/** Ce que fait le connecteur : chaque téléchargement arrive sous un nom opaque. */
function downloadAs(dir: string, files: string[]): string[] {
  return files.map((file, i) => {
    const opaque = join(dir, `mcp-blob-${(files.length - i).toString(36)}-${i}.bin`);
    copyFileSync(file, opaque);
    return opaque;
  });
}

describe("planParts", () => {
  it("couvre le fichier sans trou ni recouvrement, le dernier morceau portant le reste", () => {
    expect(planParts(13_021_937)).toEqual([
      { index: 1, offset: 0, bytes: PART_BYTES },
      { index: 2, offset: PART_BYTES, bytes: 13_021_937 - PART_BYTES },
    ]);
    expect(planParts(8, 4)).toEqual([
      { index: 1, offset: 0, bytes: 4 },
      { index: 2, offset: 4, bytes: 4 },
    ]);
    expect(planParts(3, 4)).toEqual([{ index: 1, offset: 0, bytes: 3 }]);
  });

  it("tient sous les deux limites du connecteur : 7,5 Mo par envoi, 10 Mio par téléchargement", () => {
    expect(PART_BYTES).toBeLessThanOrEqual(7_400_000);
    expect(PART_BYTES).toBeLessThan(10 * 1024 * 1024);
  });

  it("refuse une taille qui n'en est pas une, et ce que deux chiffres ne numérotent plus", () => {
    expect(planParts(0)).toBeNull();
    expect(planParts(-1)).toBeNull();
    expect(planParts(1.5)).toBeNull();
    expect(planParts(Number.NaN)).toBeNull();
    expect(planParts(10, 0)).toBeNull();
    expect(planParts(MAX_PARTS * 4, 4)).toHaveLength(MAX_PARTS);
    expect(planParts(MAX_PARTS * 4 + 1, 4)).toBeNull();
  });
});

describe("noms des morceaux", () => {
  it("dérive le morceau et le manifeste du nom du manuel", () => {
    expect(partFileName("225432P00.pdf", 2)).toBe("225432P00.pdf.part02");
    expect(partFileName("228461P01.pdf", 17)).toBe("228461P01.pdf.part17");
    expect(manifestFileName("225432P00.pdf")).toBe("225432P00.pdf.parts.json");
  });

  it("n'accepte qu'un nom de fichier du registre — rien qui sorte du dossier", () => {
    expect(isSourceFileName("225432P00.pdf")).toBe(true);
    expect(isSourceFileName("../225432P00.pdf")).toBe(false);
    expect(isSourceFileName("sous/225432P00.pdf")).toBe(false);
    expect(isSourceFileName("225432P00.pdf.part01")).toBe(false);
    expect(isSourceFileName("225432P00")).toBe(false);
  });
});

describe("parseManifest", () => {
  const text = (patch: object = {}) => JSON.stringify({ ...MANIFEST, ...patch });

  it("relit ce que split écrit", () => {
    expect(parseManifest(text())).toEqual(MANIFEST);
  });

  it("refuse ce qui n'est pas un manifeste — un morceau, un autre JSON, une autre version", () => {
    expect(parseManifest("%PDF-1.7")).toBeNull();
    expect(parseManifest("null")).toBeNull();
    expect(parseManifest("[]")).toBeNull();
    expect(parseManifest(text({ schema: 2 }))).toBeNull();
    expect(parseManifest(text({ parts: [] }))).toBeNull();
    expect(parseManifest(text({ parts: "aucun" }))).toBeNull();
  });

  it("refuse une source ou un morceau mal décrit", () => {
    const { source, parts } = MANIFEST;
    expect(parseManifest(text({ source: { ...source, file: "../x.pdf" } }))).toBeNull();
    expect(parseManifest(text({ source: { ...source, sha256: "abc" } }))).toBeNull();
    expect(parseManifest(text({ source: { ...source, bytes: 0 } }))).toBeNull();
    expect(parseManifest(text({ source: null }))).toBeNull();
    expect(parseManifest(text({ parts: [parts[0], { ...parts[1], bytes: "3" }] }))).toBeNull();
  });

  it("refuse des morceaux hors d'ordre, mal nommés, ou dont la somme n'est pas la source", () => {
    const [one, two] = MANIFEST.parts;
    expect(parseManifest(text({ parts: [two, one] }))).toBeNull();
    expect(parseManifest(text({ parts: [one, { ...two, file: "autre.pdf.part02" }] }))).toBeNull();
    expect(parseManifest(text({ parts: [one, { ...two, bytes: 4 }] }))).toBeNull();
    expect(parseManifest(text({ parts: [one] }))).toBeNull();
  });
});

describe("orderParts", () => {
  const one = { path: "/dl/zzz.bin", sha256: MANIFEST.parts[0].sha256 };
  const two = { path: "/dl/aaa.bin", sha256: MANIFEST.parts[1].sha256 };

  it("remet les fichiers dans l'ordre du manifeste, par contenu et non par nom", () => {
    expect(orderParts(MANIFEST, [two, one])).toEqual({ ok: true, paths: [one.path, two.path] });
  });

  it("un même morceau téléchargé deux fois n'est pas une erreur", () => {
    const again = { path: "/dl/encore.bin", sha256: one.sha256 };
    expect(orderParts(MANIFEST, [one, two, again])).toEqual({
      ok: true,
      paths: [one.path, two.path],
    });
  });

  it("nomme le morceau manquant et le fichier étranger", () => {
    const stranger = { path: "/dl/autre.bin", sha256: sha("autre") };
    expect(orderParts(MANIFEST, [one, stranger])).toEqual({
      ok: false,
      missing: ["225432P00.pdf.part02"],
      unknown: ["/dl/autre.bin"],
    });
  });
});

describe("splitManuel", () => {
  it("écrit les morceaux et le manifeste dans un dossier privé, sans toucher la source", () => {
    inTmp((dir) => {
      const { out, files } = splitFixture(dir);
      expect(readdirSync(out).sort()).toEqual([
        "225432P00.pdf.part01",
        "225432P00.pdf.part02",
        "225432P00.pdf.part03",
        "225432P00.pdf.parts.json",
      ]);
      expect(statSync(out).mode & 0o777).toBe(0o700);
      expect(files.slice(0, 3).map((file) => statSync(file).size)).toEqual([4096, 4096, 1808]);
      expect(Buffer.concat(files.slice(0, 3).map((file) => readFileSync(file)))).toEqual(PDF);
      expect(readFileSync(join(dir, "225432P00.pdf"))).toEqual(PDF);

      const manifest = parseManifest(readFileSync(files[3], "utf8"));
      expect(manifest?.source).toEqual({ file: "225432P00.pdf", bytes: 10_000, sha256: sha(PDF) });
      expect(manifest?.parts.map(({ sha256 }) => sha256)).toEqual(
        files.slice(0, 3).map((file) => sha(readFileSync(file))),
      );
    });
  });

  it("rend pour chaque fichier à envoyer sa taille et son empreinte, manifeste compris", () => {
    inTmp((dir) => {
      const source = join(dir, "225432P00.pdf");
      writeFileSync(source, PDF);
      const result = splitManuel(source, join(dir, "out"), 4096);
      if (!result.ok) throw new Error(result.message);
      expect(result.files.map(({ file }) => file)).toEqual([
        "225432P00.pdf.part01",
        "225432P00.pdf.part02",
        "225432P00.pdf.part03",
        "225432P00.pdf.parts.json",
      ]);
      for (const { file, bytes, sha256 } of result.files) {
        expect(hashFile(join(dir, "out", file))).toEqual({ bytes, sha256 });
      }
    });
  });

  it("refuse ce qui n'est pas un PDF nommé comme au registre, sans rien écrire", () => {
    inTmp((dir) => {
      const html = join(dir, "225432P00.pdf");
      writeFileSync(html, "<!doctype html><html><body>Sign in</body></html>");
      expect(splitManuel(html, join(dir, "out"))).toMatchObject({ ok: false, code: 1 });
      expect(existsSync(join(dir, "out"))).toBe(false);

      const misnamed = join(dir, "Copie de manuel.pdf");
      writeFileSync(misnamed, PDF);
      expect(splitManuel(misnamed, join(dir, "out"))).toMatchObject({ ok: false, code: 1 });
      expect(splitManuel(join(dir, "999999P00.pdf"), join(dir, "out"))).toMatchObject({
        ok: false,
        message: expect.stringContaining("introuvable"),
      });
      // Un dossier nommé comme un manuel s'ouvre mais n'est pas un fichier : même refus.
      mkdirSync(join(dir, "dossier", "111111P00.pdf"), { recursive: true });
      expect(splitManuel(join(dir, "dossier", "111111P00.pdf"), join(dir, "out"))).toMatchObject({
        ok: false,
        code: 1,
        message: expect.stringContaining("introuvable"),
      });
      writeFileSync(join(dir, "000000P00.pdf"), "");
      expect(splitManuel(join(dir, "000000P00.pdf"), join(dir, "out"))).toMatchObject({
        ok: false,
        message: expect.stringContaining("vide"),
      });
      expect(existsSync(join(dir, "out"))).toBe(false);
    });
  });

  it("ne remplace jamais un morceau déjà écrit", () => {
    inTmp((dir) => {
      const { source, out, files } = splitFixture(dir);
      const before = readFileSync(files[0]);
      expect(splitManuel(source, out, 4096)).toMatchObject({
        ok: false,
        message: expect.stringContaining("existe déjà"),
      });
      expect(readFileSync(files[0])).toEqual(before);
    });
  });
});

describe("joinManuel", () => {
  it("recolle le même fichier à partir de téléchargements aux noms opaques, dans le désordre", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const downloads = downloadAs(dir, files).reverse();
      const cache = join(dir, "cache");
      const result = joinManuel(downloads, cache);
      expect(result).toEqual({
        ok: true,
        file: join(cache, "225432P00.pdf"),
        bytes: 10_000,
        parts: 3,
        already: false,
      });
      expect(readFileSync(join(cache, "225432P00.pdf"))).toEqual(PDF);
      expect(statSync(cache).mode & 0o777).toBe(0o700);
      expect(readdirSync(cache)).toEqual(["225432P00.pdf"]);
    });
  });

  it("un PDF déjà recollé et identique compte comme fait ; différent, il n'est pas remplacé", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const cache = join(dir, "cache");
      expect(joinManuel(files, cache)).toMatchObject({ ok: true, already: false });
      expect(joinManuel(files, cache)).toMatchObject({ ok: true, already: true });

      writeFileSync(join(cache, "225432P00.pdf"), "autre chose");
      expect(joinManuel(files, cache)).toMatchObject({ ok: false, code: 2 });
      expect(readFileSync(join(cache, "225432P00.pdf"), "utf8")).toBe("autre chose");
    });
  });

  it("nomme le morceau manquant ou abîmé et le fichier étranger, et n'écrit rien", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const cache = join(dir, "cache");
      const [one, two, three, manifest] = files;

      const missing = joinManuel([one, three, manifest], cache);
      expect(missing).toMatchObject({ ok: false, code: 2 });
      expect(missing).toMatchObject({ message: expect.stringContaining("225432P00.pdf.part02") });

      const damaged = join(dir, "abime.bin");
      writeFileSync(damaged, readFileSync(two).fill(0, 0, 16));
      const corrupted = joinManuel([one, damaged, three, manifest], cache);
      expect(corrupted).toMatchObject({ ok: false, code: 2 });
      expect(corrupted).toMatchObject({ message: expect.stringContaining("225432P00.pdf.part02") });
      expect(corrupted).toMatchObject({ message: expect.stringContaining(damaged) });

      expect(existsSync(cache)).toBe(false);
    });
  });

  it("exige un manifeste, et un seul manuel par commande", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const cache = join(dir, "cache");
      expect(joinManuel(files.slice(0, 3), cache)).toMatchObject({
        ok: false,
        code: 2,
        message: expect.stringContaining("aucun manifeste"),
      });

      const otherPdf = join(dir, "224432P00.pdf");
      writeFileSync(otherPdf, Buffer.concat([PDF, PDF]));
      const other = splitManuel(otherPdf, join(dir, "autre"), 4096);
      if (!other.ok) throw new Error(other.message);
      const otherManifest = join(dir, "autre", "224432P00.pdf.parts.json");
      expect(joinManuel([...files, otherManifest], cache)).toMatchObject({
        ok: false,
        code: 2,
        message: expect.stringContaining("plusieurs manuels"),
      });

      expect(joinManuel([...files, join(dir, "absent.bin")], cache)).toMatchObject({
        ok: false,
        code: 1,
        message: expect.stringContaining("introuvable"),
      });
      expect(existsSync(cache)).toBe(false);
    });
  });

  it("le même manifeste passé deux fois reste un seul manuel", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const twice = join(dir, "manifeste-bis.json");
      copyFileSync(files[3], twice);
      expect(joinManuel([...files, twice], join(dir, "cache"))).toMatchObject({ ok: true });
    });
  });

  it("refuse un manifeste qui ne décrit pas ces morceaux — l'empreinte du tout tranche", () => {
    inTmp((dir) => {
      const { files } = splitFixture(dir);
      const cache = join(dir, "cache");
      const forged = join(dir, "faux.json");
      const manifest = parseManifest(readFileSync(files[3], "utf8"));
      if (!manifest) throw new Error("manifeste illisible");
      writeFileSync(
        forged,
        JSON.stringify({ ...manifest, source: { ...manifest.source, sha256: sha("autre") } }),
      );
      expect(joinManuel([...files.slice(0, 3), forged], cache)).toMatchObject({
        ok: false,
        code: 2,
        message: expect.stringContaining("empreinte"),
      });
      expect(readdirSync(cache)).toEqual([]);
    });
  });
});
