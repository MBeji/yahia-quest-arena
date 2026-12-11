import type { BrowserContext, Page } from "@playwright/test";

/**
 * Ce qu'un écran rendu montre de suspect, quelle que soit la langue — partagé par les
 * captures des écrans connectés (S4c) et celles des écrans du visiteur (S4d). La relecture
 * de langue reste humaine ; ceci relève seul ce qui se mesure :
 *  - `<html dir>` suit la langue (rtl en arabe) ;
 *  - aucun défilement horizontal de la page ;
 *  - avec `{ clipped: true }`, aucun texte COUPÉ par son conteneur (S4d) : un élément
 *    `overflow: hidden|clip` ou `text-overflow: ellipsis` dont le texte dépasse la largeur —
 *    « Test de n… ». Activé pour les écrans du visiteur ; sur les écrans connectés il relève
 *    encore des ellipses voulues ou non tranchées (carte Duels, noms d'articles de la
 *    boutique, titre du chapitre voisin — `parcours-affichage.md` § 9, reste) ;
 *  - aucune clé i18n brute ni gabarit `{n}` non rempli ;
 *  - aucun mot du vocabulaire payant (phase 100 % gratuite, AGENTS.md).
 */

/** Mots qu'aucun écran ne doit porter pendant la phase gratuite (FR, EN, AR). */
export const PAID_VOCABULARY =
  /premium|abonnement|abonné|payant|subscription|subscribe|\bpaid\b|اشتراك|مدفوع|بريميوم/i;

/** La langue de l'interface, posée avant le premier script (cookie + mémoire de l'appareil). */
export async function setLocale(
  context: BrowserContext,
  locale: string,
  baseURL: string,
): Promise<void> {
  await context.addCookies([{ name: "xp-scholars-locale", value: locale, url: baseURL }]);
  await context.addInitScript((value) => {
    try {
      window.localStorage.setItem("xp-scholars-locale", value);
    } catch {
      /* stockage indisponible : le cookie suffit */
    }
  }, locale);
}

/** Chaque entrée nomme l'écran. */
export async function inspectScreen(
  page: Page,
  screen: string,
  locale: string,
  { clipped = false }: { clipped?: boolean } = {},
): Promise<string[]> {
  const found = await page.evaluate((checkClipped) => {
    const out: {
      dir: string;
      overflow: number;
      keys: string[];
      templates: string[];
      clipped: string[];
      text: string;
    } = {
      dir: document.documentElement.getAttribute("dir") ?? "",
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      keys: [],
      templates: [],
      clipped: [],
      text: document.body.innerText,
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const s = (n.textContent ?? "").trim();
      if (!s) continue;
      // Une clé brute : `quest.xpLabel`, `public.niveau.choose` — pas un domaine.
      if (
        /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(s) &&
        (/[A-Z]/.test(s) || s.split(".").length > 2) &&
        !/\.(tn|com|org|net|fr)$/i.test(s)
      ) {
        out.keys.push(s);
      }
      if (/\{[a-zA-Z_]+\}/.test(s)) out.templates.push(s.slice(0, 120));
    }
    // Texte coupé : un élément visible qui rogne son propre texte à l'horizontale. Les
    // éléments réservés aux lecteurs d'écran (`sr-only`, 1 px) et les rangées qui DÉFILENT
    // (`overflow-x: auto|scroll`, voulues) ne comptent pas.
    for (const el of checkClipped
      ? Array.from(document.body.querySelectorAll<HTMLElement>("*"))
      : []) {
      if (el.clientWidth <= 2 || el.closest("[aria-hidden=true]")) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const clips =
        ["hidden", "clip"].includes(style.overflowX) || style.textOverflow === "ellipsis";
      if (!clips || el.scrollWidth <= el.clientWidth + 1) continue;
      const own = Array.from(el.childNodes)
        .filter((c) => c.nodeType === Node.TEXT_NODE)
        .map((c) => c.textContent ?? "")
        .join("")
        .trim();
      if (own) out.clipped.push(own.slice(0, 80));
    }
    return out;
  }, clipped);
  const problems: string[] = [];
  const wantDir = locale === "ar" ? "rtl" : "ltr";
  if ((found.dir || "ltr") !== wantDir) problems.push(`${screen}: <html dir="${found.dir}">`);
  if (found.overflow > 2) problems.push(`${screen}: défilement horizontal de ${found.overflow}px`);
  for (const c of found.clipped) problems.push(`${screen}: texte coupé « ${c} »`);
  for (const k of found.keys) problems.push(`${screen}: clé i18n brute « ${k} »`);
  for (const t of found.templates) problems.push(`${screen}: gabarit non rempli « ${t} »`);
  // Les noms d'affichage des comptes de TEST semés (« Premium Student », seed-test-users.mjs)
  // apparaissent au classement : donnée de banc, pas un texte de l'interface.
  const paid = found.text.replace(/Premium Student/g, "").match(PAID_VOCABULARY);
  if (paid) problems.push(`${screen}: vocabulaire payant « ${paid[0]} »`);
  return problems;
}
