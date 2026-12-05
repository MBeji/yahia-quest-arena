// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { careForAuthResponse } from "@/shared/integrations/supabase/auth-fetch";
import {
  resetSessionEndForTests,
  sessionEndedByServer,
} from "@/shared/integrations/supabase/session-end";

const SERVER_NOW_S = 1_796_148_634;
const HOUR_S = 3600;
const REFRESH = "https://ref.supabase.co/auth/v1/token?grant_type=refresh_token";

function sessionBody(): Record<string, unknown> {
  return {
    access_token: "aaa.bbb.ccc",
    refresh_token: "rt",
    token_type: "bearer",
    expires_in: HOUR_S,
    expires_at: SERVER_NOW_S + HOUR_S,
    user: { id: "u-1" },
  };
}

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", "x-sb-test": "kept" },
    ...init,
  });
}

function answering(status: number): typeof fetch {
  return vi.fn().mockResolvedValue(new Response("{}", { status }));
}

/**
 * Le `fetch` du client tel que `client.ts` le compose : seules les adresses du service Auth passent
 * par le soin. Le branchement réel (chargement à la demande compris) est épinglé par
 * `client.test.ts` ; ici on teste le soin lui-même sur toutes ses entrées.
 */
function withAuthResponseCare(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await base(input, init);
    const href = (input as Request).url ?? String(input);
    return href.includes("/auth/v1/") ? careForAuthResponse(response, href) : response;
  };
}

beforeEach(() => {
  resetSessionEndForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("withAuthResponseCare — l'expiration sur l'horloge de l'appareil", () => {
  it("recale la session rendue par le service Auth", async () => {
    vi.useFakeTimers();
    const deviceNowS = SERVER_NOW_S - HOUR_S; // l'appareil retarde d'une heure
    vi.setSystemTime(deviceNowS * 1000);
    const base = vi.fn().mockResolvedValue(json(sessionBody()));

    const response = await withAuthResponseCare(base)(REFRESH, { method: "POST" });

    expect(base).toHaveBeenCalledWith(REFRESH, { method: "POST" });
    // Tout le reste de la session est intact.
    expect(await response.json()).toEqual({ ...sessionBody(), expires_at: deviceNowS + HOUR_S });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("x-sb-test")).toBe("kept");
    expect(sessionEndedByServer()).toBe(false);
  });

  it("accepte une URL et une Request en entrée", async () => {
    const base = vi.fn().mockImplementation(() => Promise.resolve(json(sessionBody())));
    const wrapped = withAuthResponseCare(base);
    const fromUrl = await wrapped(new URL("https://ref.supabase.co/auth/v1/token"));
    const fromRequest = await wrapped(new Request("https://ref.supabase.co/auth/v1/verify"));

    const now = Math.round(Date.now() / 1000);
    for (const response of [fromUrl, fromRequest]) {
      const body = (await response.json()) as { expires_at: number };
      expect(Math.abs(body.expires_at - (now + HOUR_S))).toBeLessThanOrEqual(2);
    }
  });

  it.each([
    ["une lecture PostgREST", "https://ref.supabase.co/rest/v1/profiles", json(sessionBody())],
    [
      "un refus du service Auth",
      "https://ref.supabase.co/auth/v1/token?grant_type=password",
      json({ code: 400, error_code: "invalid_credentials" }, { status: 400 }),
    ],
    [
      "une réponse Auth sans session",
      "https://ref.supabase.co/auth/v1/user",
      json({ id: "u-1", email: "x@e2e.test" }),
    ],
    [
      "une réponse qui n'est pas du JSON",
      "https://ref.supabase.co/auth/v1/token",
      new Response("<html>502</html>", { status: 200, headers: { "content-type": "text/html" } }),
    ],
    ["une URL illisible", "pas-une-url", json(sessionBody())],
  ])("rend telle quelle %s", async (_label, url, original) => {
    const base = vi.fn().mockResolvedValue(original);
    const response = await withAuthResponseCare(base)(url);
    expect(response).toBe(original);
    // Le corps n'a pas été consommé : l'appelant peut encore le lire.
    expect(response.bodyUsed).toBe(false);
  });

  it("laisse remonter une panne de transport — auth-js sait la classer", async () => {
    const base = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(withAuthResponseCare(base)(REFRESH)).rejects.toThrow("Failed to fetch");
    expect(sessionEndedByServer()).toBe(false);
  });
});

describe("withAuthResponseCare — le rafraîchissement refusé", () => {
  it.each([400, 401, 403])("le retient (%i), sans toucher à la réponse", async (status) => {
    const original = new Response("{}", { status });
    const response = await withAuthResponseCare(vi.fn().mockResolvedValue(original))(REFRESH, {
      method: "POST",
    });

    expect(sessionEndedByServer()).toBe(true);
    // auth-js lit la réponse d'origine.
    expect(response).toBe(original);
    expect(response.bodyUsed).toBe(false);
  });

  it.each([
    ["un rafraîchissement réussi", REFRESH, 200],
    ["une limitation de débit", REFRESH, 429],
    ["une panne du service", REFRESH, 503],
    ["un mauvais mot de passe", "https://ref.supabase.co/auth/v1/token?grant_type=password", 400],
    ["une lecture refusée", "https://ref.supabase.co/rest/v1/profiles", 401],
    ["une URL illisible", "pas-une-url", 400],
  ])("ne retient pas %s", async (_label, url, status) => {
    await withAuthResponseCare(answering(status))(url);
    expect(sessionEndedByServer()).toBe(false);
  });

  it("accepte une URL et une Request", async () => {
    await withAuthResponseCare(answering(400))(new URL(REFRESH));
    expect(sessionEndedByServer()).toBe(true);
    resetSessionEndForTests();
    await withAuthResponseCare(answering(400))(new Request(REFRESH, { method: "POST" }));
    expect(sessionEndedByServer()).toBe(true);
  });
});
