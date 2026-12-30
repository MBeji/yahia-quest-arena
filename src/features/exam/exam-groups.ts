/**
 * Le rangement du catalogue des examens blancs (étude 02, suite du 2026-11-22).
 *
 * Tant qu'il n'y avait qu'un concours blanc, une liste suffisait. Avec les
 * épreuves par matière que le corpus déclare, l'élève cherche « mes épreuves
 * d'arabe », pas la quatorzième carte d'une file : on range par matière.
 *
 * L'ordre n'est décidé nulle part ici. `list_mock_exams` rend les examens triés
 * par `display_order` ; ce module ne fait que les regrouper EN GARDANT cet ordre
 * — les concours blancs multi-matières d'abord (ils n'ont pas de matière), puis
 * chaque matière dans l'ordre où son premier examen apparaît. Le corpus règle
 * donc l'ordre des groupes par ses `displayOrder`, sans second réglage côté écran.
 */

import { isBacParcours } from "./bac-parcours";

/** Ce que le rangement lit d'un examen — la forme de liste le porte déjà. */
export interface GroupableExam {
  parcoursId: string;
  subjectId: string | null;
  subjectName: string | null;
}

export interface ExamGroup<T extends GroupableExam> {
  /** Clé stable pour React : l'id de la matière, ou `mixed` pour les blancs multi-matières. */
  key: string;
  subjectId: string | null;
  /** Nom de la matière tel que le catalogue le sert ; `null` pour le groupe multi-matières. */
  subjectName: string | null;
  exams: T[];
}

export const MIXED_EXAM_GROUP_KEY = "mixed";
/**
 * Au bac, une épreuve peut couvrir deux matières (physique + chimie) sans être un
 * « concours blanc — toutes les matières » : elle a son groupe, et son propre titre.
 */
export const SEVERAL_SUBJECTS_GROUP_KEY = "several";

export function groupExamsBySubject<T extends GroupableExam>(exams: readonly T[]): ExamGroup<T>[] {
  const mixed: T[] = [];
  const several: T[] = [];
  const bySubject = new Map<string, ExamGroup<T>>();
  for (const exam of exams) {
    if (exam.subjectId === null) {
      (isBacParcours(exam.parcoursId) ? several : mixed).push(exam);
      continue;
    }
    const group = bySubject.get(exam.subjectId);
    if (group) {
      group.exams.push(exam);
      // Un nom manquant sur le premier examen (matière lue pendant qu'on la
      // republiait) ne doit pas rendre tout le groupe anonyme.
      group.subjectName ??= exam.subjectName;
    } else {
      bySubject.set(exam.subjectId, {
        key: exam.subjectId,
        subjectId: exam.subjectId,
        subjectName: exam.subjectName,
        exams: [exam],
      });
    }
  }
  const groups: ExamGroup<T>[] = [];
  if (mixed.length > 0) {
    groups.push({ key: MIXED_EXAM_GROUP_KEY, subjectId: null, subjectName: null, exams: mixed });
  }
  if (several.length > 0) {
    groups.push({
      key: SEVERAL_SUBJECTS_GROUP_KEY,
      subjectId: null,
      subjectName: null,
      exams: several,
    });
  }
  groups.push(...bySubject.values());
  return groups;
}

/**
 * Les examens de la classe de l'élève d'un côté, ceux des autres classes de l'autre.
 * Sans classe connue (parent, professeur, compte neuf), rien n'est « ailleurs ».
 */
export function splitExamsByParcours<T extends GroupableExam>(
  exams: readonly T[],
  parcoursId: string | null,
): { mine: T[]; others: T[] } {
  if (parcoursId === null) return { mine: [...exams], others: [] };
  return {
    mine: exams.filter((exam) => exam.parcoursId === parcoursId),
    others: exams.filter((exam) => exam.parcoursId !== parcoursId),
  };
}

interface SittableExam {
  mySessions: readonly { kind: "ranked" | "practice"; finishedAt: string | null }[];
}

/** La copie classée de l'élève : pas commencée, ouverte, ou rendue. */
export function rankedState(exam: SittableExam): "todo" | "open" | "done" {
  const ranked = exam.mySessions.find((session) => session.kind === "ranked");
  if (!ranked) return "todo";
  return ranked.finishedAt === null ? "open" : "done";
}

/** L'examen à proposer : la copie ouverte d'abord (son chrono tourne), sinon le premier à passer. */
export function nextExamToSit<T extends SittableExam>(exams: readonly T[]): T | null {
  return (
    exams.find((exam) => rankedState(exam) === "open") ??
    exams.find((exam) => rankedState(exam) === "todo") ??
    null
  );
}
