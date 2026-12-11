import { test, expect } from "../fixtures";
import { E2E_PASSWORD } from "../helpers/env";
import { ensureFreshStudent, loadParcoursMatrix } from "../helpers/parcours-matrix";
import { AuthPage } from "../pages/auth.page";

/**
 * DEUX ÉLÈVES SUCCESSIFS SUR LE MÊME APPAREIL (stabilisation S4d, 2026-12-11).
 *
 * Un poste de famille : l'aîné se déconnecte, le cadet se connecte DANS LE MÊME ONGLET, sans
 * rechargement — c'est là que le cache en mémoire de l'application pourrait servir au second ce
 * qu'il gardait du premier. La garde : à aucun instant de l'arrivée du second, puis sur chaque
 * onglet qu'il ouvre, l'écran ne porte le nom ou l'XP du premier. Entre les deux, le serveur
 * renomme l'aîné : ses anciennes marques ne peuvent plus venir que d'un cache.
 *
 * Deux comptes JETABLES (projet TEST, service-role), aux marques uniques : la déconnexion
 * révoque les sessions du compte, elle ne doit pas toucher les comptes semés que d'autres
 * specs partagent. Les mémoires d'appareil (brouillons, tests de niveau) sont gardées par S1
 * (`account-memory.ts`) — pas ici.
 */
const FIRST = { email: "deux-eleves.aine@e2e.xpscholars.test", name: "Aine Sentinelle" };
const SECOND = { email: "deux-eleves.cadet@e2e.xpscholars.test", name: "Cadet Temoin" };
/** Ce qui n'appartient qu'à l'aîné : son nom et son XP (4 321). */
const FIRST_MARKS = /Aine Sentinelle|4[\s\u202f\u00a0]?321/;

test("deux élèves successifs : le second ne voit rien du premier", async ({ page, adminDb }) => {
  test.setTimeout(240_000);
  const matrix = await loadParcoursMatrix(adminDb.client);
  const parcours = matrix.find((p) => p.plan)?.id;
  expect(parcours, "aucun parcours jouable dans le catalogue de TEST").toBeTruthy();

  const firstId = await ensureFreshStudent(adminDb.client, FIRST.email, E2E_PASSWORD);
  const secondId = await ensureFreshStudent(adminDb.client, SECOND.email, E2E_PASSWORD);
  await adminDb.client
    .from("profiles")
    .update({ display_name: FIRST.name, xp: 4321, current_parcours_id: parcours })
    .eq("id", firstId);
  await adminDb.client
    .from("profiles")
    .update({ display_name: SECOND.name, current_parcours_id: parcours })
    .eq("id", secondId);

  // L'aîné se connecte, voit son espace, puis rend le poste.
  await new AuthPage(page).login(FIRST.email, E2E_PASSWORD);
  await expect(page.getByText(FIRST.name).first()).toBeVisible({ timeout: 20_000 });
  await page.goto("/parametrage");
  await expect(async () => {
    await page.getByTestId("settings-sign-out").click();
    await expect(page).toHaveURL(/\/$/, { timeout: 3000 });
  }).toPass({ timeout: 30_000 });

  // Le serveur oublie les marques de l'aîné : une lecture FRAÎCHE (classement compris) ne peut
  // plus les montrer — si elles reparaissent, elles viennent de ce que l'appareil a gardé.
  await adminDb.client
    .from("profiles")
    .update({ display_name: "Ancien Compte", xp: 0 })
    .eq("id", firstId);

  // Le cadet se connecte depuis l'accueil, sans recharger la page.
  await page.getByTestId("header-login").click();
  await page.waitForURL(/\/auth/);
  const auth = new AuthPage(page);
  await auth.email.fill(SECOND.email);
  await auth.password.fill(E2E_PASSWORD);
  await auth.submit.click();

  const leaks: string[] = [];
  const watch = async (step: string, ms: number): Promise<void> => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const text = await page
        .locator("body")
        .innerText()
        .catch(() => "");
      const found = text.match(FIRST_MARKS);
      if (found) leaks.push(`${step} (${new URL(page.url()).pathname}) : « ${found[0]} »`);
      await page.waitForTimeout(150);
    }
  };

  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await watch("arrivée du cadet", 3000);
  await expect(page.getByText(SECOND.name).first()).toBeVisible({ timeout: 20_000 });
  // Navigation interne par les onglets de l'élève : chaque écran lu par le cache de
  // l'application (le classement compris : l'aîné y porte désormais son nouveau nom).
  for (const to of ["/parcours", "/arene", "/dashboard"]) {
    await page.locator(`a[href="${to}"]`).first().click();
    await page.waitForURL(new RegExp(`${to}(\\?|$)`), { timeout: 20_000 });
    await watch(`onglet ${to}`, 2000);
  }
  expect(leaks, `le cadet a vu une donnée de l'aîné :\n${leaks.join("\n")}`).toEqual([]);
});
