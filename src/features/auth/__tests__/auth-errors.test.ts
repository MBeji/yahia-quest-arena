import { describe, expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { fr } from "@/lib/i18n/fr";
import { ar } from "@/lib/i18n/ar";
import { en } from "@/lib/i18n/en";
import { friendlyAuthError, isNetworkFailure } from "../auth-errors";

describe("friendlyAuthError — lien d'e-mail expiré (stabilisation 2026-12, S1)", () => {
  // Ce que Supabase pose dans l'URL de retour : `#error=access_denied&error_code=otp_expired
  // &error_description=Email+link+is+invalid+or+has+expired`. `auth.tsx` passe la description.
  const fromUrl = new Error("Email link is invalid or has expired");

  it.each([
    ["fr", fr],
    ["ar", ar],
    ["en", en],
  ] as const)("le dit dans la langue de l'élève — %s", (_locale, t) => {
    const shown = friendlyAuthError(t, fromUrl);
    expect(shown).toBe(t.auth.resetInvalidTitle);
    // La branche qui affichait l'anglais brut sous « Google » ne part que sur le message générique.
    expect(shown).not.toBe(t.auth.errorGeneric);
  });

  it("le reconnaît aussi à son code", () => {
    const err = Object.assign(new Error("Token has expired"), { code: "otp_expired" });
    expect(friendlyAuthError(fr, err)).toBe(fr.auth.resetInvalidTitle);
  });
});

describe("friendlyAuthError — réseau coupé", () => {
  it.each([
    ["auth-js, statut 0", new AuthRetryableFetchError("Failed to fetch", 0)],
    ["fetch qui lève", new TypeError("Failed to fetch")],
  ])("dit « pas de réseau », pas « erreur d'authentification » — %s", (_label, err) => {
    expect(friendlyAuthError(fr, err)).toBe(fr.errors.offline);
    expect(friendlyAuthError(ar, err)).toBe(ar.errors.offline);
  });

  it("un 503 du service Auth n'est pas le réseau de l'élève", () => {
    const err = new AuthRetryableFetchError("Service Unavailable", 503);
    expect(isNetworkFailure(err)).toBe(false);
    expect(friendlyAuthError(fr, err)).toBe(fr.auth.errorGeneric);
  });

  it("un refus du serveur n'est pas une panne de réseau", () => {
    const err = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    expect(isNetworkFailure(err)).toBe(false);
    expect(friendlyAuthError(fr, err)).toBe(fr.auth.errorInvalidLogin);
  });
});

describe("friendlyAuthError — ce qui ne doit pas bouger", () => {
  it.each([
    ["Invalid login credentials", fr.auth.errorInvalidLogin],
    ["Email not confirmed", fr.auth.errorEmailNotConfirmed],
    ["User already registered", fr.auth.errorAccountExists],
    ["Error sending confirmation email", fr.auth.errorMailerDown],
    ["For security purposes, you can only request this after 30 seconds", fr.auth.errorRateLimit],
    ["quelque chose d'inconnu", fr.auth.errorGeneric],
  ])("%s", (message, expected) => {
    expect(friendlyAuthError(fr, new Error(message))).toBe(expected);
  });
});
