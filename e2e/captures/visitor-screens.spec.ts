import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "../fixtures";
import { requirePublicEnv } from "../helpers/env";
import { watchPageHealth } from "../helpers/page-health";
import { inspectScreen, setLocale } from "../helpers/screen-inspect";

/**
 * LES ÉCRANS DU VISITEUR, RENDUS DANS LES TROIS LANGUES (stabilisation S4d, 2026-12-11).
 *
 * La première impression : chaque écran qu'un visiteur SANS COMPTE traverse, capturé en `fr`,
 * `ar` (RTL), `en`, à 360 px et au bureau — accueil, programme, page d'un niveau garni, page
 * d'un niveau ouvert mais encore vide, matière, test de niveau, connexion, inscription, mot de
 * passe oublié, conditions, confidentialité, extras, suivi parent, page introuvable. Même
 * contrat que les écrans connectés (`connected-screens.spec.ts`) : les captures vont dans
 * `e2e-captures/` (ignoré par git, dépôt PUBLIC) puis sortent comme artefact ; les contrôles
 * mesurables (`inspectScreen` + `watchPageHealth`) échouent seuls, la langue se relit.
 *
 * Les identifiants viennent du catalogue de TEST, lus en anonyme — jamais écrits en dur.
 * Où elle tourne : `e2e-auth.yml`, entrée `captures` (dispatch à la demande), avec les écrans
 * connectés ; aucune connexion, aucune écriture.
 */
const LOCALES = ["fr", "ar", "en"] as const;
const VIEWPORTS = [
  { name: "mobile", width: 360, height: 740 },
  { name: "bureau", width: 1280, height: 800 },
] as const;
const OUT_DIR = "e2e-captures/visiteur";
const LEGAL = new Set(["conditions", "confidentialite"]);

interface Catalogue {
  /** Un niveau garni et une de ses matières. */
  filled: { parcours: string; subject: string } | null;
  /** Un parcours ouvert (`available`) sans aucune matière, s'il en existe un. */
  empty: string | null;
}

async function loadCatalogue(): Promise<Catalogue> {
  const { url, anonKey } = requirePublicEnv();
  const db = createClient(url, anonKey, { auth: { persistSession: false } });
  const [{ data: parcours }, { data: subjects }] = await Promise.all([
    db.from("parcours").select("id, theme_id, grade_id, kind").eq("status", "available"),
    db.from("subjects").select("id, theme_id, grade_id"),
  ]);
  const subjectsOf = (p: { theme_id: string; grade_id: string | null }) =>
    (subjects ?? []).filter((s) => s.theme_id === p.theme_id && s.grade_id === p.grade_id);
  const filled = (parcours ?? [])
    .filter((p) => p.kind === "scolaire")
    .map((p) => ({ p, s: subjectsOf(p) }))
    .find(({ s }) => s.length > 0);
  const empty = (parcours ?? []).find((p) => subjectsOf(p).length === 0);
  return {
    filled: filled ? { parcours: filled.p.id, subject: filled.s[0].id } : null,
    empty: empty?.id ?? null,
  };
}

const CATALOGUE = await loadCatalogue();

for (const locale of LOCALES) {
  for (const vp of VIEWPORTS) {
    test(`écrans du visiteur — ${locale} · ${vp.name} (${vp.width}px)`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(300_000);
      expect(CATALOGUE.filled, "aucun niveau garni dans le catalogue de TEST").toBeTruthy();
      const dir = `${OUT_DIR}/${locale}-${vp.name}`;
      mkdirSync(dir, { recursive: true });
      const problems: string[] = [];

      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        baseURL,
      });
      await setLocale(context, locale, baseURL ?? "");
      const page = await context.newPage();
      const health = watchPageHealth(page);

      const screens: [string, string, { status?: number }?][] = [
        ["accueil", "/"],
        ["programme", "/programme"],
        ["niveau", `/niveau/${CATALOGUE.filled!.parcours}`],
        ...(CATALOGUE.empty
          ? [["niveau-sans-matiere", `/niveau/${CATALOGUE.empty}`] as [string, string]]
          : []),
        ["matiere", `/matiere/${CATALOGUE.filled!.subject}`],
        ["test-de-niveau", "/test-de-niveau"],
        ["connexion", "/auth?mode=login"],
        ["inscription", "/auth?mode=signup"],
        ["mot-de-passe-oublie", "/auth?mode=forgot"],
        ["conditions", "/conditions"],
        ["confidentialite", "/confidentialite"],
        ["extras", "/extras"],
        ["suivi-parent", "/suivi"],
        ["introuvable", "/page-qui-n-existe-pas", { status: 404 }],
      ];
      let n = 0;
      for (const [screen, path, opts] of screens) {
        const response = await page.goto(path);
        expect.soft(response?.status(), `${screen}: statut HTTP`).toBe(opts?.status ?? 200);
        await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
        await page.waitForTimeout(800);
        n += 1;
        await page.screenshot({
          path: `${dir}/${String(n).padStart(2, "0")}-${screen}.png`,
          fullPage: true,
        });
        problems.push(
          ...(await inspectScreen(page, screen, locale, { clipped: true })).filter(
            // Les pages légales DISENT la gratuité (« ni abonnement, ni paiement, ni option
            // payante ») et conseillent une offre payante chez le fournisseur d'IA de la
            // famille : texte juridique, arbitré par le propriétaire — pas une promesse.
            (p) => !(LEGAL.has(screen) && p.includes("vocabulaire payant")),
          ),
        );
        // La page introuvable répond 404 : c'est sa réponse attendue, pas une panne.
        const seen = health.problems().filter((p) => !(opts?.status === 404 && /\b404\b/.test(p)));
        problems.push(...seen.map((p) => `${screen}: ${p}`));
        health.reset();
      }
      await context.close();

      writeFileSync(`${dir}/constats.json`, JSON.stringify(problems, null, 2));
      expect.soft(problems, `constats ${locale} · ${vp.name}\n${problems.join("\n")}`).toEqual([]);
    });
  }
}
