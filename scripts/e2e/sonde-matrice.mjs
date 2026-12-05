// Sonde de matrice d'affichage (stabilisation 2026-12, axe S4) — outil d'AUDIT, pas un test.
// Visite chaque route × langue × format et relève : statut, <html dir lang>, erreurs console et
// pageerror, réponses ≥ 400, axe-core (WCAG 2 A/AA, serious/critical), débordement horizontal.
// Mode d'emploi : docs/stabilisation-2026-12/parcours-affichage.md § Harnais.
//   OUT=/tmp/sonde ROUTES="/,/programme" [LOCALES=fr,ar,en] [VPS=m,t,d] [STATE=état.json] \
//   [SHOTS=1] [BASE=http://127.0.0.1:8080] [CHROMIUM=/opt/pw-browsers/chromium] \
//   node scripts/e2e/sonde-matrice.mjs
// ⚠️ Jamais contre la prod connectée : un serveur local branché sur le projet de TEST.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
const BASE = process.env.BASE ?? "http://127.0.0.1:8080";
const OUT = process.env.OUT;
const routes = (process.env.ROUTES ?? "").split(",").filter(Boolean);
const locales = (process.env.LOCALES ?? "fr,ar,en").split(",");
const vps = { m: [360, 740], t: [768, 1024], d: [1280, 800] };
const vpSel = (process.env.VPS ?? "m,t,d").split(",");
const shots = process.env.SHOTS === "1";
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const results = [];
const links = new Set();
for (const loc of locales)
  for (const v of vpSel) {
    const ctx = await browser.newContext({
      storageState: process.env.STATE || undefined,
      viewport: { width: vps[v][0], height: vps[v][1] },
      reducedMotion: "reduce",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36",
    });
    await ctx.addCookies([{ name: "xp-scholars-locale", value: loc, url: BASE }]);
    for (const r of routes) {
      const page = await ctx.newPage();
      const rec = {
        route: r,
        loc,
        v,
        console: [],
        failed: [],
        axe: [],
        overflow: null,
        dir: null,
        status: null,
      };
      page.on("console", (m) => {
        if (m.type() === "error") rec.console.push(m.text().slice(0, 300));
      });
      page.on("pageerror", (e) => rec.console.push("PAGEERROR " + e.message.slice(0, 300)));
      page.on("response", (res) => {
        if (res.status() >= 400) rec.failed.push(res.status() + " " + res.url().slice(0, 160));
      });
      page.on("requestfailed", (q) => {
        const f = q.failure()?.errorText ?? "";
        if (!f.includes("ABORTED")) rec.failed.push("FAIL " + f + " " + q.url().slice(0, 160));
      });
      try {
        const resp = await page.goto(BASE + r, { waitUntil: "networkidle", timeout: 45000 });
        rec.status = resp?.status();
        await page.waitForTimeout(500);
        rec.dir = await page.evaluate(
          () => document.documentElement.dir + "/" + document.documentElement.lang,
        );
        rec.overflow = await page.evaluate(() => {
          const d = document.documentElement;
          const ov = d.scrollWidth - d.clientWidth;
          if (ov <= 2) return null;
          return {
            ov,
            off: [...document.body.querySelectorAll("*")]
              .map((el) => ({ el, r: el.getBoundingClientRect() }))
              .filter(({ r }) => r.width > 0 && (r.right > d.clientWidth + 2 || r.left < -2))
              .slice(0, 5)
              .map(
                ({ el, r }) =>
                  `${el.tagName} .${(el.getAttribute("class") || "").slice(0, 80)} [${Math.round(r.left)},${Math.round(r.right)}]`,
              ),
          };
        });
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        rec.axe = axe.violations
          .filter((x) => x.impact === "serious" || x.impact === "critical")
          .map(
            (x) =>
              `${x.id}(${x.impact}) x${x.nodes.length}: ${x.nodes
                .slice(0, 3)
                .map(
                  (n) =>
                    n.target.join(" ") +
                    " :: " +
                    (n.failureSummary || "").split("\n").slice(1, 2).join("").slice(0, 140),
                )
                .join(" | ")}`,
          );
        for (const h of await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href"))))
          if (h && h.startsWith("/")) links.add(h.split("#")[0]);
        if (shots)
          await page.screenshot({
            path: `${OUT}/${r.replace(/[^a-z0-9]/gi, "_")}-${loc}-${v}.png`,
            fullPage: true,
          });
      } catch (e) {
        rec.console.push("NAV " + e.message.slice(0, 200));
      }
      results.push(rec);
      await page.close();
    }
    await ctx.close();
  }
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${OUT}/links.json`, JSON.stringify([...links].sort(), null, 1));
for (const r of results) {
  const bad = r.console.length || r.failed.length || r.axe.length || r.overflow;
  console.log(`${bad ? "✗" : "✓"} ${r.route} ${r.loc} ${r.v} [${r.status} ${r.dir}]`);
  if (bad) {
    for (const k of ["console", "failed", "axe"])
      for (const x of r[k]) console.log("   " + k + ": " + x);
    if (r.overflow) console.log("   overflow: " + JSON.stringify(r.overflow));
  }
}
