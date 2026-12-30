import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PLACEMENT_DRAFT_PREFIX,
  PLACEMENT_MEMORY_KEY,
  QUEST_DRAFT_PREFIX,
  forgetAccountMemories,
} from "@/shared/lib/account-memory";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("forgetAccountMemories — une déconnexion voulue rend le poste", () => {
  it("emporte les brouillons de quête et les tests de niveau retenus", () => {
    window.localStorage.setItem(`${QUEST_DRAFT_PREFIX}ex-1:normal`, "{}");
    window.localStorage.setItem(`${QUEST_DRAFT_PREFIX}ex-2:recall`, "{}");
    window.localStorage.setItem(PLACEMENT_MEMORY_KEY, "[]");
    window.sessionStorage.setItem(`${PLACEMENT_DRAFT_PREFIX}abc`, "{}");

    forgetAccountMemories();

    expect(Object.keys(window.localStorage)).toEqual([]);
    expect(Object.keys(window.sessionStorage)).toEqual([]);
  });

  it("laisse ce qui n'appartient pas au compte — et surtout la file des soumissions", () => {
    const kept: Record<string, string> = {
      "nn:outbox:v1": '[{"clientId":"quest.submit:s-1"}]',
      "xp-scholars-suivi-code": "CODE-PARENT",
      "na9ra.returnTo.v1": '{"path":"/quest/ex-1"}',
      "na9ra.anon.quizPassed.v1": "[]",
      "xp-scholars-locale": "ar",
      "sb-ref-auth-token": "{}",
    };
    for (const [key, value] of Object.entries(kept)) window.localStorage.setItem(key, value);
    window.localStorage.setItem(`${QUEST_DRAFT_PREFIX}ex-1:normal`, "{}");

    forgetAccountMemories();

    for (const [key, value] of Object.entries(kept)) {
      expect(window.localStorage.getItem(key)).toBe(value);
    }
  });

  it("ne lève pas quand le stockage est refusé", () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    try {
      expect(() => forgetAccountMemories()).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });

  it("les clés sont celles que les features écrivent", async () => {
    const placement = await import("@/features/placement/placement-memory");
    expect(placement.PLACEMENT_MEMORY_KEY).toBe(PLACEMENT_MEMORY_KEY);
    // Le brouillon d'un test de niveau : écrit par la feature, oublié par ici.
    placement.writePlacementDraft("abc", { answers: {}, index: 0 } as never);
    const draftKeys = Object.keys(window.sessionStorage);
    expect(draftKeys).toHaveLength(1);
    expect(draftKeys[0]!.startsWith(PLACEMENT_DRAFT_PREFIX)).toBe(true);
    forgetAccountMemories();
    expect(Object.keys(window.sessionStorage)).toEqual([]);
    const quest = await import("@/features/quest/quest-draft");
    quest.saveDraft("ex-9", "normal", {
      sessionId: "s",
      answers: [{ questionId: "q1", choice: "a" }],
      idx: 1,
    });
    expect(Object.keys(window.localStorage)).toEqual([`${QUEST_DRAFT_PREFIX}ex-9:normal`]);
    forgetAccountMemories();
    expect(quest.loadDraft("ex-9", "normal")).toBeNull();
    // L'endroit où un cours a été laissé.
    const reading = await import("@/features/quest/reading-position");
    const sections = [{ id: "section-1", title: "Suite" }];
    reading.saveReadingPosition("chap-1", sections[0]!);
    expect(reading.readReadingPosition("chap-1", sections)).toEqual(sections[0]);
    forgetAccountMemories();
    expect(reading.readReadingPosition("chap-1", sections)).toBeNull();
  });
});
