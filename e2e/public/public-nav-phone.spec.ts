import { test, expect } from "../fixtures";
import { expectNoHorizontalOverflow } from "../helpers/viewports";

/**
 * LA RANGÉE DE NAVIGATION DU VISITEUR, À 360 PX, DANS LES TROIS LANGUES (stabilisation S4d).
 *
 * Sous `xl`, les liens du catalogue défilent sur UNE rangée et le bord en coupe un — c'est
 * voulu (le lien coupé dit qu'il y en a d'autres). Mais le lien coupé était « Test de niveau »,
 * la porte d'entrée partageable : « Test de n… », « Placement te… », « اختبار المستو ».
 * Garde : à 360 px, le lien du test de niveau se lit ENTIER — sa boîte tient dans la partie
 * visible de la rangée, hors du fondu de fin (1,75 rem, `.scroll-fade-end`) — et la page ne
 * défile pas à l'horizontale, en LTR comme en RTL.
 */
const FADE_PX = 28;

for (const locale of ["fr", "en", "ar"] as const) {
  test(`rangée de navigation à 360 px — ${locale} : le test de niveau n'est pas coupé`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: "xp-scholars-locale", value: locale, url: baseURL }]);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");

    const link = page.getByTestId("phone-nav-placement");
    await expect(link).toBeVisible();
    // La boîte du TEXTE (pas celle du lien, dont le remplissage peut entrer dans le fondu sans
    // rien cacher) contre la boîte visible de la rangée.
    const { text, row } = await link.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      const r = (el.parentElement as HTMLElement).getBoundingClientRect();
      return { text: { left: t.left, right: t.right }, row: { left: r.left, right: r.right } };
    });
    if (locale === "ar") {
      // RTL : la rangée part de la droite, le fondu est à gauche.
      expect(text.left).toBeGreaterThanOrEqual(row.left + FADE_PX);
      expect(text.right).toBeLessThanOrEqual(row.right + 1);
    } else {
      expect(text.left).toBeGreaterThanOrEqual(row.left - 1);
      expect(text.right).toBeLessThanOrEqual(row.right - FADE_PX);
    }
    await expectNoHorizontalOverflow(page);
  });
}
