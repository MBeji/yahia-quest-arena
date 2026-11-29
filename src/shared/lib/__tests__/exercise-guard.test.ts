import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GUARD_MIN_AWAY_MS,
  GUARD_MIN_PAGE_LEAVE_MS,
  GUARD_NO_REWARD_DEPARTURES,
} from "@/shared/constants/gamification";
import {
  GUARD_AWAY_KEY,
  guardStage,
  isBlockedShortcut,
  isCountedDeparture,
  isCountedPageLeave,
  isEditableTarget,
  readAwayMark,
  useExerciseGuard,
} from "../exercise-guard";

describe("isEditableTarget", () => {
  it("reconnaît les champs où l'élève saisit sa réponse", () => {
    expect(isEditableTarget(document.createElement("input"))).toBe(true);
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true);
    const wrap = document.createElement("label");
    const inner = document.createElement("input");
    wrap.appendChild(inner);
    expect(isEditableTarget(inner)).toBe(true);
  });

  it("refuse le reste de la page", () => {
    expect(isEditableTarget(document.createElement("p"))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe("isBlockedShortcut", () => {
  const p = document.createElement("p");
  const input = document.createElement("input");

  it("neutralise imprimer, enregistrer et voir la source", () => {
    for (const key of ["p", "s", "u", "P"]) {
      expect(isBlockedShortcut({ key, ctrlKey: true, metaKey: false, target: p })).toBe(true);
      expect(isBlockedShortcut({ key, ctrlKey: false, metaKey: true, target: p })).toBe(true);
    }
  });

  it("neutralise « tout sélectionner » hors d'un champ, le permet dedans", () => {
    expect(isBlockedShortcut({ key: "a", ctrlKey: true, metaKey: false, target: p })).toBe(true);
    expect(isBlockedShortcut({ key: "a", ctrlKey: true, metaKey: false, target: input })).toBe(
      false,
    );
  });

  it("laisse passer les touches sans Ctrl/⌘ et les autres combinaisons", () => {
    expect(isBlockedShortcut({ key: "p", ctrlKey: false, metaKey: false, target: p })).toBe(false);
    expect(isBlockedShortcut({ key: "z", ctrlKey: true, metaKey: false, target: p })).toBe(false);
  });
});

describe("isCountedDeparture / guardStage", () => {
  it("ne compte une absence qu'à partir du seuil", () => {
    expect(isCountedDeparture(GUARD_MIN_AWAY_MS - 1)).toBe(false);
    expect(isCountedDeparture(GUARD_MIN_AWAY_MS)).toBe(true);
  });

  it("suit le seuil de sanction", () => {
    expect(guardStage(0)).toBe("clean");
    expect(guardStage(1)).toBe("warned");
    expect(guardStage(GUARD_NO_REWARD_DEPARTURES - 1)).toBe("last-warning");
    expect(guardStage(GUARD_NO_REWARD_DEPARTURES)).toBe("no-reward");
    expect(guardStage(GUARD_NO_REWARD_DEPARTURES + 4)).toBe("no-reward");
  });
});

describe("readAwayMark / isCountedPageLeave", () => {
  it("ne lit que la marque de la partie en cours", () => {
    expect(readAwayMark("s1", "s1|1700000000000")).toBe(1_700_000_000_000);
    expect(readAwayMark("s1", "s2|1700000000000")).toBeNull();
    expect(readAwayMark(null, "s1|1700000000000")).toBeNull();
  });

  it("lit une marque vide ou abîmée comme une absence de marque", () => {
    for (const raw of [null, "", "s1", "s1|", "s1|abc", "s1|-4", "s1|0"]) {
      expect(readAwayMark("s1", raw)).toBeNull();
    }
  });

  it("tolère un rechargement, compte un vrai départ de page", () => {
    expect(GUARD_MIN_PAGE_LEAVE_MS).toBeGreaterThan(GUARD_MIN_AWAY_MS);
    expect(isCountedPageLeave(GUARD_MIN_PAGE_LEAVE_MS - 1)).toBe(false);
    expect(isCountedPageLeave(GUARD_MIN_PAGE_LEAVE_MS)).toBe(true);
  });
});

describe("useExerciseGuard", () => {
  let hasFocus = true;
  let visibility: DocumentVisibilityState = "visible";

  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    hasFocus = true;
    visibility = "visible";
    vi.spyOn(document, "hasFocus").mockImplementation(() => hasFocus);
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const leave = () => {
    hasFocus = false;
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
  };
  const comeBack = () => {
    hasFocus = true;
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
  };
  const dispatched = (type: string, init?: KeyboardEventInit) => {
    const event =
      type === "keydown" || type === "keyup"
        ? new KeyboardEvent(type, { cancelable: true, bubbles: true, ...init })
        : new Event(type, { cancelable: true, bubbles: true });
    document.body.dispatchEvent(event);
    return event;
  };

  it("masque dès la perte du focus et ne compte rien sous le seuil", () => {
    const onDeparture = vi.fn().mockResolvedValue(null);
    const { result } = renderHook(() =>
      useExerciseGuard({ active: true, sessionKey: "s1", onDeparture }),
    );

    leave();
    expect(result.current.away).toBe(true);

    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS - 500);
    });
    comeBack();
    expect(result.current.away).toBe(false);
    expect(result.current.departures).toBe(0);
    expect(result.current.notice).toBe(false);
    expect(onDeparture).not.toHaveBeenCalled();
  });

  it("compte une absence longue, la déclare en secondes, et attend l'acquittement", async () => {
    const onDeparture = vi.fn().mockResolvedValue(1);
    const { result } = renderHook(() =>
      useExerciseGuard({ active: true, sessionKey: "s1", onDeparture }),
    );

    leave();
    act(() => {
      vi.advanceTimersByTime(12_400);
    });
    comeBack();

    expect(result.current.departures).toBe(1);
    expect(result.current.notice).toBe(true);
    expect(onDeparture).toHaveBeenCalledWith(12);

    act(() => result.current.acknowledge());
    expect(result.current.notice).toBe(false);
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.departures).toBe(1);
  });

  it("remonte au total du serveur (partie reprise), sans jamais redescendre", async () => {
    const onDeparture = vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(1);
    const { result } = renderHook(() =>
      useExerciseGuard({ active: true, sessionKey: "s1", onDeparture }),
    );

    leave();
    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    comeBack();
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.departures).toBe(3);

    leave();
    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    comeBack();
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.departures).toBe(4);
  });

  it("garde son compte local quand la déclaration échoue", async () => {
    const onDeparture = vi.fn().mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() =>
      useExerciseGuard({ active: true, sessionKey: "s1", onDeparture }),
    );

    leave();
    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    comeBack();
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.departures).toBe(1);
  });

  it("suit l'onglet masqué comme une sortie, et ignore un focus entré dans un cadre", () => {
    const { result } = renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));

    // Le focus passe dans un cadre de la page : le document l'a toujours.
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(result.current.away).toBe(false);

    visibility = "hidden";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.away).toBe(true);

    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    visibility = "visible";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.away).toBe(false);
    expect(result.current.departures).toBe(1);
  });

  it("neutralise copier, couper, coller, menu contextuel, glisser et les raccourcis", () => {
    renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));

    for (const type of ["copy", "cut", "paste", "contextmenu", "dragstart"]) {
      expect(dispatched(type).defaultPrevented).toBe(true);
    }
    expect(dispatched("keydown", { key: "p", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(dispatched("keydown", { key: "b" }).defaultPrevented).toBe(false);
  });

  it("compte la touche « Impr. écran » comme une sortie", () => {
    const { result } = renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));
    act(() => {
      dispatched("keyup", { key: "PrintScreen" });
    });
    expect(result.current.departures).toBe(1);
    expect(result.current.notice).toBe(true);
  });

  it("ne pose rien hors partie, et retire tout quand la partie se termine", () => {
    const { result, rerender } = renderHook(
      ({ active }: { active: boolean }) => useExerciseGuard({ active, sessionKey: "s1" }),
      { initialProps: { active: false } },
    );
    expect(dispatched("copy").defaultPrevented).toBe(false);
    leave();
    expect(result.current.away).toBe(false);
    comeBack();

    rerender({ active: true });
    leave();
    expect(result.current.away).toBe(true);

    // La partie se termine pendant l'absence : plus de masque, plus de blocage.
    rerender({ active: false });
    expect(result.current.away).toBe(false);
    expect(dispatched("copy").defaultPrevented).toBe(false);
  });

  it("retient l'absence sur l'appareil, et l'oublie au retour", () => {
    renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));

    leave();
    expect(readAwayMark("s1", window.localStorage.getItem(GUARD_AWAY_KEY))).toBe(Date.now());

    comeBack();
    expect(window.localStorage.getItem(GUARD_AWAY_KEY)).toBe("");
  });

  it("compte un départ de page au retour sur la même partie (même onglet, onglet fermé)", () => {
    // La page précédente a été détruite pendant l'absence : seule sa marque reste.
    window.localStorage.setItem(GUARD_AWAY_KEY, `s1|${Date.now() - 42_000}`);
    const onDeparture = vi.fn().mockResolvedValue(null);
    const { result } = renderHook(() =>
      useExerciseGuard({ active: true, sessionKey: "s1", onDeparture }),
    );

    expect(result.current.departures).toBe(1);
    expect(result.current.notice).toBe(true);
    expect(onDeparture).toHaveBeenCalledWith(42);
    // Lue une fois : un second montage ne la recompte pas.
    expect(window.localStorage.getItem(GUARD_AWAY_KEY)).toBe("");
  });

  it("ne compte ni un rechargement, ni la marque d'une autre partie", () => {
    window.localStorage.setItem(
      GUARD_AWAY_KEY,
      `s1|${Date.now() - (GUARD_MIN_PAGE_LEAVE_MS - 1_000)}`,
    );
    const reloaded = renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));
    expect(reloaded.result.current.departures).toBe(0);
    expect(reloaded.result.current.notice).toBe(false);
    reloaded.unmount();

    window.localStorage.setItem(GUARD_AWAY_KEY, `s2|${Date.now() - 60_000}`);
    const other = renderHook(() => useExerciseGuard({ active: true, sessionKey: "s1" }));
    expect(other.result.current.departures).toBe(0);
    // La marque d'une autre partie n'est pas la nôtre : on n'y touche pas.
    expect(window.localStorage.getItem(GUARD_AWAY_KEY)).toContain("s2|");
  });

  it("efface la marque quand la partie se termine pendant l'absence", () => {
    const { rerender } = renderHook(
      ({ active }: { active: boolean }) => useExerciseGuard({ active, sessionKey: "s1" }),
      { initialProps: { active: true } },
    );
    leave();
    expect(window.localStorage.getItem(GUARD_AWAY_KEY)).toContain("s1|");
    rerender({ active: false });
    expect(window.localStorage.getItem(GUARD_AWAY_KEY)).toBe("");
  });

  it("repart de zéro pour une partie neuve", () => {
    const { result, rerender } = renderHook(
      ({ sessionKey }: { sessionKey: string }) => useExerciseGuard({ active: true, sessionKey }),
      { initialProps: { sessionKey: "s1" } },
    );
    leave();
    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    comeBack();
    expect(result.current.departures).toBe(1);

    rerender({ sessionKey: "s2" });
    expect(result.current.departures).toBe(0);
    expect(result.current.notice).toBe(false);
  });
});
