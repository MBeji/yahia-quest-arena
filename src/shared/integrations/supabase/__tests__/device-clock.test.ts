// @vitest-environment node
import { describe, expect, it } from "vitest";
import { alignExpiryToDeviceClock } from "@/shared/integrations/supabase/device-clock";

// L'instant RÉEL de l'émission du jeton, lu sur l'horloge du serveur.
const SERVER_NOW_S = 1_796_148_634;
const HOUR_S = 3600;

/** Ce que rend `/auth/v1/token` : une durée, ET un instant absolu lu sur l'horloge du serveur. */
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

/** La décision d'auth-js (`__loadSession`) : rafraîchir si moins de 90 s restent, d'après l'appareil. */
function deviceBelievesExpired(expiresAt: number, deviceNowS: number): boolean {
  return expiresAt * 1000 - deviceNowS * 1000 < 90_000;
}

describe("alignExpiryToDeviceClock", () => {
  it("pose l'expiration sur l'horloge de l'appareil : maintenant + durée", () => {
    const deviceNowS = SERVER_NOW_S - HOUR_S; // l'appareil retarde d'une heure
    const aligned = alignExpiryToDeviceClock(sessionBody(), deviceNowS * 1000) as {
      expires_at: number;
    };
    expect(aligned.expires_at).toBe(deviceNowS + HOUR_S);
  });

  it("LA PANNE MESURÉE : horloge en retard d'une heure, jeton mort depuis 22 min", () => {
    // Prod, 2026-12-01 17:56 UTC : le poste envoyait un jeton expiré depuis 22 minutes.
    const skewS = HOUR_S;
    const deviceAtIssue = SERVER_NOW_S - skewS;
    const deviceLater = deviceAtIssue + HOUR_S + 22 * 60; // 22 min APRÈS la mort réelle du jeton

    // Avant : l'instant du serveur, comparé à l'horloge de l'appareil — « encore 38 minutes ».
    const serverExpiry = sessionBody().expires_at as number;
    expect(deviceBelievesExpired(serverExpiry, deviceLater)).toBe(false);

    // Après : l'appareil sait que le jeton est mort, donc `getSession()` rafraîchit.
    const aligned = alignExpiryToDeviceClock(sessionBody(), deviceAtIssue * 1000) as {
      expires_at: number;
    };
    expect(deviceBelievesExpired(aligned.expires_at, deviceLater)).toBe(true);
  });

  it("horloge en AVANCE d'une heure : un jeton neuf n'est plus cru périmé", () => {
    const deviceAtIssue = SERVER_NOW_S + HOUR_S;
    const serverExpiry = sessionBody().expires_at as number;
    // Avant : périmé dès la réception — chaque appel déclenchait un rafraîchissement.
    expect(deviceBelievesExpired(serverExpiry, deviceAtIssue)).toBe(true);

    const aligned = alignExpiryToDeviceClock(sessionBody(), deviceAtIssue * 1000) as {
      expires_at: number;
    };
    expect(deviceBelievesExpired(aligned.expires_at, deviceAtIssue)).toBe(false);
    expect(deviceBelievesExpired(aligned.expires_at, deviceAtIssue + HOUR_S - 60)).toBe(true);
  });

  it("horloge juste : rien ne change", () => {
    const aligned = alignExpiryToDeviceClock(sessionBody(), SERVER_NOW_S * 1000);
    expect(aligned).toEqual(sessionBody());
  });

  it.each([
    ["pas un objet", "texte"],
    ["null", null],
    ["un tableau", [1, 2]],
    ["pas de jeton", { expires_in: 3600, user: { id: "u-1" } }],
    ["durée absente", { access_token: "a.b.c" }],
    ["durée illisible", { access_token: "a.b.c", expires_in: "3600" }],
    ["durée nulle", { access_token: "a.b.c", expires_in: 0 }],
  ])("rend le MÊME objet quand il n'y a rien à recaler — %s", (_label, body) => {
    expect(alignExpiryToDeviceClock(body, 1_000)).toBe(body);
  });
});
