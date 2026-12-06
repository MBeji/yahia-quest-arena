// @vitest-environment node
/**
 * `getSubject` — split out of `quest.test.ts` on 2026-08-10.
 *
 * Not an arbitrary tidy-up: `quest.test.ts` had reached the 750-line `max-lines`
 * ceiling, and adding the L1 regression test below pushed it over. The gate is
 * not the thing to weaken (AGENTS.md, DoD §2), so the file was split along the
 * seam it already had — one server function per file. The mock harness is
 * duplicated because `vi.mock` is hoisted per file and cannot be shared; that is
 * the pattern the sibling `quest-anon.test.ts` already follows.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ---- Mocks ----
const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockSupabase = { from: mockFrom, rpc: mockRpc };

let capturedHandlers: Record<string, (...args: unknown[]) => unknown> = {};

vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ server: (fn: unknown) => fn }),
  createServerFn: ({ method }: { method: string }) => {
    let handlerFn: (opts: unknown) => unknown;
    let validatorFn: ((d: unknown) => unknown) | undefined;
    const chain = {
      middleware: () => chain,
      validator: (fn: (d: unknown) => unknown) => {
        validatorFn = fn;
        return chain;
      },
      handler: (fn: (opts: unknown) => unknown) => {
        handlerFn = fn;
        const wrapped = async (input: unknown) => {
          const data = validatorFn ? validatorFn(input) : input;
          return handlerFn({
            data,
            context: { supabase: mockSupabase, userId: "user-123", claims: { sub: "user-123" } },
          });
        };
        // Store by method to allow differentiation
        capturedHandlers[method + "_" + Object.keys(capturedHandlers).length] = wrapped;
        return wrapped;
      },
    };
    return chain;
  },
}));

vi.mock("@/shared/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: "mock-middleware",
}));

vi.mock("@/shared/integrations/supabase/optional-auth-middleware", () => ({
  optionalSupabaseAuth: "mock-optional-middleware",
}));

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: vi.fn(() => ({ headers: new Headers() })),
}));

vi.mock("@/shared/lib/rate-limit", () => ({
  isRateLimited: vi.fn().mockResolvedValue(false),
  isRateLimitedLocal: vi.fn().mockReturnValue(false),
}));

vi.mock("@/shared/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

// ---- Helpers ----
function mockQuery(data: unknown, error: unknown = null) {
  const chain: Record<string, unknown> = {};
  const result = { data, error };
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.order = vi.fn().mockReturnValue(chain);
  chain.limit = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockReturnValue(result);
  chain.maybeSingle = vi.fn().mockReturnValue(result);
  chain.insert = vi.fn().mockReturnValue(chain);
  chain.in = vi.fn().mockReturnValue(chain);
  chain.gte = vi.fn().mockReturnValue(chain);
  chain.not = vi.fn().mockReturnValue(chain);
  chain.neq = vi.fn().mockReturnValue(chain);
  // Make the chain itself resolve like a promise with data/error
  chain.then = (fn: (v: unknown) => unknown) => fn(result);
  Object.assign(chain, result);
  return chain;
}
describe("gamification.quest — getSubject", () => {
  beforeEach(() => {
    vi.resetModules();
    capturedHandlers = {};
    mockFrom.mockReset();
    mockRpc.mockReset();
  });

  it("returns subject, chapters, exercises, and the progress ledger", async () => {
    const subjectData = { id: "subj-1", name_fr: "Math" };
    const chaptersData = [{ id: "ch-1", title: "Chapter 1" }];
    const exercisesData = [{ id: "ex-1", title: "Exercise 1" }];
    // La charge de `get_subject_progress` (étude 34) : elle voyage BRUTE jusqu'au hub,
    // qui la lit par `parseSubjectProgress`. La server fn ne la retouche pas.
    const progressData = {
      subjectId: "subj-1",
      seals: [],
      nextSeal: null,
      effort: { missionsCounted: 1, xp: 20, chaptersStarted: 1, chaptersMastered: 0 },
      chapters: [],
      missions: [{ exerciseId: "ex-1", counted: true, bestClassic: 85 }],
    };

    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") return mockQuery(subjectData);
      if (table === "chapters") return mockQuery(chaptersData);
      if (table === "exercises") return mockQuery(exercisesData);
      return mockQuery([]);
    });
    mockRpc.mockImplementation((fn: string) => {
      if (fn === "get_subject_progress") return { data: progressData, error: null };
      return { data: [], error: null };
    });

    const { getSubject } = await import("@/features/quest");
    const result = await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "subj-1",
    });

    expect(result).toEqual({
      subject: subjectData,
      chapters: chaptersData,
      exercises: exercisesData,
      progress: progressData,
      quizPassedByChapter: {},
      viewer: { level: 0, isPremium: false, hasEntitlement: true, unrestricted: false },
      // Recall availability (étude 17) — empty here: the mocked RPC resolves nothing.
      recall: { eligibleByExercise: {}, unlockedByExercise: {}, bestByExercise: {} },
      // Level anchor (étude 15 lot 7) — null here: the mocked RPC resolves no parcours.
      parcours: null,
    });
  });

  // Audit perf data-01 (2026-10-31) : la ligne `chapters` porte le cours et le résumé
  // markdown — chapitres + missions pesaient 93 KB médian, 1 445 KB max par matière
  // sur le corpus, contre 15 KB / 122 KB avec les colonnes nommées — que ni le hub ni
  // le lecteur de quête ne lisent, et cet appel part à chaque vue du hub et à chaque
  // mission connectée. Le test épingle les colonnes demandées : un retour à `*` (ou
  // l'ajout de `lesson_content`/`summary`) le fait échouer.
  it("ne demande aux chapitres et aux missions que les colonnes que le hub consomme", async () => {
    const chains: Record<string, ReturnType<typeof mockQuery>> = {};
    mockFrom.mockImplementation((table: string) => {
      chains[table] ??= mockQuery(table === "subjects" ? { id: "subj-1" } : []);
      return chains[table];
    });
    mockRpc.mockReturnValue({ data: null, error: null });

    const { getSubject } = await import("@/features/quest");
    await (getSubject as unknown as (d: unknown) => Promise<unknown>)({ subjectId: "subj-1" });

    expect(chains.chapters?.select).toHaveBeenCalledWith(
      "id,title,description,domain,display_order",
    );
    expect(chains.exercises?.select).toHaveBeenCalledWith(
      "id,chapter_id,mode,title,difficulty,xp_reward,source,display_order",
    );
    for (const table of ["chapters", "exercises"]) {
      for (const [columns] of (chains[table]?.select as ReturnType<typeof vi.fn>).mock.calls) {
        expect(columns).not.toBe("*");
        expect(columns).not.toMatch(/lesson_content|summary/);
      }
    }
  });

  // Prod, 2026-11-12 → 2026-12-02 : 24 « quest.getSubject — Cannot coerce the result to
  // a single JSON object » en `error`. Chaque fois une adresse `/matiere/<id inconnu>` :
  // `.single()` transformait « aucune ligne » en erreur. Le mock reproduit PostgREST —
  // `.single()` lève PGRST116 sur zéro ligne, `.maybeSingle()` rend `null`.
  it("matière absente : notFound(), rien en `error`", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table !== "subjects") return mockQuery([]);
      const chain = mockQuery(null);
      chain.single = vi.fn().mockReturnValue({
        data: null,
        error: { code: "PGRST116", message: "Cannot coerce the result to a single JSON object" },
      });
      return chain;
    });
    mockRpc.mockReturnValue({ data: null, error: null });

    const { getSubject } = await import("@/features/quest");
    const { isNotFound } = await import("@tanstack/react-router");
    const outcome = await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "math-9eme",
    }).catch((e: unknown) => e);

    expect(isNotFound(outcome)).toBe(true);
    const { logger } = await import("@/shared/lib/logger");
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("throws on subject fetch error", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") return mockQuery(null, { message: "Not found" });
      return mockQuery([]);
    });
    mockRpc.mockReturnValue({ data: [], error: null });

    const { getSubject } = await import("@/features/quest");

    await expect(
      (getSubject as unknown as (d: unknown) => Promise<unknown>)({ subjectId: "bad-id" }),
    ).rejects.toThrow("Impossible de charger la matière.");
  });

  // Audit de navigation du 2026-11-21 (N-18) : pendant une publication de contenu, la lecture
  // des missions expirait et `?? []` rendait une matière « sans mission », sans rien en dire.
  it.each(["chapters", "exercises"])(
    "lève quand la lecture de %s échoue : une panne n'est pas une matière vide",
    async (failing) => {
      mockFrom.mockImplementation((table: string) => {
        if (table === "subjects") return mockQuery({ id: "subj-1", name_fr: "Math" });
        if (table === failing) {
          return mockQuery(null, { message: "canceling statement due to statement timeout" });
        }
        return mockQuery([]);
      });
      mockRpc.mockReturnValue({ data: [], error: null });

      const { getSubject } = await import("@/features/quest");

      await expect(
        (getSubject as unknown as (d: unknown) => Promise<unknown>)({ subjectId: "subj-1" }),
      ).rejects.toThrow("Impossible de charger la matière.");
    },
  );

  it("degrades to no progress on a get_subject_progress RPC error", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") return mockQuery({ id: "s1" });
      if (table === "chapters") return mockQuery([]);
      if (table === "exercises") return mockQuery([]);
      return mockQuery([]);
    });
    mockRpc.mockReturnValue({ data: null, error: { message: "RPC fail" } });

    const { getSubject } = await import("@/features/quest");

    const result = await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "s1",
    });
    // `null`, pas `{}` : le hub lit « pas de compte », donc l'expérience anonyme —
    // une progression indisponible ne doit pas se lire « zéro étoile ».
    expect((result as Record<string, unknown>).progress).toBeNull();
  });

  // The progress RPC rides in the same Promise.all as the content queries
  // (perf audit L1). A rejection there must still degrade to "no progress"
  // and never take the whole page down with it.
  it("degrades to no progress — and still loads the subject — when the RPC THROWS", async () => {
    const subjectData = { id: "s1", name_fr: "Math" };
    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") return mockQuery(subjectData);
      if (table === "chapters") return mockQuery([]);
      if (table === "exercises") return mockQuery([]);
      return mockQuery([]);
    });
    mockRpc.mockImplementation((fn: string) => {
      if (fn === "get_subject_progress") return Promise.reject(new Error("network down"));
      return { data: [], error: null };
    });

    const { getSubject } = await import("@/features/quest");

    const result = (await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "s1",
    })) as Record<string, unknown>;

    expect(result.progress).toBeNull();
    expect(result.subject).toEqual(subjectData);
  });

  // Accès de test (compte admin, 2026-09-05) : une matière SCOLAIRE dont le chapitre
  // porte un quiz, vue par un admin puis par un élève sans tentative. La RPC de
  // démarrage décide (pgTAP 97) ; ici on vérifie que le hub AFFICHE la même chose.
  function mockSchoolWorld(tables: string[]) {
    mockFrom.mockImplementation((table: string) => {
      tables.push(table);
      if (table === "subjects")
        return mockQuery({
          id: "subj-1",
          name_fr: "Math",
          grade_id: "g-9eme",
          theme_id: "ecole-tn",
        });
      if (table === "chapters") return mockQuery([{ id: "ch-1", title: "Chapter 1" }]);
      if (table === "exercises")
        return mockQuery([
          { id: "ex-1", chapter_id: "ch-1", mode: "quiz", title: "Quiz" },
          { id: "ex-2", chapter_id: "ch-1", mode: "practice", title: "Mission" },
        ]);
      if (table === "profiles") return mockQuery({ level: 3 });
      return mockQuery([]);
    });
  }
  function mockRpcs(isAdmin: boolean) {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === "is_admin") return { data: isAdmin, error: null };
      if (fn === "get_recall_availability")
        return {
          data: [
            { exercise_id: "ex-2", eligible_count: 3, unlocked: false, best_recall_pct: null },
          ],
          error: null,
        };
      return { data: null, error: null };
    });
  }
  type HubView = {
    quizPassedByChapter: Record<string, boolean>;
    recall: { unlockedByExercise: Record<string, boolean> };
    viewer: Record<string, unknown>;
  };

  it("compte de test (admin) : toutes les portes affichées ouvertes, sans lire les tentatives", async () => {
    const tables: string[] = [];
    mockSchoolWorld(tables);
    mockRpcs(true);

    const { getSubject } = await import("@/features/quest");
    const result = (await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "subj-1",
    })) as HubView;

    expect(result.quizPassedByChapter).toEqual({ "ch-1": true });
    expect(result.recall.unlockedByExercise).toEqual({ "ex-2": true });
    expect(result.viewer).toEqual({
      level: 3,
      isPremium: false,
      hasEntitlement: true,
      unrestricted: true,
    });
    // La porte du quiz est levée d'office : la lecture des tentatives n'a pas lieu.
    expect(tables).not.toContain("attempts");
  });

  it("témoin : le même chapitre reste fermé à un élève sans tentative, et ses tentatives sont lues", async () => {
    const tables: string[] = [];
    mockSchoolWorld(tables);
    mockRpcs(false);

    const { getSubject } = await import("@/features/quest");
    const result = (await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "subj-1",
    })) as HubView;

    expect(result.quizPassedByChapter).toEqual({ "ch-1": false });
    expect(result.recall.unlockedByExercise).toEqual({ "ex-2": false });
    expect(result.viewer).toMatchObject({ unrestricted: false });
    expect(tables).toContain("attempts");
  });

  // Garde d'exercice (20261129130000) : un quiz réussi avec 3 sorties de fenêtre ou plus
  // n'ouvre pas le chapitre — miroir de `chapter_quiz_cleared`.
  it.each([
    [2, true],
    [3, false],
  ])("quiz réussi avec %i sortie(s) de fenêtre : chapitre ouvert = %s", async (losses, open) => {
    const tables: string[] = [];
    mockSchoolWorld(tables);
    const school = mockFrom.getMockImplementation()!;
    mockFrom.mockImplementation((table: string) =>
      table === "attempts"
        ? mockQuery([
            { exercise_id: "ex-1", duration_seconds: 120, total_count: 10, focus_losses: losses },
          ])
        : school(table),
    );
    mockRpcs(false);

    const { getSubject } = await import("@/features/quest");
    const result = (await (getSubject as unknown as (d: unknown) => Promise<unknown>)({
      subjectId: "subj-1",
    })) as HubView;

    expect(result.quizPassedByChapter).toEqual({ "ch-1": open });
  });

  // Audit perf rt-04 (2026-11-12). La disponibilité des Rappels et l'ancre de parcours
  // attendaient la fin des lectures de contenu, puis l'une l'autre : quatre vagues en
  // série pour une page publique. Elles partent maintenant AVEC le contenu. Le test
  // retient la lecture des missions et regarde ce qui est déjà parti — sans le
  // correctif, ni l'une ni l'autre ne l'est.
  it("lance les Rappels et l'ancre de parcours sans attendre les lectures de contenu", async () => {
    let releaseExercises: (v: unknown) => void = () => {};
    const exercisesPending = new Promise((resolve) => {
      releaseExercises = resolve;
    });
    const subjectReads: string[] = [];
    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") {
        subjectReads.push(table);
        return mockQuery({ id: "subj-1", name_fr: "Math", theme_id: "school", grade_id: "g6" });
      }
      if (table === "exercises") {
        const chain = mockQuery([]);
        chain.then = (fn: (v: unknown) => unknown) => exercisesPending.then(fn);
        return chain;
      }
      if (table === "parcours") return mockQuery({ id: "p-1", name_fr: "6e", is_premium: false });
      return mockQuery([]);
    });
    const rpcCalls: string[] = [];
    mockRpc.mockImplementation((fn: string) => {
      rpcCalls.push(fn);
      if (fn === "resolve_subject_parcours") return Promise.resolve({ data: "p-1", error: null });
      return Promise.resolve({ data: null, error: null });
    });

    const { getSubject } = await import("@/features/quest");
    const pending = (
      getSubject as unknown as (d: unknown) => Promise<{ parcours: { id: string } | null }>
    )({ subjectId: "subj-1" });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(rpcCalls).toContain("get_recall_availability");
    expect(rpcCalls).toContain("resolve_subject_parcours");

    releaseExercises({ data: [], error: null });
    const result = await pending;
    expect(result.parcours).toMatchObject({ id: "p-1" });
    // La ligne `subjects` sert deux lecteurs (le lot et l'ancre) : UNE seule requête.
    expect(subjectReads).toHaveLength(1);
  });
});
