// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ar } from "../ar";
import { arBadges } from "../badges/ar";
import { arGuide } from "../guide/ar";
import { arInstall } from "../install/ar";
import { arInvite } from "../invite/ar";
import { arExamErrors } from "../exam/ar";
import { arKeep } from "../keep/ar";
import { arParent } from "../parent/ar";
import { arPlacement } from "../placement/ar";
import { arProgress } from "../progress/ar";
import { arStudy } from "../study/ar";
import { en } from "../en";
import { enBadges } from "../badges/en";
import { enGuide } from "../guide/en";
import { enInstall } from "../install/en";
import { enInvite } from "../invite/en";
import { enExamErrors } from "../exam/en";
import { enKeep } from "../keep/en";
import { enParent } from "../parent/en";
import { enPlacement } from "../placement/en";
import { enProgress } from "../progress/en";
import { enStudy } from "../study/en";
import { fr } from "../fr";
import { frBadges } from "../badges/fr";
import { frGuide } from "../guide/fr";
import { frInstall } from "../install/fr";
import { frInvite } from "../invite/fr";
import { frExamErrors } from "../exam/fr";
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
  examErrors: frExamErrors as unknown as Tree,
  invite: frInvite as unknown as Tree,
  study: frStudy as unknown as Tree,
});

const AR = catalogue({
  app: ar as unknown as Tree,
  parent: arParent as unknown as Tree,
  badges: arBadges as unknown as Tree,
  progress: arProgress as unknown as Tree,
  guide: arGuide as unknown as Tree,
  placement: arPlacement as unknown as Tree,
  install: arInstall as unknown as Tree,
  keep: arKeep as unknown as Tree,
  examErrors: arExamErrors as unknown as Tree,
  invite: arInvite as unknown as Tree,
  study: arStudy as unknown as Tree,
});

const EN = catalogue({
  app: en as unknown as Tree,
  parent: enParent as unknown as Tree,
  badges: enBadges as unknown as Tree,
  progress: enProgress as unknown as Tree,
  guide: enGuide as unknown as Tree,
  placement: enPlacement as unknown as Tree,
  install: enInstall as unknown as Tree,
  keep: enKeep as unknown as Tree,
  examErrors: enExamErrors as unknown as Tree,
  invite: enInvite as unknown as Tree,
  study: enStudy as unknown as Tree,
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

/**
 * L'arabe (relecture de décembre 2026, 441 corrections appliquées). Chaque règle ferme un
 * défaut constaté : « ≥ {pct}٪ » qui s'affichait « ≤ 80٪ » sur le lecteur d'exercice, trois
 * graphies du tanwin, « % » et « ٪ » mêlés. Les MOTS bannis sont dans `lexicon.test.ts`.
 */
describe("typographie — arabe", () => {
  it("le catalogue est bien lu (sinon chaque règle passerait à vide)", () => {
    expect(AR.size).toBeGreaterThan(1900);
    expect(AR.get("app.common.loading")).toBe("جارٍ التحميل…");
  });

  it("aucun signe de comparaison : en RTL « ≥ » se retourne et l'élève lit « au plus »", () => {
    // Écrire « على الأقل » / « على الأكثر ».
    expect(offenders(AR, /[≥≤<>]/)).toEqual([]);
  });

  it("une flèche de progression pointe à gauche ; « → » ne sert qu'au retour, en tête de libellé", () => {
    // Une flèche ne se retourne pas toute seule : « 60٪ → 80٪ » se lirait « de 80 à 60 ».
    expect(offenders(AR, /.→/su)).toEqual([]);
    expect(offenders(AR, /^←/)).toEqual([]);
  });

  it("le tanwin s'écrit « ًا », jamais « اً »", () => {
    expect(offenders(AR, /اً/)).toEqual([]);
  });

  it("le pour cent est « ٪ », collé au nombre — jamais « % » ni une espace devant", () => {
    expect(offenders(AR, /%|\s٪/)).toEqual([]);
  });

  it("les chiffres sont occidentaux (0-9), jamais arabo-indiens", () => {
    expect(offenders(AR, /[٠-٩۰-۹]/)).toEqual([]);
  });

  it("la ponctuation est arabe (، ؛ ؟) : aucune « , ; ? » latine après une lettre arabe", () => {
    expect(offenders(AR, /[\u0600-\u06FF]\s?[,;?]/)).toEqual([]);
  });

  it("aucune espace devant « ! » ou « ؟ » (usage français, pas arabe)", () => {
    expect(offenders(AR, /[\u0600-\u06FF]\s[!؟]/)).toEqual([]);
  });

  it("la multiplication s'écrit « × », pas la lettre x", () => {
    expect(offenders(AR, /\bx\{|\}x\b|\dx\b/)).toEqual([]);
  });
});

/**
 * L'anglais (relecture de décembre 2026, 208 corrections appliquées — S5c). Une seule
 * variante, la britannique (`politique-consolidation-en.md`) : « program », « math »,
 * « -ize » mêlés à « programme » et « practise » se lisaient comme deux auteurs. Les MOTS
 * du glossaire sont dans `lexicon.test.ts`.
 */
describe("typographie — anglais", () => {
  // Les résumés juridiques suivent les pages légales, qui attendent l'arbitrage du
  // propriétaire (langue-interface.md §5, n° 2) : on ne les retouche pas d'ici là.
  const EN_UI = new Map([...EN].filter(([key]) => !key.startsWith("app.public.legal.")));

  it("le catalogue est bien lu (sinon chaque règle passerait à vide)", () => {
    expect(EN_UI.size).toBeGreaterThan(1900);
    expect(EN_UI.get("app.common.loading")).toBe("Loading…");
  });

  it("le pourcentage est collé au nombre : « 80% », jamais « 80 % »", () => {
    expect(offenders(EN_UI, / %/)).toEqual([]);
  });

  it("une seule apostrophe (la droite), des guillemets anglais “ ” — jamais « »", () => {
    expect(offenders(EN_UI, /[’‘«»"]/)).toEqual([]);
  });

  it("les points de suspension sont le caractère « … »", () => {
    expect(offenders(EN_UI, /\.\.\./)).toEqual([]);
  });

  it("la multiplication s'écrit « × », pas la lettre x", () => {
    expect(offenders(EN_UI, /\bx\{|\}x\b|\dx\b/)).toEqual([]);
  });

  it("variante britannique : programme, maths, practise (verbe), -ise", () => {
    expect(
      offenders(
        EN_UI,
        /\b(?:programs?|math|colors?|centers?|favorites?|behaviors?)\b|\bpractic(?:es|ed|ing)\b|\b\w{3,}iz(?:e|es|ed|ing|ation)\b/i,
      ),
    ).toEqual([]);
  });
});
