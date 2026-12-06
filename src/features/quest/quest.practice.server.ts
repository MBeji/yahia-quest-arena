// La correction PUBLIQUE, sans session ni XP — ce que l'élève sans compte (ou
// connecté, en entraînement libre) reçoit quand il valide. Sortie de
// `quest.server.ts` (2026-10-30), à 746 lignes de code pour un plafond de 750 :
// elle ne partage rien avec le chemin qui enregistre une tentative. Texte
// déplacé à l'identique.

import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { optionalSupabaseAuth } from "@/shared/integrations/supabase/optional-auth-middleware";
import { supabaseAdmin } from "@/shared/integrations/supabase/client.server";
import { VISITOR_IP_HEADER, visitorIp } from "@/shared/integrations/supabase/visitor-ip";
import { isRateLimited, isRateLimitedLocal } from "@/shared/lib/rate-limit";
import { failRateLimited, failWithClientError, isRateLimitedError } from "@/shared/lib/safe-error";
import { logger } from "@/shared/lib/logger";
import type { Database } from "@/shared/integrations/supabase/types";
import { MAX_CHOICE_LENGTH } from "@/shared/lib/answer-formats";
import { assertAnswerFormats } from "@/features/quest/answer-format-guard";

// ---------- Public practice correction (anonymous-capable) ----------
export type PracticeReviewItem = {
  questionId: string;
  selectedChoice: string;
  isCorrect: boolean;
  correctChoice: string | null;
  explanation: string | null;
};

/**
 * Public, stateless correction for anonymous (or signed-in) practice. Calls the
 * SECURITY DEFINER check_answers RPC — no session, no attempt, no XP. Returns the
 * per-question correction for admin practice/boss exercises; comprehension quizzes
 * and parent content yield an empty, non-reviewable result. The RPC withholds the
 * `explanation` from anonymous callers (auth.uid() IS NULL) — hint-economy content
 * (audit #1) — so `correctChoice` is set but `explanation` is null for visitors.
 */
export const checkAnswersPublic = createServerFn({ method: "POST" })
  .middleware([optionalSupabaseAuth])
  .validator((d) =>
    z
      .object({
        exerciseId: z.guid(),
        answers: z
          .array(
            z.object({ questionId: z.guid(), choice: z.string().min(1).max(MAX_CHOICE_LENGTH) }),
          )
          .min(1)
          .max(100),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Anti-abuse. Signed-in callers use the persistent limiter (keyed by user);
    // anonymous ones first meet an in-memory limiter by IP (check_rate_limit
    // requires auth.uid()), then the durable per-visitor tier in the database
    // (60/min per address — an address can be shared: CGNAT, a family box).
    const limited = userId
      ? await isRateLimited(supabase, `check_answers_${userId}`, 30, 60_000)
      : isRateLimitedLocal(`check_answers_ip_${visitorIp()}`, 60, 60_000);
    if (limited) {
      // Un code stable, que le client traduit (étude 38, R-15) — jamais une phrase
      // en français dans un `throw` : l'élève lit peut-être l'arabe.
      failRateLimited("quest.checkAnswersPublic");
    }

    await assertAnswerFormats(supabase, "quest.checkAnswersPublic", data.exerciseId, data.answers);

    // Un visiteur sans compte est corrigé par la clé service, son IP posée : la borne
    // durable le compte alors comme UN visiteur (voir `visitor-ip.ts`). Un compte connecté
    // appelle sous sa propre identité (palier compte).
    const args = { p_exercise_id: data.exerciseId, p_answers: data.answers };
    const { data: rows, error } = await (userId
      ? supabase.rpc("check_answers", args)
      : supabaseAdmin.rpc("check_answers", args).setHeader(VISITOR_IP_HEADER, visitorIp()));
    // La borne durable (palier visiteur, compte ou global) : le même code traduit que
    // le premier étage, pour que l'élève lise « réessaie dans un instant » dans sa langue.
    if (isRateLimitedError(error)) failRateLimited("quest.checkAnswersPublic");
    if (error) {
      failWithClientError(
        "quest.checkAnswersPublic",
        error,
        "Impossible de corriger l'entraînement.",
      );
    }

    const list = Array.isArray(rows)
      ? (rows as Array<{
          question_id: string;
          is_correct: boolean;
          correct_option: string | null;
          explanation: string | null;
        }>)
      : [];
    const byId = new Map(list.map((row) => [row.question_id, row]));

    const review: PracticeReviewItem[] = [];
    for (const answer of data.answers) {
      const row = byId.get(answer.questionId);
      if (!row) continue;
      review.push({
        questionId: answer.questionId,
        selectedChoice: answer.choice,
        isCorrect: row.is_correct,
        correctChoice: row.correct_option,
        explanation: row.explanation,
      });
    }

    const total = review.length;
    const correct = review.filter((item) => item.isCorrect).length;
    const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;

    return { reviewable: total > 0, correct, total, scorePct, review };
  });

// ---------- Public quiz scoring (anonymous gate parity) ----------
/**
 * Public, stateless SCORING for the comprehension quiz. Mirrors the connected gate
 * WITHOUT leaking it: calls the SECURITY DEFINER `score_quiz` RPC, which returns
 * only the aggregate (correct count + total) for admin mode='quiz' exercises —
 * never per-question correctness, the correct option, or explanations. So an
 * anonymous visitor can self-validate their comprehension and unlock a chapter's
 * practice client-side, exactly like a signed-in student (whose quiz attempts also
 * return a score only). No session, no attempt, no XP.
 */
export const scoreQuizPublic = createServerFn({ method: "POST" })
  .middleware([optionalSupabaseAuth])
  .validator((d) =>
    z
      .object({
        exerciseId: z.guid(),
        answers: z
          .array(
            z.object({ questionId: z.guid(), choice: z.string().min(1).max(MAX_CHOICE_LENGTH) }),
          )
          .min(1)
          .max(100),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Anti-abuse — same split as checkAnswersPublic: persistent limiter for
    // signed-in callers, best-effort in-memory IP limiter for anonymous ones.
    const limited = userId
      ? await isRateLimited(supabase, `score_quiz_${userId}`, 30, 60_000)
      : isRateLimitedLocal(`score_quiz_ip_${visitorIp()}`, 60, 60_000);
    if (limited) {
      // Un code stable, que le client traduit (étude 38, R-15) — jamais une phrase
      // en français dans un `throw` : l'élève lit peut-être l'arabe.
      failRateLimited("quest.scoreQuizPublic");
    }

    await assertAnswerFormats(supabase, "quest.scoreQuizPublic", data.exerciseId, data.answers);

    // Même partage que checkAnswersPublic : visiteur → clé service + son IP.
    const args = { p_exercise_id: data.exerciseId, p_answers: data.answers };
    const { data: rows, error } = await (userId
      ? supabase.rpc("score_quiz", args)
      : supabaseAdmin.rpc("score_quiz", args).setHeader(VISITOR_IP_HEADER, visitorIp()));
    if (isRateLimitedError(error)) failRateLimited("quest.scoreQuizPublic");
    if (error) {
      failWithClientError("quest.scoreQuizPublic", error, "Impossible de corriger le quiz.");
    }

    const row = Array.isArray(rows)
      ? (rows[0] as { correct?: number; total?: number } | undefined)
      : undefined;
    const total = Number(row?.total ?? 0);
    const correct = Number(row?.correct ?? 0);
    const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { correct, total, scorePct };
  });

// ---------- Public practice page — what its <head> needs, nothing more ----------

/**
 * Même règle que la porte du quiz (`getSubject`, `getChapterLesson`) : seules les
 * missions d'une matière SCOLAIRE (classe définie) sont fermées, et seulement si
 * leur chapitre a un quiz. Un quiz ne l'est jamais. Une lecture d'une ligne, faite
 * seulement pour une mission scolaire ; en échec, la mission est tenue pour fermée
 * (au pire, `noindex` sur une page qu'un robot verrait verrouillée de toute façon).
 */
async function isLockedForNewVisitor(
  supabase: SupabaseClient<Database>,
  exercise: { mode: string; chapterId: string | null; gradeId: string | null },
): Promise<boolean> {
  if (exercise.mode === "quiz" || exercise.gradeId === null || exercise.chapterId === null) {
    return false;
  }
  const { data, error } = await supabase
    .from("exercises")
    .select("id")
    .eq("chapter_id", exercise.chapterId)
    .eq("mode", "quiz")
    .limit(1);
  if (error) {
    logger.warn("quest.getExerciseMeta: quiz lookup failed", { error: error.message });
    return true;
  }
  return (data ?? []).length > 0;
}

/** Les trois noms qui décrivent une page d'entraînement à un moteur de recherche. */
export type ExerciseMeta = {
  title: string;
  mode: string;
  chapterTitle: string | null;
  subjectName: string | null;
  /** Langue du contenu (`subjects.content_language`), pour `og:locale`. */
  contentLanguage: string | null;
  /**
   * Un visiteur NEUF trouve-t-il cet exercice fermé ? Vrai pour une mission d'un
   * chapitre SCOLAIRE qui a un quiz de compréhension : elle ne s'ouvre qu'après ce
   * quiz (cours → quiz → missions). La page porte alors `noindex` — un moteur n'y
   * verrait que l'écran « exercice verrouillé » (décision du 2026-11-13, option B).
   */
  lockedForNewVisitor: boolean;
};

/**
 * Le titre d'un exercice, celui de son chapitre et le nom de sa matière — de quoi
 * écrire le `<title>` et la description de `/exercice/$id` au rendu serveur (les
 * 5 477 pages du sitemap portaient toutes « Entraînement · Na9ra Nal3ab »).
 *
 * Volontairement PAS `getExercise` : celle-ci lit aussi les questions, l'inventaire
 * et la porte du quiz, que le lecteur recharge de toute façon avec la session de
 * l'élève. Ici une seule lecture, trois chaînes, aucune question.
 *
 * Deux issues à ne pas confondre (la page en fait deux réponses HTTP) :
 *  - `null` — la lecture a RÉUSSI et n'a rien rendu : l'exercice n'existe pas, ou
 *    n'est pas public (RLS : l'anonyme ne lit que `source = 'admin'`). La page
 *    répond 404.
 *  - une erreur levée — la lecture a ÉCHOUÉ : panne passagère, la page garde son
 *    titre générique et le lecteur charge côté client.
 */
export const getExerciseMeta = createServerFn({ method: "GET" })
  .middleware([optionalSupabaseAuth])
  .validator((d) => z.object({ exerciseId: z.guid() }).parse(d))
  .handler(async ({ data, context }): Promise<ExerciseMeta | null> => {
    const { data: row, error } = await context.supabase
      .from("exercises")
      .select(
        "title, mode, chapter_id, chapters(title), subjects(name_fr, content_language, grade_id)",
      )
      .eq("id", data.exerciseId)
      .maybeSingle();
    if (error) {
      failWithClientError("quest.getExerciseMeta", error, "Impossible de charger l'exercice.");
    }
    if (!row) return null;
    return {
      title: row.title,
      mode: row.mode,
      chapterTitle: row.chapters?.title ?? null,
      subjectName: row.subjects?.name_fr ?? null,
      contentLanguage: row.subjects?.content_language ?? null,
      lockedForNewVisitor: await isLockedForNewVisitor(context.supabase, {
        mode: row.mode,
        chapterId: row.chapter_id,
        gradeId: row.subjects?.grade_id ?? null,
      }),
    };
  });
