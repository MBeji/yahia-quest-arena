import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  READING_POSITION_KEY,
  forgetReadingPosition,
  readReadingPosition,
  saveReadingPosition,
} from "../reading-position";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const sections = [
  { id: "section-0", title: "Départ" },
  { id: "section-1", title: "Suite" },
];

beforeEach(() => window.localStorage.clear());

describe("reading-position", () => {
  it("rend la section où l'on s'était arrêté, chapitre par chapitre", () => {
    saveReadingPosition("a", sections[1], NOW);
    expect(readReadingPosition("a", sections, NOW + DAY)).toEqual(sections[1]);
    expect(readReadingPosition("b", sections, NOW)).toBeNull();
  });

  it("se tait si le cours a été remanié : même rang, autre titre", () => {
    saveReadingPosition("a", sections[1], NOW);
    const reworked = [sections[0], { id: "section-1", title: "Tout autre chose" }];
    expect(readReadingPosition("a", reworked, NOW)).toBeNull();
  });

  it("oublie après trente jours, et dès que le cours est fini", () => {
    saveReadingPosition("a", sections[1], NOW);
    expect(readReadingPosition("a", sections, NOW + 31 * DAY)).toBeNull();
    forgetReadingPosition("a", NOW);
    expect(readReadingPosition("a", sections, NOW)).toBeNull();
  });

  it("ne garde que les trente chapitres les plus récents", () => {
    for (let i = 0; i < 35; i += 1) saveReadingPosition(`c${i}`, sections[1], NOW + i);
    expect(readReadingPosition("c4", sections, NOW + 40)).toBeNull();
    expect(readReadingPosition("c5", sections, NOW + 40)).toEqual(sections[1]);
  });

  it("une mémoire illisible ou un stockage refusé ne cassent pas la page", () => {
    window.localStorage.setItem(READING_POSITION_KEY, "{pas du json");
    expect(readReadingPosition("a", sections, NOW)).toBeNull();
    window.localStorage.setItem(READING_POSITION_KEY, '{"a":{"id":3}}');
    expect(readReadingPosition("a", sections, NOW)).toBeNull();
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("refus", "SecurityError");
    });
    try {
      expect(() => saveReadingPosition("a", sections[1], NOW)).not.toThrow();
      expect(readReadingPosition("a", sections, NOW)).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
