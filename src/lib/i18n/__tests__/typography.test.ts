// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fr } from "../fr";
import { frBadges } from "../badges/fr";
import { frGuide } from "../guide/fr";
import { frInstall } from "../install/fr";
import { frInvite } from "../invite/fr";
import { frKeep } from "../keep/fr";
import { frParent } from "../parent/fr";
import { frPlacement } from "../placement/fr";
import { frProgress } from "../progress/fr";
import { frStudy } from "../study/fr";

/**
 * La typographie des catalogues, tenue par un test (chantier de stabilisation
 * 2026-12, axe « langue de l'interface » — `docs/stabilisation-2026-12/langue-interface.md`).
 *
 * `lexicon.test.ts` garde les MOTS (un concept = un mot par langue) ; ce fichier garde
 * la FORME : ce qu'un parent ou un enseignant lit comme une faute sans qu'aucun gate ne
 * le voie. Chaque règle vient d'un défaut constaté à la relecture de décembre 2026 —
 * 292 chaînes françaises sans espace insécable, deux styles d'apostrophe, « 1ère »,
 * « prévenu·e ». Les valeurs sont lues dans les catalogues ÉVALUÉS (pas dans la source) :
 * une valeur fautive est rouge où qu'elle soit rangée et quelle que soit sa graphie
 * d'échappement.
 */
type Tree = string | readonly Tree[] | { readonly [key: string]: Tree };

function flatten(tree: Tree, path: string, out: Map<string, string>): Map<string, string> {
  if (typeof tree === "string") out.set(path, tree);
  else if (Array.isArray(tree)) tree.forEach((item, i) => flatten(item, `${path}[${i}]`, out));
  else
    for (const [key, value] of Object.entries(tree))
      flatten(value, path ? `${path}.${key}` : key, out);
  return out;
}

function catalogue(parts: Record<string, Tree>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [name, tree] of Object.entries(parts)) flatten(tree, name, out);
  return out;
}

const FR = catalogue({
  app: fr as unknown as Tree,
  parent: frParent as unknown as Tree,
  badges: frBadges as unknown as Tree,
  progress: frProgress as unknown as Tree,
  guide: frGuide as unknown as Tree,
  placement: frPlacement as unknown as Tree,
  install: frInstall as unknown as Tree,
  keep: frKeep as unknown as Tree,
  invite: frInvite as unknown as Tree,
  study: frStudy as unknown as Tree,
});

/** Les clés dont la valeur enfreint `banned`, avec la valeur — le message d'échec dit quoi corriger. */
function offenders(values: Map<string, string>, banned: RegExp): string[] {
  return [...values].filter(([, value]) => banned.test(value)).map(([key, v]) => `${key}: ${v}`);
}

describe("typographie — français", () => {
  it("le catalogue est bien lu (sinon chaque règle passerait à vide)", () => {
    expect(FR.size).toBeGreaterThan(1900);
    expect(FR.get("app.common.loading")).toBe("Chargement…");
  });

  it("une espace insécable (U+00A0) précède ? ! : ; et » — jamais une espace ordinaire", () => {
    // Avec une espace ordinaire, le signe passe seul à la ligne sur un écran de 360 px.
    expect(offenders(FR, /\S [?!;:»]/)).toEqual([]);
  });

  it("le signe est précédé d'une espace : jamais « mot? » ni « mot! »", () => {
    // Les deux-points sont exclus : « 12:30 », « https://… » et « {a}:{b} » sont légitimes.
    expect(offenders(FR, /[\p{L}\p{N}}][?!;»]/u)).toEqual([]);
  });

  it("une espace insécable suit « ", () => {
    expect(offenders(FR, /«[^\u00A0]/)).toEqual([]);
  });

  it("le pourcentage s'écrit « 80\u00A0% », avec une espace insécable", () => {
    expect(offenders(FR, /[\p{N}}]%|[^\u00A0]%/u)).toEqual([]);
  });

  it("une seule apostrophe (la droite), et des guillemets français (« »)", () => {
    // Deux styles d'apostrophe cohabitaient (18 « ’ » sur les pages publiques, 378 « ' »
    // ailleurs). L'apostrophe typographique pèse trois octets : la généraliser coûte
    // ~0,7 Ko à `i18n-fr`, qui n'a pas cette marge (`check-bundle-budget.mjs`). On tient
    // donc UNE graphie, la droite, jusqu'à ce que le budget permette l'autre.
    expect(offenders(FR, /[’‘"“”]/)).toEqual([]);
  });

  it("les points de suspension sont le caractère « … »", () => {
    expect(offenders(FR, /\.\.\./)).toEqual([]);
  });

  it("les ordinaux s'abrègent 1re, 2e — jamais 1ère, 2ème", () => {
    expect(offenders(FR, /\d(?:ère|ème|ième)s?\b/)).toEqual([]);
  });

  it("pas d'écriture inclusive à point médian (charte §2 : formulation épicène)", () => {
    expect(offenders(FR, /\p{L}·\p{L}/u)).toEqual([]);
  });

  it("la multiplication s'écrit « × », pas la lettre x", () => {
    expect(offenders(FR, /\bx\{|\}x\b|\dx\b/)).toEqual([]);
  });
});
