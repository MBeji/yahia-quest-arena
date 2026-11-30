import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GUARD_MIN_AWAY_MS, GUARD_NO_REWARD_DEPARTURES } from "@/shared/constants/gamification";
import type { ExerciseGuardState } from "@/shared/lib/exercise-guard";
import { buildQuestLabels } from "@/shared/lib/quest-labels";
import { ExerciseGuardZone, GuardedQuestionZone } from "../exercise-guard";

const labels = buildQuestLabels("fr");

function guard(over: Partial<ExerciseGuardState> = {}): ExerciseGuardState {
  return {
    away: false,
    departures: 0,
    notice: false,
    acknowledge: vi.fn(),
    needsFullscreen: false,
    enterFullscreen: vi.fn(),
    ...over,
  };
}

function renderZone(state: ExerciseGuardState, sanction = true) {
  return render(
    <ExerciseGuardZone guard={state} labels={labels} sanction={sanction}>
      <p>Énoncé de la question</p>
    </ExerciseGuardZone>,
  );
}

describe("ExerciseGuardZone", () => {
  it("montre la question, sans sélection possible, hors de l'impression", () => {
    renderZone(guard());
    expect(screen.getByText("Énoncé de la question")).toBeVisible();
    expect(screen.queryByTestId("exercise-guard-mask")).toBeNull();
    const zone = screen.getByTestId("exercise-guard-zone");
    expect(zone.className).toContain("select-none");
    expect(zone.className).toContain("print:hidden");
  });

  it("masque la question dès que la fenêtre est quittée", () => {
    renderZone(guard({ away: true }));
    const content = screen.getByText("Énoncé de la question").parentElement!;
    expect(content.className).toContain("invisible");
    expect(content).toHaveAttribute("aria-hidden", "true");
    expect(content).toHaveAttribute("inert");
    expect(screen.getByText(labels.guardAwayTitle)).toBeInTheDocument();
    expect(screen.queryByTestId("exercise-guard-resume")).toBeNull();
  });

  it("au retour d'une sortie comptée, dit ce qu'elle coûte et attend la reprise", () => {
    const state = guard({ notice: true, departures: 1 });
    renderZone(state);
    expect(screen.getByText(labels.guardNoticeTitle)).toBeInTheDocument();
    expect(screen.getByTestId("exercise-guard-consequence")).toHaveTextContent(
      `Sortie n° 1 — à la sortie n° ${GUARD_NO_REWARD_DEPARTURES}`,
    );
    const resume = screen.getByTestId("exercise-guard-resume");
    expect(resume).toHaveFocus();
    fireEvent.click(resume);
    expect(state.acknowledge).toHaveBeenCalledTimes(1);
  });

  it("prévient à la dernière sortie tolérée, puis annonce la sanction", () => {
    const { unmount } = renderZone(
      guard({ notice: true, departures: GUARD_NO_REWARD_DEPARTURES - 1 }),
    );
    expect(screen.getByTestId("exercise-guard-consequence")).toHaveTextContent("encore une");
    unmount();

    renderZone(guard({ notice: true, departures: GUARD_NO_REWARD_DEPARTURES }));
    expect(screen.getByTestId("exercise-guard-consequence")).toHaveTextContent(
      /ne compte plus\s: ni XP, ni pièces, ni étoile, ni quiz validé/,
    );
  });

  it("sans récompense en jeu, ne menace de rien", () => {
    renderZone(guard({ notice: true, departures: 2 }), false);
    expect(screen.getByText(labels.guardNoticeStay)).toBeInTheDocument();
    expect(screen.queryByTestId("exercise-guard-consequence")).toBeNull();
  });

  it("plein écran quitté : masque la question, dit ce que la sortie coûte, propose d'y revenir", () => {
    const state = guard({ needsFullscreen: true, notice: true, departures: 1 });
    renderZone(state);
    expect(screen.getByText(labels.guardFullscreenTitle)).toBeInTheDocument();
    expect(screen.getByText("Énoncé de la question").closest("[inert]")).not.toBeNull();
    expect(screen.getByTestId("exercise-guard-consequence")).toHaveTextContent("Sortie n° 1");
    // L'avis ordinaire n'est pas montré en même temps : un seul bouton, celui du plein écran.
    expect(screen.queryByTestId("exercise-guard-resume")).toBeNull();
    const back = screen.getByTestId("exercise-guard-fullscreen");
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(state.enterFullscreen).toHaveBeenCalledTimes(1);
  });

  it("tant que la fenêtre est quittée, le masque d'absence prime sur l'avis", () => {
    renderZone(guard({ away: true, notice: true, departures: 1 }));
    expect(screen.getByText(labels.guardAwayTitle)).toBeInTheDocument();
    expect(screen.queryByTestId("exercise-guard-resume")).toBeNull();
  });
});

describe("GuardedQuestionZone (donjon, examen blanc, duel, test de niveau)", () => {
  let hasFocus = true;

  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    hasFocus = true;
    vi.spyOn(document, "hasFocus").mockImplementation(() => hasFocus);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const copy = () => {
    const event = new Event("copy", { cancelable: true, bubbles: true });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const setFocus = (focused: boolean) => {
    hasFocus = focused;
    act(() => {
      window.dispatchEvent(new Event(focused ? "focus" : "blur"));
    });
  };

  function renderGuarded(active: boolean) {
    return render(
      <GuardedQuestionZone active={active} sessionKey="run-1" labels={labels}>
        <p>Énoncé de la question</p>
      </GuardedQuestionZone>,
    );
  }

  it("neutralise la copie et masque la question hors de la fenêtre", () => {
    renderGuarded(true);
    expect(copy()).toBe(true);

    setFocus(false);
    expect(screen.getByText(labels.guardAwayTitle)).toBeInTheDocument();
    expect(screen.getByText("Énoncé de la question").closest("[inert]")).not.toBeNull();
  });

  it("au retour d'une sortie comptée, le dit sans menacer d'une sanction qui n'existe pas", () => {
    renderGuarded(true);
    setFocus(false);
    act(() => {
      vi.advanceTimersByTime(GUARD_MIN_AWAY_MS);
    });
    setFocus(true);

    expect(screen.getByText(labels.guardNoticeTitle)).toBeInTheDocument();
    expect(screen.queryByTestId("exercise-guard-consequence")).toBeNull();

    fireEvent.click(screen.getByTestId("exercise-guard-resume"));
    expect(screen.queryByTestId("exercise-guard-mask")).toBeNull();
    expect(screen.getByText("Énoncé de la question").closest("[inert]")).toBeNull();
  });

  it("ne garde rien hors partie", () => {
    renderGuarded(false);
    expect(copy()).toBe(false);
    setFocus(false);
    expect(screen.queryByTestId("exercise-guard-mask")).toBeNull();
  });
});
