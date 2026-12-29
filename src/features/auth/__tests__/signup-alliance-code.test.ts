import { beforeEach, describe, expect, it } from "vitest";

import {
  keepSignupAllianceCode,
  takeSignupAllianceCode,
  typedAllianceCode,
} from "../signup-alliance-code";

/** Le code d'un enfant, gardé entre l'inscription du parent et son lien de confirmation. */
const CODE = "1111-1111-1111-4111-8111-1111-1111-1111";
const NOW = Date.parse("2026-12-29T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

describe("le code alliance tapé à l'inscription", () => {
  beforeEach(() => window.localStorage.clear());

  it("⭐ revient à l'adresse qui l'a tapé, une seule fois", () => {
    keepSignupAllianceCode(" Parent@Example.com ", ` ${CODE} `, NOW);
    expect(takeSignupAllianceCode("parent@example.com", NOW + 1000)).toBe(CODE);
    expect(takeSignupAllianceCode("parent@example.com", NOW + 1000)).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it("⭐ un AUTRE compte sur le même poste ne le reçoit pas, et ne l'efface pas", () => {
    keepSignupAllianceCode("parent@example.com", CODE, NOW);
    expect(takeSignupAllianceCode("autre@example.com", NOW)).toBeNull();
    expect(takeSignupAllianceCode(undefined, NOW)).toBeNull();
    expect(takeSignupAllianceCode("parent@example.com", NOW)).toBe(CODE);
  });

  it("au-delà de vingt-quatre heures il ne sert plus, et il est effacé", () => {
    keepSignupAllianceCode("parent@example.com", CODE, NOW);
    expect(takeSignupAllianceCode("autre@example.com", NOW + DAY + 1)).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it("une inscription sans code efface celui d'une inscription abandonnée", () => {
    keepSignupAllianceCode("parent@example.com", CODE, NOW);
    keepSignupAllianceCode("parent@example.com", "  ", NOW);
    expect(window.localStorage.length).toBe(0);
  });

  it.each(["pas du json", "null", "3", '{"code":42,"email":"parent@example.com","at":0}'])(
    "une mémoire abîmée (%s) ne casse rien",
    (raw) => {
      window.localStorage.setItem("na9ra.signupAllianceCode.v1", raw);
      expect(takeSignupAllianceCode("parent@example.com", 1000)).toBeNull();
    },
  );

  it("les bornes sont celles du serveur : 8 à 64 caractères", () => {
    expect(typedAllianceCode("1234567")).toBeNull();
    expect(typedAllianceCode(" 12345678 ")).toBe("12345678");
    expect(typedAllianceCode("a".repeat(65))).toBeNull();
  });
});
