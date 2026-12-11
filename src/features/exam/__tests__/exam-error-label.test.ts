import { describe, expect, it } from "vitest";
import { EXAM_ERROR_CODES, examErrorCode, examErrorCodeIn } from "../exam-error-codes";
import { examErrorLabel } from "../exam-error-label";
import { frExamErrors } from "@/lib/i18n/exam/fr";
import { enExamErrors } from "@/lib/i18n/exam/en";
import { arExamErrors } from "@/lib/i18n/exam/ar";
import { RATE_LIMITED_CODE } from "@/shared/lib/client-error-codes";

// Stabilisation S5e — les refus de l'examen partent en code `MOCK_EXAM_*` et s'affichent
// dans la langue de l'élève. Avant, sept phrases françaises, quelle que soit la langue.

const labels = (errorFallback: string, rateLimited: string) => ({
  sessionExpired: "session",
  offline: "offline",
  rateLimited,
  errorFallback,
});

describe("examErrorCodeIn — le jeton de la RPC", () => {
  it.each(EXAM_ERROR_CODES)("%s se lit dans le message brut, sans confusion", (code) => {
    expect(examErrorCodeIn(`raise exception "${code}"`)).toBe(code);
  });

  it("une erreur SQL inconnue n'est pas un refus", () => {
    expect(examErrorCodeIn('column "x" does not exist')).toBeNull();
  });
});

describe("examErrorLabel — dans les trois langues", () => {
  it.each([
    [
      "fr",
      frExamErrors,
      "Cette copie est déjà rendue.",
      "Le temps est écoulé — ta copie a été rendue en l'état.",
    ],
    [
      "en",
      enExamErrors,
      "This paper has already been handed in.",
      "Time's up — your paper was handed in as it stood.",
    ],
    ["ar", arExamErrors, "سُلِّمت هذه الورقة من قبل.", "انتهى الوقت — سُلِّمت ورقتك كما هي."],
  ] as const)("%s", (_lang, copy, finished, deadline) => {
    const l = labels("repli", "cadence");
    expect(examErrorLabel(new Error("MOCK_EXAM_FINISHED"), copy, l)).toBe(finished);
    expect(examErrorLabel(new Error("MOCK_EXAM_DEADLINE_PASSED"), copy, l)).toBe(deadline);
  });

  it("chaque code a sa phrase dans chaque langue, et l'arabe n'a pas de lettre latine", () => {
    for (const copy of [frExamErrors, enExamErrors, arExamErrors]) {
      for (const code of EXAM_ERROR_CODES) {
        expect(examErrorLabel(new Error(code), copy, labels("repli", "cadence"))).not.toBe("repli");
      }
    }
    expect(Object.values(arExamErrors).join(" ")).not.toMatch(/[A-Za-z]/);
  });

  it("une panne rend le libellé de l'écran, jamais la phrase française du serveur", () => {
    const l = labels("Exam not found.", "Too many tries");
    expect(examErrorLabel(new Error("Impossible d'ouvrir l'examen."), enExamErrors, l)).toBe(
      "Exam not found.",
    );
    expect(examErrorLabel(new Error(RATE_LIMITED_CODE), enExamErrors, l)).toBe("Too many tries");
  });

  it("examErrorCode n'accepte que le code exact", () => {
    expect(examErrorCode(new Error("MOCK_EXAM_EMPTY"))).toBe("MOCK_EXAM_EMPTY");
    expect(examErrorCode(new Error("x MOCK_EXAM_EMPTY"))).toBeNull();
  });
});
