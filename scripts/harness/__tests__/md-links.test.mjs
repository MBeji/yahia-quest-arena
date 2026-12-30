// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ENGINE_REPO, extractLinkTargets, findDeadMarkdownLinks } from "../md-links.mjs";

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "md-links-"));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(join(root, rel, ".."), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
  return root;
}
const dead = (root) => findDeadMarkdownLinks(root, { repo: ENGINE_REPO });
const URL = `https://github.com/${ENGINE_REPO}`;

describe("findDeadMarkdownLinks", () => {
  it("échoue sur un lien mort, et nomme le fichier, la ligne et la cible", () => {
    const root = repo({ "docs/a.md": "# A\n\n[parti](../PARTI.md)\n" });
    expect(dead(root)).toEqual(["docs/a.md:3: lien mort → ../PARTI.md"]);
  });

  it("accepte fichiers, dossiers, ancres, chemins encodés, racine et schémas externes", () => {
    const root = repo({
      "docs/a.md": [
        "[f](b.md#titre) [d](../src/) [r](/docs/b.md) [p](<un fichier.md>) [e](Realis%C3%A9.md)",
        "[$](../src/quest.$id.tsx) [h](#ici) [m](mailto:x@example.com) [w](https://example.com/x)",
        "[ref]: b.md",
        "[note]: une phrase, pas une définition de lien",
      ].join("\n"),
      "docs/b.md": "",
      "docs/un fichier.md": "",
      "docs/Realisé.md": "",
      "src/quest.$id.tsx": "",
    });
    expect(dead(root)).toEqual([]);
  });

  it("juge les références, les images et les URL GitHub du dépôt vers lui-même", () => {
    const root = repo({
      "a.md": [
        "[ref]: absent.md",
        "![img](img/absente.png)",
        `[u](${URL}/blob/main/disparu.ts#L3) <${URL}/tree/main/disparu>`,
        `[ok](${URL}/blob/main/a.md) [racine](${URL}/tree/main)`,
        "[autre dépôt](https://github.com/MBeji/yahia-quest-content/blob/main/x.md)",
      ].join("\n"),
    });
    expect(
      dead(root)
        .map((p) => p.split(":")[1])
        .sort(),
    ).toEqual(["1", "2", "3", "3"]);
  });

  it("tient pour mort un lien qui sort du dépôt, même si le voisin existe sur le disque", () => {
    const parent = repo({ "voisin/x.md": "", "depot/a.md": "[v](../voisin/x.md)\n" });
    expect(dead(join(parent, "depot"))).toHaveLength(1);
  });

  it("ignore le code et les commentaires, sans décaler les numéros de ligne", () => {
    const md = [
      "```md",
      "[a](absent.md)",
      "```",
      "> ~~~",
      "> [b](absent.md)",
      "> ~~~",
      "du `[c](absent.md)` et <!-- [d](absent.md)",
      "--> [vrai](cible.md)",
    ].join("\n");
    expect(extractLinkTargets(md)).toEqual([{ target: "cible.md", line: 8 }]);
  });

  it("dans un dépôt git, lit les fichiers suivis, chemins non ASCII compris", () => {
    const root = repo({ "Realisé/a.md": "[x](absent.md)\n", "brouillon.md": "[y](absent.md)\n" });
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "Realisé"], { cwd: root });
    expect(dead(root)).toEqual(["Realisé/a.md:1: lien mort → absent.md"]);
  });
});
