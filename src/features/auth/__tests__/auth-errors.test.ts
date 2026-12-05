import { describe, expect, it, vi } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { fr } from "@/lib/i18n/fr";
import { ar } from "@/lib/i18n/ar";
import { en } from "@/lib/i18n/en";
import {
  AUTH_FORM_TIMEOUT_MS,
  boundedAuthCall,
  friendlyAuthError,
  isNetworkFailure,
} from "../auth-errors";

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

describe("boundedAuthCall — un formulaire ne reste jamais figé (F5b)", () => {
  it("rend la réponse d'un service Auth qui répond", async () => {
    await expect(boundedAuthCall(Promise.resolve({ error: null }))).resolves.toEqual({
      error: null,
    });
  });

  it("au-delà du délai, lève une panne de RÉSEAU — et le message le dit", async () => {
    vi.useFakeTimers();
    try {
      const never = new Promise<never>(() => {});
      const outcome = boundedAuthCall(never).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(AUTH_FORM_TIMEOUT_MS - 1);
      await vi.advanceTimersByTimeAsync(1);
      const error = await outcome;

      expect(isNetworkFailure(error)).toBe(true);
      expect(friendlyAuthError(fr, error)).toBe(fr.errors.offline);
      expect(friendlyAuthError(ar, error)).toBe(ar.errors.offline);
    } finally {
      vi.useRealTimers();
    }
  });

  it("une réponse LENTE mais dans le délai aboutit", async () => {
    vi.useFakeTimers();
    try {
      const slow = new Promise<string>((resolve) => setTimeout(() => resolve("ok"), 15_000));
      const outcome = boundedAuthCall(slow);
      await vi.advanceTimersByTimeAsync(15_000);
      await expect(outcome).resolves.toBe("ok");
      // La minuterie du délai est rendue : rien ne traîne derrière l'appel.
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("laisse remonter un refus tel quel", async () => {
    const refusal = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    await expect(boundedAuthCall(Promise.reject(refusal))).rejects.toBe(refusal);
  });
});
