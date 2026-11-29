import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// ---- Mocks for the data/presentation layers (mirrors the other quest tests) ----
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) =>
    React.createElement("a", { href: to }, children),
  // L'écran de résultat navigue depuis « m'entraîner » (A12).
  useNavigate: () => vi.fn(),
  // BackLink (primitive du lot 1) est construit avec createLink.
  createLink:
    (Comp: React.ComponentType<Record<string, unknown>>) =>
    ({ to, params: _params, ...rest }: { to: string; params?: unknown }) =>
      React.createElement(Comp, { ...rest, href: to }),
}));

vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: unknown) => fn,
}));
// La mesure du temps d'apprentissage est stubée pour la même raison que
// `quest.training` juste dessous : la charger tirerait `createServerFn` et les
// middlewares Supabase dans un test de rendu.
vi.mock("@/hooks/use-learning-pulse", () => ({ useLearningPulse: () => {} }));
// L'écran de résultat sait désormais mener à un entraînement (A12). La server fn
// est stubée : la charger pour de vrai tirerait `createServerFn` et les
// middlewares Supabase dans un test de rendu.
vi.mock("../quest.training", () => ({ getTrainingForMisconception: vi.fn() }));

const { mockGetExercise, mockGetSubject } = vi.hoisted(() => ({
  mockGetExercise: vi.fn(),
  mockGetSubject: vi.fn(),
}));

vi.mock("@/features/quest", () => ({
  getExercise: (args: unknown) => mockGetExercise(args),
  getSubject: (args: unknown) => mockGetSubject(args),
  computeNextExerciseId: () => null,
}));

vi.mock("motion/react", () => ({
  motion: new Proxy(
    {},
    {
      get:
        (_t, prop: string) =>
        ({ children, ...props }: Record<string, unknown>) =>
          React.createElement(prop, props, children as React.ReactNode),
    },
  ),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  // useEntrance (module motion du lot 1) lit la préférence via ce hook.
  useReducedMotion: () => false,
}));

vi.mock("@/components/ui/svg-figure", () => ({
  RichField: ({ raw, as = "div" }: { raw: string; as?: string }) =>
    React.createElement(as, null, raw),
  OptionContent: ({ raw }: { raw: string }) => React.createElement("span", null, raw),
}));
vi.mock("@/components/ui/level-up-celebration", () => ({ LevelUpCelebration: () => null }));
vi.mock("@/components/ui/explain-hint", () => ({
  ExplainHint: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/game/confetti", () => ({ Confetti: () => null }));
vi.mock("@/shared/lib/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/utils")>()),
  isRtlText: () => false,
  isMathExpression: () => false,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
// La boîte noire : espionnée, jamais envoyée. C'est le sujet du dernier bloc.
const { mockReport } = vi.hoisted(() => ({ mockReport: vi.fn() }));
vi.mock("@/shared/lib/client-log", () => ({ reportClientError: mockReport }));

import {
  ExercisePlayer,
  type ExercisePlayerStrategy,
  type PlayerResult,
} from "@/features/quest/components/exercise-player";

const EXERCISE_ID = "ex-1";

function exerciseData(mode = "practice") {
  return {
    exercise: {
      id: EXERCISE_ID,
      mode,
      title: "Test Exercise",
      subject_id: "subj-1",
      chapter_id: "ch-1",
      subjects: { content_language: "fr" },
    },
    questions: [
      {
        id: "q1",
        prompt: "1 + 1 ?",
        options: [
          { id: "a", text: "2" },
          { id: "b", text: "3" },
        ],
      },
    ],
    hintCharges: 0,
    chapterQuizId: "quiz-1",
    quizGated: true,
  };
}

const neutralResult: PlayerResult = {
  correct: 1,
  total: 1,
  scorePct: 100,
  durationSeconds: 12,
  reviewHidden: true,
  review: [],
  xpEarned: 0,
  coinsEarned: 0,
  profile: null,
  unlockedBadges: [],
  potionApplied: null,
  retryShieldUsed: false,
  tooFast: false,
  improved: false,
  speedBonus: 1,
};

function anonStrategy(overrides: Partial<ExercisePlayerStrategy> = {}): ExercisePlayerStrategy {
  return {
    capabilities: {
      rewards: false,
      hints: false,
      boss: false,
      next: false,
      instantFeedback: false,
    },
    quizExerciseTo: "/exercice/$exerciseId",
    homeTo: "/",
    startSession: vi.fn().mockResolvedValue({ ok: true, sessionId: "anon" }),
    submit: vi.fn().mockResolvedValue(neutralResult),
    renderResultFooter: () => <div data-testid="footer">footer</div>,
    ...overrides,
  };
}

function renderPlayer(strategy: ExercisePlayerStrategy, variant: "classic" | "recall" = "classic") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={qc}>
      <ExercisePlayer exerciseId={EXERCISE_ID} strategy={strategy} variant={variant} />
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

describe("ExercisePlayer", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(exerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
  });

  it("renders the first question once the exercise loads and the session starts", async () => {
    renderPlayer(anonStrategy());
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
    expect(screen.getByTestId("quest-submit")).toBeInTheDocument();
    // Options are rendered as radios.
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("shows the quiz-lock screen (anon) when the gate blocks a non-quiz exercise", async () => {
    const strategy = anonStrategy({
      startSession: vi.fn().mockResolvedValue({ ok: false, kind: "quiz" }),
    });
    const { container } = renderPlayer(strategy);
    // The take-quiz CTA routes to the PUBLIC quiz flow, not the connected one.
    await waitFor(() =>
      expect(container.querySelector('a[href="/exercice/$exerciseId"]')).not.toBeNull(),
    );
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).toBeNull();
  });

  it("plays to the result screen and shows the score without rewards (anon)", async () => {
    const submit = vi.fn().mockResolvedValue(neutralResult);
    renderPlayer(anonStrategy({ submit }));

    fireEvent.click(await screen.findByText("2")); // select option "a"
    fireEvent.click(screen.getByTestId("quest-submit")); // single question → finishes

    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();
    expect(screen.getByTestId("footer")).toBeInTheDocument();
    // Anonymous: no XP/badges reward UI.
    expect(screen.queryByText(/badgesUnlocked|XP/)).not.toBeInTheDocument();
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ exerciseId: EXERCISE_ID, isQuiz: false, totalQuestions: 1 }),
    );
  });

  // Relevé « première visite » du 2026-11-12 : sans compte rien n'est enregistré, et pourtant la
  // pastille « Travail enregistré » s'affichait au visiteur dès qu'il rejouait après sa
  // première correction.
  it("ne dit jamais « travail enregistré » à un visiteur sans compte, même après un rejeu", async () => {
    const renderResultFooter = vi.fn(({ onReplay }: { onReplay: () => void }) => (
      <button type="button" data-testid="replay" onClick={onReplay}>
        rejouer
      </button>
    ));
    renderPlayer(anonStrategy({ renderResultFooter }));

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    fireEvent.click(await screen.findByTestId("replay"));

    expect(await screen.findByTestId("quest-submit")).toBeInTheDocument();
    expect(screen.queryByTestId("quest-save-status")).not.toBeInTheDocument();
  });

  // Relevé « première visite », §7 — l'entonnoir ne voyait que la FIN d'un entraînement.
  it("signale la première réponse validée une fois par partie, et de nouveau après un rejeu", async () => {
    const onFirstAnswer = vi.fn();
    const renderResultFooter = vi.fn(({ onReplay }: { onReplay: () => void }) => (
      <button type="button" data-testid="replay" onClick={onReplay}>
        rejouer
      </button>
    ));
    renderPlayer(anonStrategy({ onFirstAnswer, renderResultFooter }));

    fireEvent.click(await screen.findByText("2"));
    expect(onFirstAnswer).not.toHaveBeenCalled(); // choisir n'est pas répondre
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(onFirstAnswer).toHaveBeenCalledTimes(1);
    expect(onFirstAnswer).toHaveBeenCalledWith({ exerciseId: EXERCISE_ID, isQuiz: false });

    fireEvent.click(await screen.findByTestId("replay"));
    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(onFirstAnswer).toHaveBeenCalledTimes(2);
  });

  // é38 lot 1 (R-8) — la récompense de la mission est lue sur la ligne `exercises` déjà servie
  // aux deux registres, et traverse jusqu'au pied de résultat de la route.
  it.each([
    ["une récompense connue", 40, 40],
    ["une récompense nulle", 0, null],
    ["une récompense absente", undefined, null],
  ])("le pied de résultat reçoit xpReward — %s", async (_label, xpReward, expected) => {
    const data = exerciseData();
    mockGetExercise.mockResolvedValue({
      ...data,
      exercise: { ...data.exercise, xp_reward: xpReward },
    });
    const renderResultFooter = vi.fn(() => <div data-testid="footer">footer</div>);
    renderPlayer(anonStrategy({ renderResultFooter }));

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    await screen.findByTestId("footer");

    expect(renderResultFooter).toHaveBeenCalledWith(
      expect.objectContaining({ exerciseId: EXERCISE_ID, xpReward: expected }),
    );
  });

  it("renders the reward grid on the result screen when rewards are enabled", async () => {
    const rewardResult: PlayerResult = {
      ...neutralResult,
      xpEarned: 120,
      coinsEarned: 20,
      profile: { level: 5, xp: 1000, current_streak: 3, hero_class: "Mage" },
    };
    const strategy = anonStrategy({
      capabilities: {
        rewards: true,
        hints: false,
        boss: false,
        next: false,
        instantFeedback: false,
      },
      submit: vi.fn().mockResolvedValue(rewardResult),
    });
    renderPlayer(strategy);

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();
    // The reward grid surfaces the earned XP amount.
    expect(screen.getByText(/120/)).toBeInTheDocument();
  });

  // data-02 (2026-10-31) : la puce XP/série de l'en-tête (["me-stats", userId])
  // ne se rafraîchissait que par le refetch au focus, désormais espacé à 5 min.
  // Une soumission récompensée l'invalide donc explicitement, avec le tableau de
  // bord et la matière ; une soumission anonyme n'invalide rien.
  it("invalidates the HUD stats (me-stats) with dashboard and subject after a rewarded run", async () => {
    const strategy = anonStrategy({
      capabilities: {
        rewards: true,
        hints: false,
        boss: false,
        next: false,
        instantFeedback: false,
      },
      submit: vi.fn().mockResolvedValue(neutralResult),
    });
    const { qc } = renderPlayer(strategy);
    const spy = vi.spyOn(qc, "invalidateQueries");

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();

    expect(spy).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["subject"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["me-stats"] });
  });

  it("does not invalidate anything after an anonymous (unrewarded) run", async () => {
    const { qc } = renderPlayer(anonStrategy());
    const spy = vi.spyOn(qc, "invalidateQueries");

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();

    expect(spy).not.toHaveBeenCalled();
  });

  it("never refetches the exercise or the subject on tab focus or reconnect (data-02)", async () => {
    const { qc } = renderPlayer(anonStrategy());
    await screen.findByText("1 + 1 ?");
    const options = qc.getQueryCache().find({ queryKey: ["exercise", EXERCISE_ID, "classic"] })
      ?.observers[0]?.options;
    expect(options?.refetchOnWindowFocus).toBe(false);
    expect(options?.refetchOnReconnect).toBe(false);
  });
});

describe("ExercisePlayer — recall variant (étude 17)", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(exerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
  });

  it("replays a mastered mission as free text: banner shown, options gone, no hint button", async () => {
    const strategy = anonStrategy({
      capabilities: {
        rewards: true,
        hints: true,
        boss: false,
        next: false,
        instantFeedback: false,
      },
    });
    renderPlayer(strategy, "recall");

    expect(await screen.findByTestId("recall-banner")).toBeInTheDocument();
    // The free-text input replaces the radiogroup options (R-8).
    expect(screen.getByTestId("recall-answer-input")).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    // The variant is threaded to the data + session layers.
    expect(mockGetExercise).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ variant: "recall" }) }),
    );
  });

  it("surfaces the recall lock screen when the mission is not yet mastered", async () => {
    const strategy = anonStrategy({
      startSession: vi.fn().mockResolvedValue({ ok: false, kind: "recall", reason: "locked" }),
    });
    const { container } = renderPlayer(strategy, "recall");
    // The lock reuses the quiz-lock CTA (replay in QCM), never the recall run.
    await waitFor(() =>
      expect(container.querySelector('a[href="/exercice/$exerciseId"]')).not.toBeNull(),
    );
    expect(screen.queryByTestId("recall-answer-input")).not.toBeInTheDocument();
  });
});

describe("ExercisePlayer — combat de boss : le chrono note, il ne coupe pas", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(exerciseData("boss"));
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
    // `shouldAdvanceTime` garde les promesses (donc `findBy*`) vivantes tout en
    // laissant sauter le chronomètre à la demande.
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function bossStrategy(overrides: Partial<ExercisePlayerStrategy> = {}) {
    return anonStrategy({
      capabilities: {
        rewards: false,
        hints: false,
        boss: true,
        next: false,
        instantFeedback: false,
      },
      ...overrides,
    });
  }

  it("laisse la main à l'élève bien au-delà du temps de référence : rien n'est validé pour lui", async () => {
    const submit = vi.fn().mockResolvedValue(neutralResult);
    renderPlayer(bossStrategy({ submit }));
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();

    // Six fois le temps de référence : sous l'ancien compte à rebours, la question
    // avait été répondue d'office (fausse) et la manche envoyée depuis longtemps.
    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByText("1 + 1 ?")).toBeInTheDocument();
    expect(screen.queryByTestId("quest-score")).not.toBeInTheDocument();
    // Et le chronomètre, lui, continue de tourner.
    expect(screen.getByTestId("boss-chrono").textContent).toContain("2:00");
  });

  it("met le boss à terre quand la réponse arrive sous le temps de référence", async () => {
    renderPlayer(bossStrategy());
    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    const summary = await screen.findByTestId("boss-result");
    expect(summary.textContent).toMatch(/\b0\s*%/);
  });

  it("laisse le boss debout après une réponse lente — mais la manche est finie et notée", async () => {
    const submit = vi.fn().mockResolvedValue(neutralResult);
    renderPlayer(bossStrategy({ submit }));
    await screen.findByText("1 + 1 ?");

    await act(async () => {
      vi.advanceTimersByTime(90_000);
    });
    fireEvent.click(screen.getByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    const summary = await screen.findByTestId("boss-result");
    expect(summary.textContent).toMatch(/\b50\s*%/);
    // La lenteur coûte des dégâts, jamais la réponse : elle part telle quelle.
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ answers: [{ questionId: "q1", choice: "a" }] }),
    );
  });
});

// =============================================================================
// « Je sélectionne une réponse, je valide, et rien ne se passe. »
//
// Les deux SEULS chemins du lecteur qui produisent ce symptôme, tous deux
// signalés depuis la prod. Dans les deux cas le bouton « Valider » était ACTIF
// et sans effet, définitivement : le toast d'erreur passe, l'écran ne dit rien,
// et seul un rechargement de page en sortait.
// =============================================================================
describe("ExercisePlayer — une panne ne doit jamais laisser un bouton mort", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(exerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
  });

  it("démarrage de session en échec : l'écran le DIT, et « Réessayer » relance vraiment la partie", async () => {
    const startSession = vi
      .fn()
      // Le premier appel échoue (la server fn relaie toute erreur non reconnue
      // comme un gate) ; le second réussit, comme une panne passagère.
      .mockRejectedValueOnce(new Error("Impossible de démarrer la session."))
      .mockResolvedValue({ ok: true, sessionId: "anon" });
    const submit = vi.fn().mockResolvedValue(neutralResult);
    renderPlayer(anonStrategy({ startSession, submit }));

    // L'échec est à l'écran — et surtout : AUCUN lecteur jouable n'est rendu,
    // puisqu'il n'y aurait rien derrière le bouton.
    const retry = await screen.findByTestId("quest-session-retry");
    expect(screen.queryByTestId("quest-submit")).not.toBeInTheDocument();

    fireEvent.click(retry);

    // Et la partie se joue normalement jusqu'au score.
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();
    expect(startSession).toHaveBeenCalledTimes(2);
  });

  // Audit de navigation du 2026-11-21 (N-4) : ces écrans sont immersifs, sans barre
  // d'onglets. Une panne y a toujours DEUX issues — réessayer, et partir.
  it("lecture de l'exercice en échec : ni « Préparation… » sans fin, ni écran sans issue", async () => {
    mockGetExercise.mockReset().mockRejectedValue(new Error("boom"));
    renderPlayer(anonStrategy());

    const retry = await screen.findByRole("button", { name: /réessayer/i });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    // La sortie : l'accueil pour un visiteur (`homeTo` de la stratégie).
    expect(screen.getByRole("link", { name: /accueil/i })).toHaveAttribute("href", "/");

    // Et « Réessayer » relit vraiment l'exercice.
    mockGetExercise.mockResolvedValue(exerciseData());
    fireEvent.click(retry);
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
  });

  it("lecture en échec côté compte : la sortie mène au Hall", async () => {
    mockGetExercise.mockReset().mockRejectedValue(new Error("boom"));
    renderPlayer(anonStrategy({ homeTo: "/dashboard" }));
    expect(await screen.findByRole("link", { name: /retour au hall/i })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("démarrage en échec : une sortie à côté de « Réessayer », et jamais le message brut du navigateur", async () => {
    const startSession = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    renderPlayer(anonStrategy({ startSession }));

    await screen.findByTestId("quest-session-retry");
    expect(screen.getByRole("link", { name: /accueil/i })).toHaveAttribute("href", "/");
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
    expect(screen.getByText("Impossible de démarrer la session.")).toBeInTheDocument();
  });

  it("soumission en échec : l'élève peut re-valider sa dernière question", async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error("Too many submissions. Please slow down."))
      .mockResolvedValue(neutralResult);
    renderPlayer(anonStrategy({ submit }));
    await screen.findByText("1 + 1 ?");

    fireEvent.click(screen.getByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    // La première soumission a échoué : pas d'écran de score, l'élève est encore
    // sur sa question. Le verrou de réponse DOIT avoir été relâché.
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("quest-score")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("quest-submit"));

    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();
    expect(submit).toHaveBeenCalledTimes(2);
  });
});

// =============================================================================
// UNE MISSION VALIDÉE QUI NE S'ENREGISTRE PAS — la panne du 2026-09-03.
//
// L'élève répond, appuie sur « Valider », et le serveur n'enregistre rien. Le
// lendemain, le suivi parental montre « 0 exercice » pour une soirée passée à
// travailler. Ce que ce bloc garde, c'est que le lecteur le DISE : jusqu'ici il
// affichait un toast, et personne, nulle part, n'apprenait la panne.
// =============================================================================
describe("ExercisePlayer — l'échec de soumission est raconté", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(exerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
    mockReport.mockClear();
    localStorage.clear();
  });

  it("remonte l'échec à la boîte noire, avec le message exact du serveur", async () => {
    const strategy = anonStrategy({
      capabilities: {
        rewards: true,
        hints: false,
        boss: false,
        next: false,
        instantFeedback: false,
      },
      submit: vi.fn().mockRejectedValue(new Error("Impossible d'enregistrer votre tentative.")),
    });
    renderPlayer(strategy);

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    await waitFor(() => expect(mockReport).toHaveBeenCalledTimes(1));
    expect(mockReport.mock.calls[0][0]).toMatchObject({
      stage: "quest-submit",
      // Le message EXACT, celui qu'aucun rapport d'élève ne rapporte jamais.
      errMessage: "Impossible d'enregistrer votre tentative.",
    });
    // L'élève reste sur sa question : l'échec n'a pas été maquillé en réussite.
    expect(screen.queryByTestId("quest-score")).not.toBeInTheDocument();
  });

  it("ne dit rien quand la soumission passe — le silence reste l'état normal", async () => {
    renderPlayer(anonStrategy());

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();
    expect(mockReport).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Accès de test (compte admin, 2026-09-05) : le navigateur de questions.
// `getExercise().unrestricted` est la seule chose qui l'allume — la RPC de
// démarrage a déjà levé les portes côté serveur (pgTAP 97), le lecteur ne fait
// qu'offrir le saut libre. Les options portent des mots, pas des chiffres : les
// pastilles du navigateur affichent « 1 », « 2 »… et un `getByText("2")`
// ambigu rendrait le test faux pour la mauvaise raison.
// ---------------------------------------------------------------------------
function unrestrictedExerciseData() {
  return {
    ...exerciseData(),
    unrestricted: true,
    questions: [
      {
        id: "q1",
        prompt: "1 + 1 ?",
        options: [
          { id: "a", text: "deux" },
          { id: "b", text: "trois" },
        ],
      },
      {
        id: "q2",
        prompt: "2 + 2 ?",
        options: [
          { id: "a", text: "quatre" },
          { id: "b", text: "cinq" },
        ],
      },
    ],
  };
}

describe("ExercisePlayer — accès de test (compte admin)", () => {
  beforeEach(() => {
    mockGetExercise.mockReset().mockResolvedValue(unrestrictedExerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
  });

  it("sans accès de test, aucun navigateur : le lecteur reste question par question", async () => {
    mockGetExercise.mockResolvedValue({ ...unrestrictedExerciseData(), unrestricted: false });
    renderPlayer(anonStrategy());
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
    expect(screen.queryByTestId("question-navigator")).not.toBeInTheDocument();
  });

  it("ouvre n'importe quelle question sans répondre aux précédentes", async () => {
    renderPlayer(anonStrategy());
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
    const nav = screen.getByTestId("question-navigator");
    expect(nav).toHaveTextContent("Accès test");
    // La pastille courante est marquée et inerte ; l'autre saute.
    expect(screen.getByTestId("question-nav-1")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("question-nav-1")).toBeDisabled();
    fireEvent.click(screen.getByTestId("question-nav-2"));
    expect(await screen.findByText("2 + 2 ?")).toBeInTheDocument();
    expect(screen.getByText("Question 2 / 2")).toBeInTheDocument();
    expect(screen.getByTestId("question-nav-2")).toHaveAttribute("aria-current", "step");
  });

  it("une question re-répondue REMPLACE sa réponse : une réponse par question à la soumission", async () => {
    const submit = vi.fn().mockResolvedValue({ ...neutralResult, total: 2, correct: 2 });
    renderPlayer(anonStrategy({ submit }));

    // Q1 répondue « deux » (a) → le lecteur avance sur Q2, la pastille 1 est cochée.
    fireEvent.click(await screen.findByText("deux"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(await screen.findByText("2 + 2 ?")).toBeInTheDocument();
    expect(screen.getByTestId("question-nav-1")).toHaveTextContent("✓");

    // Retour sur Q1 : la réponse donnée est présélectionnée, on la change pour « trois » (b).
    fireEvent.click(screen.getByTestId("question-nav-1"));
    expect(await screen.findByText("1 + 1 ?")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /deux/ })).toBeChecked();
    fireEvent.click(screen.getByText("trois"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    // Q2 répondue « quatre » (a) → dernière question, la quête se soumet.
    fireEvent.click(await screen.findByText("quatre"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    expect(await screen.findByTestId("quest-score")).toBeInTheDocument();

    expect(submit).toHaveBeenCalledTimes(1);
    const { answers } = submit.mock.calls[0][0] as {
      answers: Array<{ questionId: string; choice: string }>;
    };
    expect(answers).toEqual([
      { questionId: "q1", choice: "b" },
      { questionId: "q2", choice: "a" },
    ]);
  });
});

describe("ExercisePlayer — garde d'exercice (sorties de fenêtre)", () => {
  let hasFocus = true;

  beforeEach(() => {
    hasFocus = true;
    mockGetExercise.mockReset().mockResolvedValue(exerciseData());
    mockGetSubject.mockReset().mockResolvedValue({ chapters: [], exercises: [] });
    vi.spyOn(document, "hasFocus").mockImplementation(() => hasFocus);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const rewards = {
    rewards: true,
    hints: false,
    boss: false,
    next: false,
    instantFeedback: false,
  };

  it("masque la question hors de la fenêtre, déclare la sortie au retour et attend la reprise", async () => {
    const reportDeparture = vi.fn().mockResolvedValue(1);
    renderPlayer(anonStrategy({ capabilities: rewards, reportDeparture }));
    await screen.findByText("1 + 1 ?");

    const left = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(left);
    hasFocus = false;
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(screen.getByTestId("exercise-guard-mask")).toBeInTheDocument();
    expect(screen.getByText("1 + 1 ?").closest("[inert]")).not.toBeNull();

    // Huit secondes plus tard, l'élève revient.
    now.mockReturnValue(left + 8_000);
    hasFocus = true;
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(reportDeparture).toHaveBeenCalledWith({ sessionId: "anon", awaySeconds: 8 });
    // La question reste masquée tant que l'avis n'est pas acquitté.
    expect(screen.getByTestId("exercise-guard-consequence")).toHaveTextContent("Sortie n° 1");
    expect(screen.getByText("1 + 1 ?").closest("[inert]")).not.toBeNull();

    fireEvent.click(screen.getByTestId("exercise-guard-resume"));
    expect(screen.queryByTestId("exercise-guard-mask")).toBeNull();
    expect(screen.getByText("1 + 1 ?").closest("[inert]")).toBeNull();
  });

  it("bloque la copie pendant la partie, plus après le résultat", async () => {
    renderPlayer(anonStrategy());
    await screen.findByText("1 + 1 ?");

    const during = new Event("copy", { cancelable: true, bubbles: true });
    document.body.dispatchEvent(during);
    expect(during.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));
    await screen.findByTestId("quest-score");

    const after = new Event("copy", { cancelable: true, bubbles: true });
    document.body.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it("dit pourquoi une partie aux sorties trop nombreuses ne rapporte rien", async () => {
    const strategy = anonStrategy({
      capabilities: rewards,
      submit: vi.fn().mockResolvedValue({ ...neutralResult, leftWindow: true }),
    });
    renderPlayer(strategy);

    fireEvent.click(await screen.findByText("2"));
    fireEvent.click(screen.getByTestId("quest-submit"));

    expect(await screen.findByText(/Trop de sorties de la fenêtre/)).toBeInTheDocument();
  });
});
