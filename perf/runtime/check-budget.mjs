/**
 * Budget de perf RUNTIME — le garde-fou qui manquait (`docs/dette-technique.md`).
 *
 * `build:check` borne le poids de chaque chunk ; rien ne bornait ce qu'une page fait
 * RÉELLEMENT télécharger et attendre à un téléphone. Un chunk peut rester sous son plafond
 * pendant que la page en charge trois de plus : c'est ce que ce script voit, et lui seul.
 *
 * Ce qu'il fait : sert le bundle de PRODUCTION (`dist/`, fonction SSR + fichiers statiques
 * compressés en brotli comme le fait le CDN), charge chaque page de `budget.mjs` dans un
 * vrai Chromium bridé au profil téléphone de `measure-pages.mjs`, et compare au budget.
 *
 * Hermétique, comme `smoke:shell` dont il reprend le serveur : variables Supabase factices,
 * toute requête hors `localhost` refusée. Aucun secret, aucune base, aucun tiers — donc la
 * même réponse sur un poste, en CI et dans un conteneur.
 *
 * Stabilité — pourquoi ceci ne rend pas la CI capricieuse :
 *   • le POIDS et le NOMBRE DE REQUÊTES sont déterministes (mêmes octets à chaque passe) :
 *     plafonds serrés, c'est eux qui attrapent une régression ordinaire ;
 *   • le LCP dépend de la machine : médiane de 5 chargements, plafond large. Il n'attrape
 *     que la régression franche — un premier rendu qui se met à attendre le JavaScript.
 *
 * Usage :
 *   npm run perf:budget              # construit dist/ (env factice) puis mesure
 *   npm run perf:budget -- --no-build   # dist/ déjà construit (CI, après smoke:shell)
 *   npm run perf:budget -- --no-build --shifts   # + chaque décalage de mise en page et sa source
 */

import { BUDGETS, LCP_RUNS } from "./budget.mjs";
import { launchChromium, measurePage } from "./measure-pages.mjs";
import { ORIGIN, buildProdBundle, serveDist } from "./serve-dist.mjs";

const kb = (bytes) => bytes / 1024;
const fmt = (n, unit) =>
  unit === "cls"
    ? n.toFixed(3)
    : `${unit === "ms" ? Math.round(n) : n.toFixed(unit ? 1 : 0)}${unit ? ` ${unit}` : ""}`;

/** Les grandeurs budgétées : [clé du budget, libellé, valeur lue sur la médiane, unité]. */
const METRICS = [
  ["requests", "requêtes", (m) => m.requests, ""],
  ["transferredKb", "transféré (br)", (m) => kb(m.transferred), "Ko"],
  ["jsKb", "JavaScript (br)", (m) => kb(m.js), "Ko"],
  ["htmlKb", "HTML (br)", (m) => kb(m.htmlEncoded), "Ko"],
  ["lcpMs", "LCP (profil téléphone)", (m) => m.lcp, "ms"],
  ["tbtMs", "TBT (profil téléphone)", (m) => m.tbt, "ms"],
  ["cls", "CLS", (m) => m.cls, "cls"],
];

// Lus AVANT d'importer le bundle serveur : il réécrit `process.argv` (constaté le 2026-12-11).
const SHOW_SHIFTS = process.argv.includes("--shifts");
if (!process.argv.includes("--no-build")) buildProdBundle();

// « Pas de base » doit vouloir dire RÉPONSE IMMÉDIATE, pas « attendre ». Une page dont le
// rendu serveur lit la base (`/programme` depuis #1266) attend sinon que l'hôte factice
// échoue — et `postgrest-js` rejoue trois fois une panne réseau (1 s, 2 s, 4 s) : mesuré,
// 7 s de TTFB qui ne disent rien de la page. La base factice répond donc tout de suite une
// erreur HTTP (500 : ni 503 ni 520, les deux statuts que le client rejoue), et la page
// retombe sur son rendu sans donnée. Ce que ce détour a montré de la PRODUCTION est noté
// à docs/performance-audit.md §0-quater (rt-09) : base injoignable = 7 s d'attente.
const server = await serveDist({
  supabase: () =>
    Response.json(
      { message: "perf:budget : aucune base en face", code: "PERF_BUDGET_NO_DB" },
      { status: 500 },
    ),
});
const browser = await launchChromium();

let failed = false;
try {
  for (const [key, budget] of Object.entries(BUDGETS)) {
    // « /chemin@ar » : la même page servie en arabe (cookie de langue) — ses polices et son
    // catalogue ne sont pas ceux de la page française.
    const [path, locale = "fr"] = key.split("@");
    const { median, runs } = await measurePage(browser, ORIGIN + path, {
      locale,
      runs: LCP_RUNS,
      pauseMs: 0,
      block: (url) => !url.startsWith(ORIGIN) && !url.startsWith("data:"),
      // Les appels de données n'ont pas de base en face : ils échouent puis se rejouent
      // selon l'horloge. Hors du compte — c'est le premier rendu qu'on borne ici.
      ignore: (url) => url.includes("/_serverFn/"),
    });
    if (median.status !== 200 || median.lcp == null) {
      failed = true;
      console.error(
        `✖ ${key} — la page n'a pas rendu (statut ${median.status}, LCP ${median.lcp}).`,
      );
      continue;
    }
    console.log(
      `\n${key}   LCP par passe : ${runs.map((r) => Math.round(r.lcp)).join(" / ")} ms — ${median.lcpElement}`,
    );
    // Non budgétés, mais c'est par eux qu'on lit un LCP qui dérape : serveur (TTFB),
    // feuille de style (FCP), ou contenu posé après coup (LCP loin du FCP).
    console.log(`  · TTFB ${Math.round(median.ttfb)} ms · FCP ${Math.round(median.fcp)} ms`);
    // `--shifts` : ce qui bouge (S2-10) — un CLS se corrige à sa source, jamais en relevant le
    // plafond. Le premier chargement qui a bougé : tous ne bougent pas (§4.7 du rapport).
    if (SHOW_SHIFTS) {
      const moved = runs.filter((r) => r.shifts.length > 0);
      console.log(`    décalages : ${moved.length} chargement(s) sur ${runs.length}`);
      for (const shift of moved[0]?.shifts ?? []) {
        console.log(`    décalage à ${shift.time} ms : ${shift.value.toFixed(4)}`);
        for (const source of shift.sources) console.log(`      ${source}`);
      }
    }
    for (const [key, label, read, unit] of METRICS) {
      const value = read(median);
      const max = budget[key];
      const ok = value <= max;
      if (!ok) failed = true;
      const share = ((value / max) * 100).toFixed(0);
      console.log(
        `  ${ok ? "✔" : "✖"} ${label.padEnd(24)} ${fmt(value, unit).padStart(10)}  /  ${fmt(max, unit).padStart(10)}   (${share} %)`,
      );
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (failed) {
  console.error(
    "\n✖ perf:budget — une page publique dépasse son budget runtime.\n" +
      "  Ce n'est pas le plafond qu'il faut relever : chercher ce que la page s'est mise à\n" +
      "  charger ou à attendre (`node perf/runtime/measure-pages.mjs --detail`, perf/README.md).",
  );
  process.exit(1);
}
console.log("\n✔ perf:budget — les pages publiques tiennent leur budget runtime.");
process.exit(0);
