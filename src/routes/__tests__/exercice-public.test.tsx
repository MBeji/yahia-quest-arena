import { fireEvent, render } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import type { ExercisePlayerStrategy } from "@/features/quest/components/exercise-player";

/**
 * Étude 38 lot 0 — l'entraînement PUBLIC mesure sa fin et son invitation.
 *
 * La page ne rend rien elle-même : elle fabrique une stratégie et la donne au lecteur
 * partagé. On remplace donc le lecteur par un capteur de stratégie, et on appelle
 * `submit` et `renderResultFooter` comme le lecteur le ferait.
 */
const holder = vi.hoisted(() => ({ strategy: null as ExercisePlayerStrategy | null }));

const trackProductEvent = vi.fn();
vi.mock("@/shared/lib/product-events", () => ({
  trackProductEvent: (...a: unknown[]) => trackProductEvent(...a),
}));

const navigateSpy = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigateSpy,
  notFound: () => ({ isNotFound: true }),
  isNotFound: (e: unknown) => (e as { isNotFound?: boolean } | null)?.isNotFound === true,
  createFileRoute: () => (opts: Record<string, unknown>) => ({
    ...opts,
    useParams: () => ({ exerciseId: "ex-1" }),
  }),
  Link: ({
    children,
    to,
    onClick,
  }: {
    children: React.ReactNode;
    to: string;
    onClick?: () => void;
  }) =>
    React.createElement(
      "a",
      {
        href: to,
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          onClick?.();
        },
      },
      children,
    ),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

const checkAnswersPublic = vi.fn();
const scoreQuizPublic = vi.fn();
const getChapterLesson = vi.fn();
vi.mock("@/features/quest", () => ({
  checkAnswersPublic: (...a: unknown[]) => checkAnswersPublic(...a),
  scoreQuizPublic: (...a: unknown[]) => scoreQuizPublic(...a),
  getChapterLesson: (...a: unknown[]) => getChapterLesson(...a),
}));
vi.mock("@/features/quest/components/exercise-player", () => ({
  ExercisePlayer: ({ strategy }: { strategy: ExercisePlayerStrategy }) => {
    holder.strategy = strategy;
    return null;
  },
}));
// La route importe `getExerciseMeta` directement du fichier serveur (pas du barrel :
// le loader vit dans le chunk d'entrée). On le remplace ici, sinon le vrai fichier
// serveur se charge avec ses middlewares.
const getExerciseMeta = vi.fn();
vi.mock("@/features/quest/quest.practice.server", () => ({
  getExerciseMeta: (...a: unknown[]) => getExerciseMeta(...a),
}));
vi.mock("@/shared/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
// é40 lot 3 — la carte a ses propres tests ; ici on prouve ce que la ROUTE lui dit.
vi.mock("@/components/public/install-nudge", () => ({
  InstallNudge: ({ audience, eligible }: { audience: string; eligible: boolean }) =>
    React.createElement("div", {
      "data-testid": "install-nudge",
      "data-audience": audience,
      "data-eligible": String(eligible),
    }),
}));
// é40 lot 4 — la rangée a ses propres tests ; ici on prouve ce que la ROUTE lui dit.
vi.mock("@/components/public/keep-row", () => ({
  KeepRow: (props: {
    chapterId: string;
    chapterTitle: string;
    subjectName: string | null;
    surface: string;
    success: { correct: number; total: number } | null;
  }) =>
    React.createElement("div", {
      "data-testid": "keep-row",
      "data-chapter": props.chapterId,
      "data-title": props.chapterTitle,
      "data-subject": props.subjectName ?? "",
      "data-surface": props.surface,
      "data-success": props.success ? `${props.success.correct}/${props.success.total}` : "",
    }),
}));
const authState = vi.hoisted(() => ({ user: null as { id: string } | null, loading: false }));
// Par défaut le rôle n'est PAS lu : la bascule vers la quête (Q-2) attend qu'il le soit, donc les
// tests existants voient la page telle qu'avant. Le bloc « Q-2 » le règle lui-même.
const roleState = vi.hoisted(() => ({ role: null as string | null, isLoaded: false }));
vi.mock("@/features/auth", () => ({ useAuth: () => authState, useMyRole: () => roleState }));

import { Route } from "../_public/exercice.$exerciseId";
import { peekReturnTo } from "@/shared/lib/return-to";

const Page = (Route as unknown as { component: React.ComponentType }).component;

const EX_ID = "6e7219be-5c5a-586e-bedd-318a6262ec8f";

type HeadTags = { meta: Array<Record<string, string>> };
const routeOptions = Route as unknown as {
  loader: (ctx: { params: { exerciseId: string } }) => Promise<{ head: HeadTags } | null> | null;
  head: (ctx: { loaderData: { head: HeadTags } | null | undefined }) => HeadTags;
};

/** Monte la page et rend la stratégie que le lecteur aurait reçue. */
function mountStrategy(): ExercisePlayerStrategy {
  render(<Page />);
  if (!holder.strategy) throw new Error("le lecteur n'a pas reçu sa stratégie");
  return holder.strategy;
}

const run = { sessionId: "anon", exerciseId: "ex-1", chapterId: "c1", answers: [] };

describe("entraînement public — public_practice_completed (é38 lot 0)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holder.strategy = null;
    window.sessionStorage.clear();
    getChapterLesson.mockResolvedValue({ practiceExerciseId: null });
  });

  it("quiz réussi, sans précipitation : passed vaut true", async () => {
    scoreQuizPublic.mockResolvedValue({ correct: 5, total: 5, scorePct: 100 });
    await mountStrategy().submit({ ...run, durationSeconds: 60, isQuiz: true, totalQuestions: 5 });

    expect(trackProductEvent).toHaveBeenCalledWith("public_practice_completed", {
      exercise_id: "ex-1",
      is_quiz: true,
      passed: true,
    });
  });

  it("quiz bâclé : le score y est mais pas le rythme, donc passed vaut false", async () => {
    scoreQuizPublic.mockResolvedValue({ correct: 5, total: 5, scorePct: 100 });
    await mountStrategy().submit({ ...run, durationSeconds: 5, isQuiz: true, totalQuestions: 5 });

    expect(trackProductEvent).toHaveBeenCalledWith("public_practice_completed", {
      exercise_id: "ex-1",
      is_quiz: true,
      passed: false,
    });
  });

  it("mission corrigée au-dessus du seuil : is_quiz false, passed true", async () => {
    checkAnswersPublic.mockResolvedValue({
      correct: 4,
      total: 5,
      scorePct: 80,
      reviewable: true,
      review: [],
    });
    await mountStrategy().submit({ ...run, durationSeconds: 60, isQuiz: false, totalQuestions: 5 });

    expect(trackProductEvent).toHaveBeenCalledWith("public_practice_completed", {
      exercise_id: "ex-1",
      is_quiz: false,
      passed: true,
    });
  });

  it("mission corrigée sous le seuil : passed vaut false", async () => {
    checkAnswersPublic.mockResolvedValue({
      correct: 2,
      total: 5,
      scorePct: 40,
      reviewable: true,
      review: [],
    });
    await mountStrategy().submit({ ...run, durationSeconds: 60, isQuiz: false, totalQuestions: 5 });

    expect(trackProductEvent).toHaveBeenCalledWith("public_practice_completed", {
      exercise_id: "ex-1",
      is_quiz: false,
      passed: false,
    });
  });

  it("une correction qui échoue n'émet rien : il n'y a pas d'entraînement terminé", async () => {
    checkAnswersPublic.mockRejectedValue(new Error("réseau"));
    await expect(
      mountStrategy().submit({ ...run, durationSeconds: 60, isQuiz: false, totalQuestions: 5 }),
    ).rejects.toThrow("réseau");

    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("l'invitation du résultat émet account_invite_clicked depuis l'entraînement", () => {
    const strategy = mountStrategy();
    const { container } = render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: null,
          xpReward: null,
          chapter: null,
          onReplay: () => {},
          result: {} as never,
          passed: false,
        })}
      </div>,
    );
    fireEvent.click(container.querySelector('a[href="/signup"]') as HTMLElement);

    expect(trackProductEvent).toHaveBeenCalledWith("account_invite_clicked", {
      surface: "practice",
    });
  });
});

describe("entraînement public — la suite après une réussite (relevé première visite, C-3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holder.strategy = null;
    window.sessionStorage.clear();
    getChapterLesson.mockResolvedValue({ practiceExerciseId: null });
  });

  const footer = (strategy: ExercisePlayerStrategy, scorePct: number) =>
    render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: "ex-2",
          xpReward: null,
          chapter: null,
          onReplay: () => {},
          result: { scorePct } as never,
          passed: scorePct >= 60,
        })}
      </div>,
    ).container.querySelector('a[href="/exercice/$exerciseId"]');

  it("le registre sans compte demande la mission suivante au lecteur", () => {
    expect(mountStrategy().capabilities.next).toBe(true);
  });

  it("mission réussie : la suivante est offerte, dans le registre sans compte", async () => {
    checkAnswersPublic.mockResolvedValue({
      correct: 5,
      total: 6,
      scorePct: 83,
      reviewable: true,
      review: [],
    });
    const strategy = mountStrategy();
    await strategy.submit({ ...run, durationSeconds: 60, isQuiz: false, totalQuestions: 6 });
    expect(footer(strategy, 83)?.getAttribute("href")).toBe("/exercice/$exerciseId");
  });

  it("mission ratée : pas de mission suivante, rejouer vient d'abord", async () => {
    checkAnswersPublic.mockResolvedValue({
      correct: 1,
      total: 6,
      scorePct: 17,
      reviewable: true,
      review: [],
    });
    const strategy = mountStrategy();
    await strategy.submit({ ...run, durationSeconds: 60, isQuiz: false, totalQuestions: 6 });
    expect(footer(strategy, 17)).toBeNull();
  });

  it("quiz raté à 70 % : la mission suivante est derrière la porte, elle n'est pas offerte", async () => {
    scoreQuizPublic.mockResolvedValue({ correct: 7, total: 10, scorePct: 70 });
    const strategy = mountStrategy();
    await strategy.submit({ ...run, durationSeconds: 60, isQuiz: true, totalQuestions: 10 });
    expect(footer(strategy, 70)).toBeNull();
  });
});

describe("entraînement public — la première réponse et la porte se mesurent (relevé première visite, §7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holder.strategy = null;
    window.sessionStorage.clear();
    window.localStorage.clear();
    authState.user = null;
  });
  afterEach(() => {
    authState.user = null;
  });

  const gated = {
    exerciseId: "ex-1",
    quizGated: true,
    chapterId: "c1",
    variant: "classic" as const,
  };

  it("la première réponse validée émet public_practice_started, identifiant de catalogue et booléen seulement", () => {
    mountStrategy().onFirstAnswer?.({ exerciseId: "ex-1", isQuiz: true });
    expect(trackProductEvent).toHaveBeenCalledWith("public_practice_started", {
      exercise_id: "ex-1",
      is_quiz: true,
    });
  });

  it("la porte du quiz vue par un visiteur sans compte émet public_gate_shown", async () => {
    const outcome = await mountStrategy().startSession({ ...gated, mode: "practice" });
    expect(outcome).toEqual({ ok: false, kind: "quiz" });
    expect(trackProductEvent).toHaveBeenCalledWith("public_gate_shown", { exercise_id: "ex-1" });
  });

  it("le quiz lui-même n'est jamais une porte : rien n'est émis", async () => {
    const outcome = await mountStrategy().startSession({ ...gated, mode: "quiz" });
    expect(outcome).toEqual({ ok: true, sessionId: "anon" });
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  // Le quiz sans compte dit juste ou faux par la NOTE d'une seule réponse : la correction
  // publique (qui rend la clé) n'est jamais appelée pour lui.
  it("quiz : une réponse se juge par sa note, sans clé ni explication", async () => {
    const one = { sessionId: "anon", exerciseId: "ex-1", questionId: "q1", choice: "b" };
    const checkAnswer = mountStrategy().checkAnswer!;

    scoreQuizPublic.mockResolvedValue({ correct: 0, total: 5, scorePct: 0 });
    await expect(checkAnswer({ ...one, isQuiz: true })).resolves.toEqual({
      questionId: "q1",
      isCorrect: false,
      correctChoice: null,
      explanation: null,
    });
    expect(scoreQuizPublic).toHaveBeenCalledWith({
      data: { exerciseId: "ex-1", answers: [{ questionId: "q1", choice: "b" }] },
    });

    scoreQuizPublic.mockResolvedValue({ correct: 1, total: 5, scorePct: 20 });
    await expect(checkAnswer({ ...one, choice: "a", isQuiz: true })).resolves.toMatchObject({
      isCorrect: true,
      correctChoice: null,
    });
    expect(checkAnswersPublic).not.toHaveBeenCalled();
  });

  it("quiz que le serveur ne note pas : aucun verdict, le lecteur enchaîne", async () => {
    scoreQuizPublic.mockResolvedValue({ correct: 0, total: 0, scorePct: 0 });
    await expect(
      mountStrategy().checkAnswer!({
        sessionId: "anon",
        exerciseId: "ex-1",
        questionId: "q1",
        choice: "b",
        isQuiz: true,
      }),
    ).resolves.toBeNull();
  });

  it("un élève connecté qui passe par cette page n'est pas compté comme visiteur", async () => {
    authState.user = { id: "u1" };
    await mountStrategy().startSession({ ...gated, mode: "practice" });
    expect(trackProductEvent).not.toHaveBeenCalled();
  });
});

describe("entraînement public — le retour au point de départ (é38 lot 1)", () => {
  it("l'invitation du résultat retient la page de l'entraînement", () => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/exercice/ex-1");
    const strategy = mountStrategy();
    const { container } = render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: null,
          xpReward: null,
          chapter: null,
          onReplay: () => {},
          result: {} as never,
          passed: false,
        })}
      </div>,
    );
    fireEvent.click(container.querySelector('a[href="/signup"]') as HTMLElement);

    expect(peekReturnTo()).toBe("/exercice/ex-1");
    window.history.replaceState({}, "", "/");
    window.localStorage.clear();
  });
});

describe("entraînement public — la valeur de la mission dans l'invitation (é38 lot 1, R-8)", () => {
  /** Rend le pied de résultat comme le lecteur le ferait, avec la récompense qu'il lui passe. */
  function renderFooter(xpReward: number | null) {
    const strategy = mountStrategy();
    return render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: null,
          xpReward,
          chapter: null,
          onReplay: () => {},
          result: {} as never,
          passed: false,
        })}
      </div>,
    );
  }

  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
  });

  it("une mission à 40 XP promet « jusqu'à 40 XP » — un gain futur, jamais une perte", () => {
    const { container } = renderFooter(40);

    expect(container.textContent).toContain("jusqu'à 40 XP");
    expect(container.textContent).not.toMatch(/perdu|perdre|ne sont pas conservés/i);
  });

  it("la phrase de valeur REMPLACE la phrase sans chiffre : une seule explication à l'écran", () => {
    const { container } = renderFooter(40);

    expect(container.textContent).not.toContain("Sans compte, tes XP");
  });

  it("sans récompense connue, la phrase actuelle reste — aucun chiffre inventé", () => {
    const { container } = renderFooter(null);

    expect(container.textContent).toContain("Sans compte, tes XP");
    expect(container.textContent).not.toMatch(/jusqu’à \d/);
  });

  it("le chiffre est celui de la mission, rien d'autre", () => {
    const { container } = renderFooter(125);

    expect(container.textContent).toContain("jusqu'à 125 XP");
  });

  it("un connecté ne lit aucune invitation — il garde le lien vers la quête", () => {
    authState.user = { id: "u1" };
    const { container } = renderFooter(40);

    expect(container.querySelector('a[href="/signup"]')).toBeNull();
    expect(container.textContent).not.toContain("jusqu'à 40 XP");
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).not.toBeNull();
  });

  it("pendant la lecture de la session, ni l'une ni l'autre des deux cartes", () => {
    authState.loading = true;
    const { container } = renderFooter(40);

    expect(container.querySelector('a[href="/signup"]')).toBeNull();
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).toBeNull();
  });
});

describe("entraînement public — le <head> rendu par le serveur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("au rendu serveur, la page annonce son exercice, son chapitre et sa matière", async () => {
    vi.stubEnv("SSR", true);
    getExerciseMeta.mockResolvedValue({
      title: "Mission 3",
      mode: "practice",
      chapterTitle: "Les fractions",
      subjectName: "Mathématiques",
    });

    const seeded = await routeOptions.loader({ params: { exerciseId: EX_ID } });
    const head = routeOptions.head({ loaderData: seeded });

    expect(getExerciseMeta).toHaveBeenCalledWith({ data: { exerciseId: EX_ID } });
    expect(head.meta).toContainEqual({ title: "Mission 3 — Les fractions · Na9ra Nal3ab" });
    expect(head.meta).toContainEqual({
      name: "description",
      content:
        "Exercice corrigé, gratuit et sans inscription : Mission 3 (Les fractions · Mathématiques).",
    });
    expect(head.meta).toContainEqual({
      property: "og:url",
      content: `https://www.na9ranal3ab.tn/exercice/${EX_ID}`,
    });
  });

  it("un quiz de compréhension se présente comme tel", async () => {
    vi.stubEnv("SSR", true);
    getExerciseMeta.mockResolvedValue({
      title: "Quiz",
      mode: "quiz",
      chapterTitle: null,
      subjectName: null,
    });
    const seeded = await routeOptions.loader({ params: { exerciseId: EX_ID } });
    const head = routeOptions.head({ loaderData: seeded });
    expect(head.meta).toContainEqual({ title: "Quiz · Na9ra Nal3ab" });
    expect(head.meta).toContainEqual({
      name: "description",
      content: "Quiz de compréhension, gratuit et sans inscription : Quiz.",
    });
  });

  // « Lecture en échec » n'est pas « n'existe pas » : une panne garde la page en
  // 200, avec son titre générique, et le lecteur charge côté client.
  it("lecture en panne : pas de 404, le titre générique reste", async () => {
    vi.stubEnv("SSR", true);
    getExerciseMeta.mockRejectedValue(new Error("db down"));
    expect(await routeOptions.loader({ params: { exerciseId: EX_ID } })).toBeNull();

    expect(routeOptions.head({ loaderData: null })).toEqual({
      meta: [{ title: "Entraînement · Na9ra Nal3ab" }],
    });
  });

  // Le faux 404 du 2026-11-12 : `/exercice/<id inconnu>` répondait HTTP 200.
  it("exercice inconnu : la lecture a réussi sans rien rendre, la page répond 404", async () => {
    vi.stubEnv("SSR", true);
    getExerciseMeta.mockResolvedValue(null);
    await expect(routeOptions.loader({ params: { exerciseId: EX_ID } })).rejects.toEqual({
      isNotFound: true,
    });
  });

  // Décision du 2026-11-13 (option B) : une mission qu'un visiteur neuf trouve
  // fermée est servie, mais pas indexée ; le quiz qui l'ouvre, si.
  it("mission fermée à un visiteur neuf : noindex ; quiz ou mission ouverte : indexable", async () => {
    vi.stubEnv("SSR", true);
    const robotsOf = async (lockedForNewVisitor: boolean) => {
      getExerciseMeta.mockResolvedValue({
        title: "Mission 3",
        mode: "practice",
        chapterTitle: "Les fractions",
        subjectName: "Mathématiques",
        contentLanguage: "fr",
        lockedForNewVisitor,
      });
      const seeded = await routeOptions.loader({ params: { exerciseId: EX_ID } });
      return routeOptions.head({ loaderData: seeded }).meta.find((tag) => tag.name === "robots");
    };
    expect(await robotsOf(true)).toEqual({ name: "robots", content: "noindex" });
    expect(await robotsOf(false)).toBeUndefined();
  });

  it("adresse qui n'a pas la forme d'un uuid : 404 sans interroger la base", async () => {
    vi.stubEnv("SSR", true);
    await expect(routeOptions.loader({ params: { exerciseId: "pas-un-uuid" } })).rejects.toEqual({
      isNotFound: true,
    });
    expect(getExerciseMeta).not.toHaveBeenCalled();
  });

  it("dans le navigateur, le loader ne lit rien", () => {
    vi.stubEnv("SSR", false);
    expect(routeOptions.loader({ params: { exerciseId: EX_ID } })).toBeNull();
    expect(getExerciseMeta).not.toHaveBeenCalled();
  });
});

describe("entraînement public — l'invitation à installer (é40 lot 3, R-11)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holder.strategy = null;
    authState.user = null;
    authState.loading = false;
  });

  function renderFooter(passed: boolean) {
    const strategy = mountStrategy();
    return render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: "ex-2",
          xpReward: null,
          chapter: null,
          onReplay: () => {},
          result: { scorePct: passed ? 100 : 20 } as never,
          passed,
        })}
      </div>,
    ).container;
  }

  it("⭐ quiz ou mission réussis ⇒ l'invitation est proposable, au registre élève", () => {
    const nudge = renderFooter(true).querySelector('[data-testid="install-nudge"]');
    expect(nudge).toHaveAttribute("data-eligible", "true");
    expect(nudge).toHaveAttribute("data-audience", "student");
  });

  it("⭐ quiz raté ⇒ rien n'est proposable", () => {
    const nudge = renderFooter(false).querySelector('[data-testid="install-nudge"]');
    expect(nudge).toHaveAttribute("data-eligible", "false");
  });

  it("⭐ elle se pose SOUS « Quête suivante » et les actions, et AVANT l'invitation au compte, qui reste en dernier", () => {
    const container = renderFooter(true);
    const order = (selector: string) =>
      Array.from(container.querySelectorAll("*")).indexOf(
        container.querySelector(selector) as Element,
      );
    const nudge = order('[data-testid="install-nudge"]');
    expect(order('[data-testid="practice-next"]')).toBeLessThan(nudge);
    expect(order("button")).toBeLessThan(nudge);
    expect(nudge).toBeLessThan(order('a[href="/signup"]'));
  });

  it("⭐ un élève connecté qui réussit ici la voit aussi (R-11 : connecté ou non)", () => {
    authState.user = { id: "u1" };
    const nudge = renderFooter(true).querySelector('[data-testid="install-nudge"]');
    expect(nudge).toHaveAttribute("data-eligible", "true");
  });
});

describe("entraînement public — « Garder ce chapitre » (é40 lot 4, R-15 à R-17)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holder.strategy = null;
    authState.user = null;
    authState.loading = false;
  });

  const chapter = { id: "c1", title: "Les fractions", subjectName: "Mathématiques" };

  function renderFooter(passed: boolean, withChapter: typeof chapter | null = chapter) {
    const strategy = mountStrategy();
    return render(
      <div>
        {strategy.renderResultFooter({
          exerciseId: "ex-1",
          subjectId: "s1",
          nextExerciseId: "ex-2",
          xpReward: null,
          chapter: withChapter,
          onReplay: () => {},
          result: { scorePct: passed ? 80 : 20, correct: passed ? 4 : 1, total: 5 } as never,
          passed,
        })}
      </div>,
    ).container;
  }
  const row = (container: HTMLElement) => container.querySelector('[data-testid="keep-row"]');

  it("US-7 — fin d'entraînement sans compte ⇒ la rangée, avec le CHAPITRE de l'exercice", () => {
    const keep = row(renderFooter(false));
    expect(keep).toHaveAttribute("data-chapter", "c1");
    expect(keep).toHaveAttribute("data-title", "Les fractions");
    expect(keep).toHaveAttribute("data-subject", "Mathématiques");
    expect(keep).toHaveAttribute("data-surface", "practice");
  });

  it("US-8 — réussite ⇒ le score est confié à la rangée (« Partager ma réussite »)", () => {
    expect(row(renderFooter(true))).toHaveAttribute("data-success", "4/5");
  });

  it("R-17 — échec ⇒ aucun score confié : pas de partage de réussite", () => {
    expect(row(renderFooter(false))).toHaveAttribute("data-success", "");
  });

  it("elle se pose SOUS les actions, AVANT l'invitation à installer, le compte restant en dernier", () => {
    const container = renderFooter(true);
    const order = (selector: string) =>
      Array.from(container.querySelectorAll("*")).indexOf(
        container.querySelector(selector) as Element,
      );
    const keep = order('[data-testid="keep-row"]');
    expect(order('[data-testid="practice-next"]')).toBeLessThan(keep);
    expect(order("button")).toBeLessThan(keep);
    expect(keep).toBeLessThan(order('[data-testid="install-nudge"]'));
    expect(order('[data-testid="install-nudge"]')).toBeLessThan(order('a[href="/signup"]'));
  });

  it("un exercice hors chapitre n'a pas de lien à donner : pas de rangée", () => {
    expect(row(renderFooter(true, null))).toBeNull();
  });

  it("un élève connecté, ou une session encore inconnue : pas de rangée (périmètre du lot)", () => {
    authState.user = { id: "u1" };
    expect(row(renderFooter(true))).toBeNull();
    authState.user = null;
    authState.loading = true;
    expect(row(renderFooter(true))).toBeNull();
  });
});

describe("un élève connecté joue la quête, pas l'entraînement sans compte (Q-2, audit du 2026-11-21)", () => {
  beforeEach(() => {
    navigateSpy.mockReset();
    authState.loading = false;
  });
  afterEach(() => {
    authState.user = null;
    roleState.role = null;
    roleState.isLoaded = false;
  });

  it("passe à /quest dès que session et rôle sont lus, sans laisser cette page dans l'historique", () => {
    authState.user = { id: "u1" };
    roleState.role = "student";
    roleState.isLoaded = true;
    render(<Page />);
    expect(navigateSpy).toHaveBeenCalledWith({
      to: "/quest/$exerciseId",
      params: { exerciseId: "ex-1" },
      replace: true,
    });
  });

  it("attend le rôle : rien ne part tant qu'il n'est pas lu", () => {
    authState.user = { id: "u1" };
    render(<Page />);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it("un parent n'a pas de quête : il reste sur l'entraînement", () => {
    authState.user = { id: "u1" };
    roleState.role = "parent";
    roleState.isLoaded = true;
    render(<Page />);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it("un visiteur sans compte reste ici", () => {
    roleState.isLoaded = true;
    render(<Page />);
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
