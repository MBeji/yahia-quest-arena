// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  getClientIp,
  guardRequest,
  isAllowedCrawler,
  isBlockedUserAgent,
  RATE_LIMIT_MAX_REQUESTS,
} from "../bot-guard";

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

describe("isBlockedUserAgent", () => {
  it("blocks declared AI/LLM crawlers", () => {
    expect(
      isBlockedUserAgent("Mozilla/5.0 (compatible; GPTBot/1.1; +https://openai.com/gptbot)"),
    ).toBe(true);
    expect(isBlockedUserAgent("ClaudeBot/1.0")).toBe(true);
    expect(isBlockedUserAgent("CCBot/2.0 (https://commoncrawl.org/faq/)")).toBe(true);
  });

  it("blocks generic scraping tools", () => {
    expect(isBlockedUserAgent("python-requests/2.31.0")).toBe(true);
    expect(isBlockedUserAgent("curl/8.4.0")).toBe(true);
    expect(isBlockedUserAgent("Scrapy/2.11 (+https://scrapy.org)")).toBe(true);
  });

  it("allows real browsers", () => {
    expect(isBlockedUserAgent(BROWSER_UA)).toBe(false);
  });

  it("never blocks allowlisted search/social crawlers", () => {
    expect(
      isBlockedUserAgent(
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ),
    ).toBe(false);
    expect(
      isBlockedUserAgent("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"),
    ).toBe(false);
    expect(isAllowedCrawler("facebookexternalhit/1.1")).toBe(true);
  });

  it("does not hard-block a missing User-Agent", () => {
    expect(isBlockedUserAgent(null)).toBe(false);
    expect(isBlockedUserAgent("")).toBe(false);
  });
});

describe("getClientIp", () => {
  it("reads the first x-forwarded-for hop", () => {
    expect(getClientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 70.41.3.18" }))).toBe(
      "203.0.113.5",
    );
  });

  it("falls back to x-real-ip then cf-connecting-ip", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(getClientIp(new Headers({ "cf-connecting-ip": "198.51.100.9" }))).toBe("198.51.100.9");
  });

  it("returns null without proxy headers", () => {
    expect(getClientIp(new Headers())).toBeNull();
  });
});

describe("guardRequest", () => {
  it("403s a blocked agent", () => {
    const res = guardRequest(
      new Request("https://x.tn/programme", { headers: { "user-agent": "GPTBot/1.1" } }),
    );
    expect(res?.status).toBe(403);
  });

  it("lets a normal browser through", () => {
    const res = guardRequest(
      new Request("https://x.tn/programme", {
        headers: { "user-agent": BROWSER_UA, "x-forwarded-for": "192.0.2.50" },
      }),
    );
    expect(res).toBeNull();
  });

  it("429s an IP over the burst limit", () => {
    const ip = "192.0.2.123";
    let last: Response | null = null;
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS + 5; i++) {
      last = guardRequest(
        new Request("https://x.tn/programme", {
          headers: { "user-agent": BROWSER_UA, "x-forwarded-for": ip },
        }),
      );
    }
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).toBe("60");
  });
});

// Stabilisation 2026-12 (S1) — la moitié des sessions arrivent du navigateur intégré de Facebook.
// Aucun de ces agents n'était dans un test : une sous-chaîne de plus dans une liste noire
// (« fb », « okhttp », « wv »…) aurait fermé la porte à la moitié du trafic sans qu'aucun gate ne
// tombe. Agents RÉELS, tels que les applications les envoient.
describe("guardRequest — les navigateurs intégrés et les aperçus de lien passent", () => {
  const ANDROID_WEBVIEW =
    "Mozilla/5.0 (Linux; Android 13; SM-A546B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.134 Mobile Safari/537.36";
  const IOS_WEBVIEW =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90";

  it.each([
    [
      "Facebook iOS",
      `${IOS_WEBVIEW} [FBAN/FBIOS;FBAV/470.0.0.38.105;FBBV/614233621;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5.1;FBSS/3;FBID/phone;FBLC/fr_FR;FBOP/5]`,
    ],
    ["Facebook Android", `${ANDROID_WEBVIEW} [FB_IAB/FB4A;FBAV/470.0.0.41.83;]`],
    [
      "Instagram Android",
      `${ANDROID_WEBVIEW} Instagram 338.0.0.36.118 Android (33/13; 450dpi; 1080x2340; samsung; SM-A546B; a54x; s5e8835; fr_FR; 613067573)`,
    ],
    [
      "Instagram iOS",
      `${IOS_WEBVIEW} Instagram 338.0.2.26.83 (iPhone14,5; iOS 17_5_1; fr_FR; fr; scale=3.00; 1170x2532; 614064327)`,
    ],
    [
      "Messenger iOS",
      `${IOS_WEBVIEW} [FBAN/MessengerForiOS;FBAV/465.0.0.39.108;FBBV/611093217;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5.1;FBSS/3;FBLC/fr_FR;FBOP/5]`,
    ],
    ["Messenger Android", `${ANDROID_WEBVIEW} [FB_IAB/Orca-Android;FBAV/465.0.0.44.109;]`],
    [
      "TikTok Android",
      `${ANDROID_WEBVIEW} trill_350003 JsSdk/1.0 NetType/4G Channel/googleplay AppName/musical_ly app_version/35.0.3 ByteLocale/fr ByteFullLocale/fr-FR Region/TN BytedanceWebview/d8a21c6`,
    ],
    // Les robots d'APERÇU : les refuser casserait la carte d'un lien partagé.
    [
      "aperçu Facebook",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    ],
    ["aperçu Facebook (Facebot)", "Facebot"],
    ["aperçu WhatsApp", "WhatsApp/2.23.20.0 A"],
  ])("%s", (_name, userAgent) => {
    const response = guardRequest(
      new Request("https://x.tn/", {
        headers: { "user-agent": userAgent, "x-forwarded-for": "192.0.2.77" },
      }),
    );
    expect(response).toBeNull();
    expect(isBlockedUserAgent(userAgent)).toBe(false);
  });
});
