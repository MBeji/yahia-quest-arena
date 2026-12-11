import { type Page, expect } from "@playwright/test";

/**
 * Ce qu'un élève ne doit JAMAIS rencontrer sur un parcours : une erreur de page
 * (`pageerror`), une erreur de console, une réponse HTTP ≥ 400 inattendue, une requête
 * en échec. S4c : l'erreur du 2026-12-05 (ouverture d'une matière / d'une mission) n'a
 * été vue que par les élèves — ce garde la voit avant eux.
 *
 * Les tolérances sont NOMMÉES, chacune avec sa raison et son constat — jamais un filtre
 * large. Une tolérance qui ne sert plus se retire.
 */
interface Tolerance {
  /** Pourquoi on la tolère, et où c'est suivi. */
  why: string;
  match: (entry: { kind: string; url: string; text: string }) => boolean;
}

const TOLERATED: Tolerance[] = [
  {
    // Constat S4-06 (parcours-affichage.md § 3) : le HTML du cours rendu au serveur n'a pas
    // les figures SVG (`sanitizeSvg` échoue fermé sans DOM — voulu, sécurité) ; React le
    // signale en DEV seulement. Le bundle de prod ne journalise pas ce cas.
    why: "S4-06 — hydratation du cours (figures SVG), serveur de dev seulement",
    match: (e) =>
      e.kind === "console" &&
      /\/(chapitre|lesson)\//.test(e.url) &&
      /hydrated but some attributes|didn't match the client/i.test(e.text),
  },
  {
    // Avertissements du moteur WebGL de Chromium sans GPU (décor du tableau de bord) :
    // propres au banc headless, rien à voir avec l'app. Ce sont des `warning`, mais
    // certaines versions les remontent en `error`.
    why: "pilote GL du Chromium headless",
    match: (e) => e.kind === "console" && /GL Driver Message|WebGL/i.test(e.text),
  },
];

export interface PageHealth {
  /** Tout ce qui a été vu et n'est pas toléré. */
  problems(): string[];
  /** Échoue en listant chaque problème (url + texte). */
  expectClean(step: string): void;
  /** Oublie ce qui a été vu (entre deux étapes d'une même spec). */
  reset(): void;
}

export function watchPageHealth(page: Page): PageHealth {
  let seen: string[] = [];
  const record = (kind: string, url: string, text: string): void => {
    if (TOLERATED.some((t) => t.match({ kind, url, text }))) return;
    seen.push(`[${kind}] ${url} — ${text.slice(0, 400)}`);
  };

  page.on("pageerror", (err) => record("pageerror", page.url(), err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") record("console", page.url(), msg.text());
  });
  page.on("response", (res) => {
    if (res.status() < 400) return;
    record("http", page.url(), `${res.status()} ${res.request().method()} ${res.url()}`);
  });
  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText ?? "";
    // Une navigation qui en remplace une autre annule ses requêtes : ce n'est pas une panne.
    if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(failure)) return;
    record("requestfailed", page.url(), `${req.method()} ${req.url()} ${failure}`);
  });

  return {
    problems: () => [...seen],
    expectClean(step: string) {
      expect(seen, `${step} : erreurs vues par l'élève\n${seen.join("\n")}`).toEqual([]);
    },
    reset() {
      seen = [];
    },
  };
}
