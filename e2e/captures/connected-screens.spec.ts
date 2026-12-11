import { mkdirSync, writeFileSync } from "node:fs";
import { test, expect } from "../fixtures";
import { createAdminDb } from "../helpers/db";
import { E2E_PASSWORD } from "../helpers/env";
import { watchPageHealth } from "../helpers/page-health";
import { ensureFreshStudent, loadParcoursMatrix } from "../helpers/parcours-matrix";
import { inspectScreen as inspect, setLocale } from "../helpers/screen-inspect";
import { STORAGE_STATE } from "../helpers/users";
import { AuthPage } from "../pages/auth.page";
import { QuestPage } from "../pages/quest.page";

/**
 * LES ÉCRANS CONNECTÉS, RENDUS DANS LES TROIS LANGUES (stabilisation S4c, 2026-12-11).
 *
 * Chaque écran qu'un élève connecté traverse — et le rapport du parent — capturé en `fr`,
 * `ar` (RTL), `en`, à 360 px et au bureau. Les captures vont dans `e2e-captures/` (ignoré
 * par git : le dépôt est PUBLIC) et sortent du run comme artefact de 3 jours ; c'est un
 * humain (ou une session) qui les RELIT — la relecture de langue ne s'automatise pas.
 *
 * Ce qui se vérifie seul, sur chaque écran, sans attendre la relecture :
 *  - `<html dir>` suit la langue (rtl en arabe) ;
 *  - aucun défilement horizontal de la page, aucun texte coupé par son conteneur ;
 *  - aucune clé i18n brute ni gabarit `{n}` non rempli dans le texte rendu ;
 *  - aucun mot du vocabulaire payant (phase 100 % gratuite, AGENTS.md) ;
 *  - aucune erreur de page, de console, aucune réponse ≥ 400 (`watchPageHealth`).
 * Les manques sont relevés en `expect.soft` : toutes les captures sont prises, puis le test
 * échoue en les listant.
 *
 * Où elle tourne : projet `captures-chromium`, dans `e2e-auth.yml` quand `captures` est vrai
 * (dispatch à la demande) — jamais au nightly ni sur une PR : c'est un outil de relecture.
 */
const LOCALES = ["fr", "ar", "en"] as const;
const VIEWPORTS = [
  { name: "mobile", width: 360, height: 740 },
  { name: "bureau", width: 1280, height: 800 },
] as const;

// Le parcours capturé : le premier parcours SCOLAIRE jouable du catalogue de TEST (porte de
// quiz comprise), sinon le premier jouable tout court — lu, jamais écrit en dur.
const MATRIX = await loadParcoursMatrix(createAdminDb().client);
const TARGET =
  MATRIX.find((p) => p.plan && p.kind === "scolaire" && p.plan.quiz) ?? MATRIX.find((p) => p.plan);

const OUT_DIR = "e2e-captures";
// Un écran qui interroge en continu (classement, tableau de bord) n'atteint jamais `networkidle` :
// 5 s au plus, sans quoi seize écrans à 30 s chacun débordaient le budget du test (2 « flaky »
// au run 48742878985).

for (const locale of LOCALES) {
  for (const vp of VIEWPORTS) {
    test(`écrans connectés — ${locale} · ${vp.name} (${vp.width}px)`, async ({
      browser,
      baseURL,
      adminDb,
    }) => {
      test.setTimeout(420_000);
      expect(TARGET, "aucun parcours jouable dans le catalogue de TEST").toBeTruthy();
      const plan = TARGET!.plan!;
      const dir = `${OUT_DIR}/${locale}-${vp.name}`;
      mkdirSync(dir, { recursive: true });
      const problems: string[] = [];

      // Un élève par langue × format : les tests tournent en parallèle et jouent un quiz.
      const email = `captures.${locale}-${vp.name}@e2e.xpscholars.test`;
      const userId = await ensureFreshStudent(adminDb.client, email, E2E_PASSWORD);
      await adminDb.client
        .from("profiles")
        .update({ current_parcours_id: TARGET!.id })
        .eq("id", userId);

      const viewport = { width: vp.width, height: vp.height };
      const context = await browser.newContext({ viewport, baseURL });
      await setLocale(context, locale, baseURL ?? "");
      const page = await context.newPage();
      const health = watchPageHealth(page);
      await new AuthPage(page).login(email, E2E_PASSWORD);

      let n = 0;
      const shoot = async (screen: string, path: string | null): Promise<void> => {
        if (path) {
          await page.goto(path);
          await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
        }
        await page.waitForTimeout(1200);
        n += 1;
        await page.screenshot({
          path: `${dir}/${String(n).padStart(2, "0")}-${screen}.png`,
          fullPage: true,
        });
        problems.push(...(await inspect(page, screen, locale)));
        problems.push(...health.problems().map((p) => `${screen}: ${p}`));
        health.reset();
      };

      await shoot("tableau-de-bord", "/dashboard");
      await shoot("parcours", "/parcours");
      await shoot("matiere", `/matiere/${plan.subjectId}`);
      await shoot("chapitre-cours", `/chapitre/${plan.chapterId}`);
      await shoot("mission-porte", `/quest/${plan.mission.id}`);

      // Mission en cours puis résultat : le quiz du chapitre (ou la mission sans porte).
      const quest = new QuestPage(page);
      const playable = plan.quiz ?? plan.mission;
      await page.goto(`/quest/${playable.id}`);
      await expect(quest.options.first()).toBeVisible({ timeout: 30_000 });
      await shoot("mission-en-cours", null);
      await quest.answerAll();
      await expect(quest.score).toBeVisible({ timeout: 20_000 });
      await shoot("resultat", null);

      await shoot("boutique", "/boutique");
      await shoot("parametres-notifications", "/parametrage");
      await shoot("bilan", "/bilan");
      await shoot("classement", "/leaderboard");
      await shoot("arene", "/arene");
      await shoot("donjon", "/dungeon");
      await shoot("duel", "/duel");
      await shoot("examens", "/examens");
      await context.close();

      // Le rapport parent, vu par le compte parent semé (session de `auth.setup.ts`).
      const parentContext = await browser.newContext({
        viewport,
        baseURL,
        storageState: STORAGE_STATE.parent,
      });
      await setLocale(parentContext, locale, baseURL ?? "");
      const parentPage = await parentContext.newPage();
      const parentHealth = watchPageHealth(parentPage);
      await parentPage.goto("/parent-report");
      await parentPage.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
      await parentPage.waitForTimeout(1200);
      await parentPage.screenshot({ path: `${dir}/99-rapport-parent.png`, fullPage: true });
      problems.push(...(await inspect(parentPage, "rapport-parent", locale)));
      problems.push(...parentHealth.problems().map((p) => `rapport-parent: ${p}`));
      await parentContext.close();

      writeFileSync(`${dir}/constats.json`, JSON.stringify(problems, null, 2));
      expect.soft(problems, `constats ${locale} · ${vp.name}\n${problems.join("\n")}`).toEqual([]);
    });
  }
}
