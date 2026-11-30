// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Aucun titre d'onglet écrit en dur dans une route publique (issue #1228,
 * `route-titles-french-only`).
 *
 * Les titres de secours des pages de contenu (« Matière · Na9ra Nal3ab »…) ne
 * servaient pas qu'au rendu serveur raté : les loaders rendent `null` hors SSR,
 * donc CHAQUE navigation côté client les affichait — et `RouteAnnouncer` les lisait
 * à voix haute, en français, à l'élève arabophone. Un titre passe par `pageTitle`
 * (catalogue de la langue de la requête) ou par `publicPageHead` (nom du contenu).
 */
const ROUTES = join(process.cwd(), "src", "routes");

/**
 * La surface PUBLIQUE : la coquille `_public/` et les routes de premier niveau
 * (connexion, inscription…). Les écrans d'administration, outil interne en français,
 * restent hors du périmètre.
 */
function publicRouteFiles(): string[] {
  const topLevel = readdirSync(ROUTES)
    .filter((name) => name.endsWith(".tsx") && statSync(join(ROUTES, name)).isFile())
    .map((name) => join(ROUTES, name));
  const shell = join(ROUTES, "_public");
  const nested = readdirSync(shell)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => join(shell, name));
  return [...topLevel, ...nested];
}

/** `title: "…"` ou `title: '…'` : un littéral, donc une seule langue. */
const LITERAL_TITLE = /\btitle:\s*["'`][^"'`]*Na9ra Nal3ab/;

describe("titres d'onglet des routes publiques", () => {
  it("aucune route publique ne pose un titre « … · Na9ra Nal3ab » littéral", () => {
    const offenders = publicRouteFiles()
      .filter((file) => LITERAL_TITLE.test(readFileSync(file, "utf8")))
      .map((file) => relative(process.cwd(), file));
    expect(offenders).toEqual([]);
  });
});
