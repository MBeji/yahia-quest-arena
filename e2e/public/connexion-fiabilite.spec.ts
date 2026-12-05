import type { BrowserContext, Page, Route } from "@playwright/test";
import { test, expect } from "../fixtures";
import { fr } from "../../src/lib/i18n/fr";
import { ar } from "../../src/lib/i18n/ar";

/**
 * LA CONNEXION NE LAISSE PERSONNE DEHORS — stabilisation 2026-12, axe S1.
 *
 * Palier PUBLIC : pas de backend. Le service Auth est JOUÉ par interception réseau, ce qui permet de
 * lui faire dire ce qu'un vrai projet ne dit pas sur commande — refuser un rafraîchissement, tomber
 * en 503, perdre le réseau — et de fixer l'horloge de l'appareil. Les server fns, elles, sont
 * vraies : le serveur local refuse un jeton expiré exactement comme la production.
 *
 * Chaque test ici garde un défaut MESURÉ :
 *  - l'horloge en retard d'une heure (103 « Invalid token » en trente jours, un seul poste) ;
 *  - la session terminée par le serveur, qui renvoyait à la connexion sans un mot ;
 *  - le lien d'e-mail expiré, affiché en anglais sous l'étiquette « Google » ;
 *  - les navigateurs intégrés (Facebook, Instagram), la moitié du trafic.
 *
 * Tourne sur `public-chromium` ET `public-mobile` (Pixel 7) : c'est la colonne bureau/mobile de la
 * matrice. Les mêmes parcours contre un VRAI service Auth vivent dans `e2e/authed/`.
 */

const SUPABASE = "https://example.supabase.co";
const SESSION_KEY = "sb-example-auth-token";
const RETURN_KEY = "na9ra.returnTo.v1";
const OUTBOX_KEY = "nn:outbox:v1";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const HOUR_S = 3600;

const LOCALES = [
  { locale: "fr", t: fr, dir: "ltr" },
  { locale: "ar", t: ar, dir: "rtl" },
] as const;

const b64 = (value: unknown): string =>
  Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

/** Un jeton d'accès à la forme de ceux du projet (ES256). Sa signature est fausse, son `exp` est vrai. */
function accessToken(expS: number): string {
  const header = b64({ alg: "ES256", kid: "k1", typ: "JWT" });
  const payload = b64({
    sub: USER_ID,
    aud: "authenticated",
    role: "authenticated",
    iat: expS - HOUR_S,
    exp: expS,
  });
  return `${header}.${payload}.${b64("signature")}`;
}

const USER = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "eleve@e2e.test",
  app_metadata: {},
  user_metadata: {},
  identities: [{ id: "i-1" }],
  created_at: "2026-01-01T00:00:00Z",
};

/** Ce que rend le service Auth : une durée, et un instant absolu lu sur SON horloge. */
function serverSession(nowS: number) {
  return {
    access_token: accessToken(nowS + HOUR_S),
    refresh_token: `rt-${nowS}`,
    token_type: "bearer",
    expires_in: HOUR_S,
    expires_at: nowS + HOUR_S,
    user: USER,
  };
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: CORS,
    body: JSON.stringify(body),
  });
}

type AuthScript = {
  /** `/auth/v1/token?grant_type=refresh_token` */
  refresh?: (route: Route) => Promise<void>;
  /** `/auth/v1/token?grant_type=password` */
  password?: (route: Route) => Promise<void>;
  signup?: (route: Route) => Promise<void>;
  recover?: (route: Route) => Promise<void>;
};

/** Joue le projet Supabase. Rend le compteur des rafraîchissements demandés. */
async function playSupabase(
  context: BrowserContext,
  script: AuthScript = {},
): Promise<{ refreshes: () => number }> {
  let refreshes = 0;
  await context.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    const grant = url.searchParams.get("grant_type");

    if (url.pathname === "/auth/v1/token" && grant === "refresh_token") {
      refreshes += 1;
      if (script.refresh) return script.refresh(route);
      return json(route, 200, serverSession(Math.floor(Date.now() / 1000)));
    }
    if (url.pathname === "/auth/v1/token" && grant === "password" && script.password) {
      return script.password(route);
    }
    if (url.pathname === "/auth/v1/signup" && script.signup) return script.signup(route);
    if (url.pathname === "/auth/v1/recover" && script.recover) return script.recover(route);
    // Tout le reste (PostgREST, `/auth/v1/user`…) : le projet factice ne connaît personne.
    return json(route, 401, { code: "PGRST301", message: "no backend in this tier" });
  });
  return { refreshes: () => refreshes };
}

async function useLocale(context: BrowserContext, locale: string, baseURL: string): Promise<void> {
  await context.addCookies([{ name: "xp-scholars-locale", value: locale, url: baseURL }]);
}

/** Pose une session dans la mémoire de l'appareil AVANT le premier script de la page. */
async function seedSession(
  context: BrowserContext,
  session: Record<string, unknown>,
  extra: Record<string, string> = {},
): Promise<void> {
  await context.addInitScript(
    ([key, value, more]) => {
      try {
        if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
        for (const [k, v] of Object.entries(more)) {
          if (!window.localStorage.getItem(k)) window.localStorage.setItem(k, v);
        }
      } catch {
        // Stockage refusé : le test qui s'en sert le verra.
      }
    },
    [SESSION_KEY, JSON.stringify(session), extra] as const,
  );
}

/** Les refus d'authentification que la page a racontés à la boîte noire. */
function watchRefusals(page: Page): string[] {
  const refusals: string[] = [];
  page.on("request", (request) => {
    if (!request.url().includes("/api/client-log")) return;
    const body = request.postData() ?? "";
    if (body.includes("Unauthorized")) refusals.push(body);
  });
  return refusals;
}

async function submitLogin(page: Page): Promise<void> {
  // L'hydratation pose le gestionnaire du formulaire : on rejoue le geste jusqu'à ce que la
  // requête parte (même raison que `AuthPage.attemptLogin`).
  await expect(async () => {
    await page.locator("#auth-email").fill("eleve@e2e.test");
    await page.locator("#auth-password").fill("un-mot-de-passe");
    await Promise.all([
      page.waitForRequest((r) => r.url().includes("/auth/v1/token"), { timeout: 5_000 }),
      page.locator('button[type="submit"]').click(),
    ]);
  }).toPass({ timeout: 60_000 });
}

// ---------------------------------------------------------------------------
// 1. L'horloge de l'appareil
// ---------------------------------------------------------------------------
test.describe("horloge de l'appareil en retard d'une heure", () => {
  test("le jeton mort est remplacé AVANT d'être envoyé : aucun refus", async ({
    context,
    page,
  }) => {
    const realNowS = Math.floor(Date.now() / 1000);
    const deviceNowS = realNowS - HOUR_S;
    // Un jeton reçu il y a 1 h 22 : mort depuis 22 minutes — le relevé de production du
    // 2026-12-01. Son expiration est comptée sur l'horloge de l'appareil, comme le client la pose.
    const deadSince = 22 * 60;
    await seedSession(context, {
      ...serverSession(realNowS - HOUR_S - deadSince),
      expires_at: deviceNowS - deadSince,
    });
    const supabase = await playSupabase(context);
    await page.clock.install({ time: new Date(deviceNowS * 1000) });
    const refusals = watchRefusals(page);

    await page.goto("/dashboard");

    await expect.poll(() => supabase.refreshes(), { timeout: 30_000 }).toBeGreaterThanOrEqual(1);
    // Le temps que les lectures du tableau de bord partent — avec le jeton neuf.
    await page.waitForTimeout(3_000);
    expect(refusals, "aucun jeton mort n'a été envoyé au serveur").toEqual([]);
  });

  test("une session rafraîchie expire dans une heure SUR L'APPAREIL, pas dans deux", async ({
    context,
    page,
  }) => {
    const realNowS = Math.floor(Date.now() / 1000);
    const deviceNowS = realNowS - HOUR_S;
    // Session héritée d'avant le correctif : son expiration est l'instant du SERVEUR. L'appareil la
    // croit bonne encore 38 minutes ; le serveur la refuse, le client force un jeton neuf.
    await seedSession(context, serverSession(realNowS - HOUR_S - 22 * 60));
    const supabase = await playSupabase(context);
    await page.clock.install({ time: new Date(deviceNowS * 1000) });

    await page.goto("/dashboard");
    await expect.poll(() => supabase.refreshes(), { timeout: 30_000 }).toBeGreaterThanOrEqual(1);

    const remainingOnDevice = () =>
      page.evaluate((key) => {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { expires_at: number; refresh_token: string };
        if (!stored.refresh_token.startsWith("rt-")) return null;
        return stored.expires_at - Math.round(Date.now() / 1000);
      }, SESSION_KEY);

    // Le service Auth a répondu « expire à <son heure> + 1 h », soit 2 h sur cet appareil. Comptée
    // sur l'horloge de l'appareil, la durée de vie est d'une heure — la vraie.
    await expect
      .poll(async () => (await remainingOnDevice()) ?? 0, { timeout: 15_000 })
      .toBeGreaterThan(HOUR_S - 120);
    expect(await remainingOnDevice()).toBeLessThanOrEqual(HOUR_S);
    // Le refus d'un jeton déjà remplacé ne force pas un second jeton neuf.
    await page.waitForTimeout(3_000);
    expect(supabase.refreshes()).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 2. La session terminée par le serveur
// ---------------------------------------------------------------------------
for (const { locale, t, dir } of LOCALES) {
  test.describe(`session terminée par le serveur — ${locale}`, () => {
    test("retour à la connexion, avec le message et la page quittée", async ({
      context,
      page,
      baseURL,
    }) => {
      const nowS = Math.floor(Date.now() / 1000);
      const pending = JSON.stringify([{ clientId: "quest.submit:s-1", payload: { a: 1 } }]);
      await useLocale(context, locale, baseURL!);
      // Jeton d'accès arrivé à terme, et jeton de rafraîchissement révoqué côté serveur.
      await seedSession(
        context,
        { ...serverSession(nowS - HOUR_S - 60), expires_at: nowS - 60 },
        { [OUTBOX_KEY]: pending },
      );
      await playSupabase(context, {
        refresh: (route) =>
          json(route, 400, {
            code: 400,
            error_code: "refresh_token_not_found",
            msg: "Invalid Refresh Token: Refresh Token Not Found",
          }),
      });

      await page.goto("/quest/ex-1?variant=recall");

      await expect(page).toHaveURL(/\/auth\?mode=login/, { timeout: 30_000 });
      await expect(page.getByTestId("auth-session-expired")).toHaveText(t.errors.sessionExpired);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.getByTestId("root-error-boundary")).toHaveCount(0);
      await expect(page.locator("#auth-email")).toBeVisible();

      const memory = await page.evaluate(
        ([returnKey, outboxKey]) => ({
          returnTo: window.localStorage.getItem(returnKey),
          outbox: window.localStorage.getItem(outboxKey),
        }),
        [RETURN_KEY, OUTBOX_KEY] as const,
      );
      expect(JSON.parse(memory.returnTo ?? "{}")).toMatchObject({
        path: "/quest/ex-1?variant=recall",
        reason: "expired",
      });
      // Les soumissions en attente ne partent pas avec la session.
      expect(memory.outbox).toBe(pending);
    });
  });
}

// ---------------------------------------------------------------------------
// 3. Les parcours de l'écran de connexion, dans les deux langues
// ---------------------------------------------------------------------------
for (const { locale, t, dir } of LOCALES) {
  test.describe(`écran de connexion — ${locale}`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      await useLocale(context, locale, baseURL!);
    });

    test("lien d'e-mail expiré : dit dans la langue de l'élève, pas en anglais", async ({
      context,
      page,
    }) => {
      await playSupabase(context);
      await page.goto(
        "/auth#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      );

      const alert = page.getByRole("alert").filter({ hasText: t.auth.resetInvalidTitle });
      await expect(alert.first()).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("body")).not.toContainText("Email link is invalid");
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
    });

    test("mauvais mot de passe : message traduit, on reste sur l'écran", async ({
      context,
      page,
    }) => {
      await playSupabase(context, {
        password: (route) =>
          json(route, 400, {
            code: 400,
            error_code: "invalid_credentials",
            msg: "Invalid login credentials",
          }),
      });
      await page.goto("/auth?mode=login");
      await submitLogin(page);

      await expect(
        page.getByRole("alert").filter({ hasText: t.auth.errorInvalidLogin }).first(),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/auth/);
    });

    test("service Auth en 503 : message traduit, bouton de nouveau utilisable", async ({
      context,
      page,
    }) => {
      await playSupabase(context, {
        password: (route) => json(route, 503, { message: "Service Unavailable" }),
      });
      await page.goto("/auth?mode=login");
      await submitLogin(page);

      await expect(
        page.getByRole("alert").filter({ hasText: t.auth.errorGeneric }).first(),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('button[type="submit"]')).toBeEnabled();
      await expect(page.getByTestId("root-error-boundary")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("Service Unavailable");
    });

    test("réseau coupé : « pas de réseau », pas « erreur d'authentification »", async ({
      context,
      page,
    }) => {
      await playSupabase(context, { password: (route) => route.abort("internetdisconnected") });
      await page.goto("/auth?mode=login");
      await submitLogin(page);

      await expect(
        page.getByRole("alert").filter({ hasText: t.errors.offline }).first(),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('button[type="submit"]')).toBeEnabled();
    });

    test("connexion réussie : on quitte l'écran de connexion", async ({ context, page }) => {
      await playSupabase(context, {
        password: (route) => json(route, 200, serverSession(Math.floor(Date.now() / 1000))),
      });
      await page.goto("/auth?mode=login");
      await submitLogin(page);

      await expect(page).not.toHaveURL(/\/auth/, { timeout: 30_000 });
      expect(
        await page.evaluate((key) => window.localStorage.getItem(key) !== null, SESSION_KEY),
      ).toBe(true);
    });

    test("inscription : l'écran « confirme ton e-mail »", async ({ context, page }) => {
      await playSupabase(context, { signup: (route) => json(route, 200, USER) });
      // La page est rechargée à chaque essai : un clic parti avant l'hydratation soumet le
      // formulaire nativement et perd `?mode=` — l'essai suivant doit repartir du bon écran.
      await expect(async () => {
        await page.goto("/auth?mode=signup");
        await page.waitForLoadState("networkidle");
        await page.locator("#auth-name").fill("Yasmine", { timeout: 5_000 });
        await page.locator("#auth-email").fill("eleve@e2e.test");
        await page.locator("#auth-password").fill("un-mot-de-passe");
        await Promise.all([
          page.waitForRequest((r) => r.url().includes("/auth/v1/signup"), { timeout: 5_000 }),
          page.locator('button[type="submit"]').click(),
        ]);
      }).toPass({ timeout: 60_000 });

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.auth.emailSentTitle);
    });

    test("mot de passe oublié : l'écran « lien envoyé »", async ({ context, page }) => {
      await playSupabase(context, { recover: (route) => json(route, 200, {}) });
      await expect(async () => {
        await page.goto("/auth?mode=forgot");
        await page.waitForLoadState("networkidle");
        await page.locator("#auth-email").fill("eleve@e2e.test");
        await Promise.all([
          page.waitForRequest((r) => r.url().includes("/auth/v1/recover"), { timeout: 5_000 }),
          page.locator('button[type="submit"]').click(),
        ]);
      }).toPass({ timeout: 60_000 });

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.auth.forgotSentTitle);
    });

    test("lien de réinitialisation périmé : l'écran le dit et propose d'en redemander un", async ({
      context,
      page,
    }) => {
      await playSupabase(context);
      await page.goto("/auth/reset");

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.auth.resetInvalidTitle, {
        timeout: 30_000,
      });
      await expect(page.getByRole("link", { name: t.auth.resetRequestNew })).toBeVisible();
    });
  });
}

// ---------------------------------------------------------------------------
// 4. Les navigateurs intégrés — la moitié du trafic arrive de Facebook
// ---------------------------------------------------------------------------
const IN_APP_BROWSERS = [
  {
    name: "Facebook iOS",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/FBIOS;FBAV/470.0.0.38.105;FBBV/614233621;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5.1;FBSS/3;FBID/phone;FBLC/fr_FR;FBOP/5;FBRV/616273822]",
  },
  {
    name: "Facebook Android",
    userAgent:
      "Mozilla/5.0 (Linux; Android 13; SM-A546B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.134 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.41.83;]",
  },
  {
    name: "Instagram Android",
    userAgent:
      "Mozilla/5.0 (Linux; Android 13; SM-A546B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.134 Mobile Safari/537.36 Instagram 338.0.0.36.118 Android (33/13; 450dpi; 1080x2340; samsung; SM-A546B; a54x; s5e8835; fr_FR; 613067573)",
  },
  {
    name: "Messenger iOS",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/MessengerForiOS;FBAV/465.0.0.39.108;FBBV/611093217;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5.1;FBSS/3;FBCR/;FBID/phone;FBLC/fr_FR;FBOP/5]",
  },
] as const;

for (const { name, userAgent } of IN_APP_BROWSERS) {
  test.describe(`navigateur intégré — ${name}`, () => {
    test.use({ userAgent });

    test("charge le site et se connecte, stockage local refusé", async ({ context, page }) => {
      // Le pire cas d'un navigateur intégré : `localStorage` et `sessionStorage` lèvent.
      await context.addInitScript(() => {
        const refuse = () => {
          throw new DOMException("The operation is insecure.", "SecurityError");
        };
        Object.defineProperty(window, "localStorage", { get: refuse, configurable: true });
        Object.defineProperty(window, "sessionStorage", { get: refuse, configurable: true });
      });
      await playSupabase(context, {
        password: (route) => json(route, 200, serverSession(Math.floor(Date.now() / 1000))),
      });

      // Le serveur ne le refuse pas (garde anti-robots) et la page s'affiche.
      const landing = await page.goto("/");
      expect(landing?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("root-error-boundary")).toHaveCount(0);

      const auth = await page.goto("/auth?mode=login");
      expect(auth?.status()).toBe(200);
      await submitLogin(page);

      // Sans stockage, la session vit dans la mémoire de l'onglet : la connexion aboutit quand même.
      await expect(page).not.toHaveURL(/\/auth/, { timeout: 30_000 });
      await expect(page.getByTestId("root-error-boundary")).toHaveCount(0);
    });
  });
}
