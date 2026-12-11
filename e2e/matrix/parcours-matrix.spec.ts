import { test, expect } from "../fixtures";
import { createAdminDb } from "../helpers/db";
import { E2E_PASSWORD } from "../helpers/env";
import { watchPageHealth } from "../helpers/page-health";
import {
  ensureFreshStudent,
  loadParcoursMatrix,
  matrixEmail,
  type MatrixParcours,
} from "../helpers/parcours-matrix";
import { NiveauPage } from "../pages/niveau.page";
import { LessonReaderPage } from "../pages/public-reader.page";

/**
 * LA MATRICE DES PARCOURS (stabilisation S4c, 2026-12-11).
 *
 * Pour CHAQUE parcours disponible du catalogue de TEST — lu au chargement de la spec,
 * jamais une liste écrite à la main — un élève neuf (compte jetable `matrix.<parcours>@`)
 * fait ce que fait un élève : il s'inscrit au parcours depuis la page du niveau, ouvre une
 * matière depuis son tableau de bord, lit le cours d'un chapitre, lance une mission
 * (passant d'abord le quiz de compréhension quand la porte scolaire le demande), la joue
 * juste, et voit son résultat et ses gains. Tout le long : aucune erreur de page, de
 * console, aucune réponse ≥ 400 (`watchPageHealth`).
 *
 * Bornée : UN chapitre et UNE mission par parcours (la plus courte jouable). Un parcours
 * que le catalogue de TEST ne garnit pas est couvert au niveau de sa page seulement — et
 * le test le dit dans son titre et ses annotations, il ne passe pas pour couvert.
 *
 * Où elle tourne : projet Playwright `matrix-chromium`, dans `e2e-auth.yml` quand
 * `parcours_matrix` est vrai — le nightly le demande, un dispatch peut le demander. Pas
 * dans le chemin d'une PR : une dizaine de minutes de navigateur sur la base de TEST à
 * file unique, pour un signal qui ne dépend pas du diff.
 */
const MATRIX: MatrixParcours[] = await loadParcoursMatrix(createAdminDb().client);

test.describe("Matrice des parcours — un élève traverse chaque parcours disponible", () => {
  test("le catalogue de TEST offre des parcours, et au moins un se joue de bout en bout", () => {
    const full = MATRIX.filter((p) => p.plan).map((p) => p.id);
    const pageOnly = MATRIX.filter((p) => !p.plan).map((p) => p.id);
    test.info().annotations.push(
      { type: "parcours disponibles", description: String(MATRIX.length) },
      {
        type: "parcours joués de bout en bout",
        description: `${full.length} : ${full.join(", ")}`,
      },
      {
        type: "parcours sans contenu en TEST (page du niveau seulement)",
        description: `${pageOnly.length} : ${pageOnly.join(", ")}`,
      },
    );
    expect(MATRIX.length).toBeGreaterThan(0);
    expect(full.length).toBeGreaterThan(0);
  });

  for (const parcours of MATRIX) {
    const { plan } = parcours;

    if (!plan) {
      test(`${parcours.id} — sans contenu en TEST : la page du niveau se lit, sans inscription offerte`, async ({
        page,
        auth,
        adminDb,
      }) => {
        test.setTimeout(150_000);
        test
          .info()
          .annotations.push({ type: "couverture", description: "page du niveau seulement" });
        const health = watchPageHealth(page);
        const niveau = new NiveauPage(page);
        const email = matrixEmail(parcours.id);
        await ensureFreshStudent(adminDb.client, email, E2E_PASSWORD);
        await auth.login(email, E2E_PASSWORD, /\/onboarding/);

        await niveau.goto(parcours.id);
        await expect(niveau.heading).toBeVisible({ timeout: 20_000 });
        await expect(niveau.empty).toBeVisible();
        // Pas de matière → aucune inscription possible (`canChoose`), et pas de cul-de-sac.
        await expect(niveau.choose).toHaveCount(0);
        health.expectClean("page du niveau");
      });
      continue;
    }

    test(`${parcours.id} — inscription → matière → cours → mission → résultat et gains`, async ({
      page,
      auth,
      dashboard,
      quest,
      adminDb,
    }) => {
      // Quiz (≈ 5 questions) puis mission (≈ 6), chacune ≥ 4,5 s pour franchir le plancher
      // anti-farm : sans lui la tentative ne rapporte rien et « ses gains » ne se voient pas.
      test.setTimeout(300_000);
      const health = watchPageHealth(page);
      const niveau = new NiveauPage(page);
      const reader = new LessonReaderPage(page);
      const email = matrixEmail(parcours.id);
      const userId = await ensureFreshStudent(adminDb.client, email, E2E_PASSWORD);
      const before = await adminDb.profileStats(userId);

      await test.step("connexion d'un élève sans parcours", async () => {
        await auth.login(email, E2E_PASSWORD, /\/onboarding/);
      });

      await test.step("inscription au parcours depuis la page du niveau", async () => {
        await niveau.goto(parcours.id);
        await expect(niveau.choose).toBeVisible({ timeout: 20_000 });
        await niveau.choose.click();
        await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
        await expect(dashboard.statXp).toBeVisible({ timeout: 20_000 });
        const { data } = await adminDb.client
          .from("profiles")
          .select("current_parcours_id")
          .eq("id", userId)
          .single();
        expect(data?.current_parcours_id).toBe(parcours.id);
        health.expectClean("inscription + tableau de bord");
      });

      await test.step("la matière, ouverte depuis le tableau de bord", async () => {
        const card = page.locator(`a[href="/matiere/${plan.subjectId}"]`).first();
        await expect(card).toBeVisible({ timeout: 20_000 });
        await card.click();
        await page.waitForURL(new RegExp(`/matiere/${plan.subjectId}`), { timeout: 30_000 });
        await expect(page.locator(`a[href="/chapitre/${plan.chapterId}"]`).first()).toBeVisible({
          timeout: 20_000,
        });
        health.expectClean("matière");
      });

      await test.step("le cours du chapitre", async () => {
        await page.locator(`a[href="/chapitre/${plan.chapterId}"]`).first().click();
        await page.waitForURL(new RegExp(`/chapitre/${plan.chapterId}`), { timeout: 30_000 });
        await expect(reader.heading).toBeVisible({ timeout: 20_000 });
        await expect(reader.content).toBeVisible();
        health.expectClean("cours");
      });

      await test.step("la mission (après le quiz de compréhension si la porte le demande)", async () => {
        await quest.goto(plan.mission.id);
        await expect(quest.options.first().or(quest.quizLock)).toBeVisible({ timeout: 30_000 });
        if (await quest.quizLock.isVisible()) {
          expect(plan.quiz, "porte de quiz sans quiz jouable dans le chapitre").not.toBeNull();
          await quest.goto(plan.quiz!.id);
          await quest.answerAllCorrectly(plan.quiz!.key);
          await expect(quest.score).toBeVisible({ timeout: 20_000 });
          await quest.goto(plan.mission.id);
          await expect(quest.options.first()).toBeVisible({ timeout: 30_000 });
        }
        await quest.answerAllCorrectly(plan.mission.key);
        health.expectClean("mission");
      });

      await test.step("le résultat et les gains", async () => {
        await expect(quest.score).toBeVisible({ timeout: 20_000 });
        await expect(quest.score).toContainText("100");
        await expect(quest.rewards).toBeVisible();
        await expect
          .poll(async () => (await adminDb.profileStats(userId)).xp, { timeout: 20_000 })
          .toBeGreaterThan(before.xp);
        health.expectClean("résultat");
      });
    });
  }
});
