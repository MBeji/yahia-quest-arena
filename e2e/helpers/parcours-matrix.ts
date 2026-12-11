import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * La matrice des parcours (S4c) — tirée du CATALOGUE du projet TEST, jamais d'une liste
 * écrite à la main : un parcours ajouté, retiré ou passé « disponible » change la matrice
 * au run suivant, sans toucher à la spec.
 *
 * Pour chaque parcours `status = 'available'`, un PLAN minimal et déterministe :
 * la première matière (ordre d'affichage) qui a un chapitre jouable, ce chapitre, son quiz
 * de compréhension s'il en a un (porte des missions scolaires), et LA mission la plus
 * courte de ce chapitre qu'un robot peut jouer juste — toutes ses questions en QCM, chaque
 * bonne réponse portant un texte (le lecteur mélange les options : on répond par le texte).
 * Un parcours sans aucun chapitre jouable en TEST rend `plan: null` : la spec le couvre
 * alors au seul niveau de sa page (`/niveau/<id>`), et le rapport le dit.
 */
export interface AnswerKeyEntry {
  prompt: string;
  correctText: string;
}

export interface ParcoursPlan {
  subjectId: string;
  chapterId: string;
  quiz: { id: string; key: AnswerKeyEntry[] } | null;
  mission: { id: string; key: AnswerKeyEntry[] };
}

export interface MatrixParcours {
  id: string;
  kind: string;
  plan: ParcoursPlan | null;
}

interface QuestionRow {
  prompt: string;
  question_type: string;
  options: { id: string; text?: string }[] | null;
  correct_option: string | null;
  display_order: number;
}

interface ExerciseRow {
  id: string;
  chapter_id: string;
  mode: string;
  source: string | null;
  difficulty: number | null;
  display_order: number;
  questions: QuestionRow[];
}

/** Le texte de la bonne option de chaque question, ou null si un robot ne peut pas la jouer juste. */
export function playableKey(questions: QuestionRow[]): AnswerKeyEntry[] | null {
  if (questions.length === 0) return null;
  const sorted = [...questions].sort((a, b) => a.display_order - b.display_order);
  const key: AnswerKeyEntry[] = [];
  for (const q of sorted) {
    if (q.question_type !== "mcq") return null;
    // Une option-figure (SVG) se rend sans texte (« A », « B »…) : le robot, qui répond
    // par le texte, ne saurait la reconnaître (constaté sur muscle-cerveau, S4c).
    const options = q.options ?? [];
    if (options.some((o) => !o.text?.trim() || /<svg/i.test(o.text))) return null;
    const correct = options.find((o) => o.id === q.correct_option);
    const text = correct?.text?.trim() ?? "";
    if (!text) return null;
    key.push({ prompt: q.prompt, correctText: text });
  }
  // Deux énoncés identiques rendraient la clé ambiguë (le lecteur répond par l'énoncé).
  if (new Set(key.map((k) => k.prompt)).size !== key.length) return null;
  return key;
}

/** Le plan d'UN chapitre : sa mission jouable la plus courte (+ son quiz), ou null. */
export function chapterPlan(
  exercises: ExerciseRow[],
): { quiz: ParcoursPlan["quiz"]; mission: ParcoursPlan["mission"] } | null {
  const ordered = [...exercises].sort((a, b) => a.display_order - b.display_order);
  const quizRow = ordered.find((e) => e.mode === "quiz") ?? null;
  let quiz: ParcoursPlan["quiz"] = null;
  if (quizRow) {
    const key = playableKey(quizRow.questions);
    // Un quiz que le robot ne sait pas réussir verrouillerait la mission : chapitre écarté.
    if (!key) return null;
    quiz = { id: quizRow.id, key };
  }
  const missions = ordered
    // `practice` : ni chrono (boss), ni défi — la mission ordinaire d'un élève.
    .filter((e) => e.mode === "practice" && (e.source ?? "admin") === "admin")
    .map((e) => ({ e, key: playableKey(e.questions) }))
    .filter((m): m is { e: ExerciseRow; key: AnswerKeyEntry[] } => m.key !== null)
    .sort(
      (a, b) =>
        a.key.length - b.key.length ||
        (a.e.difficulty ?? 1) - (b.e.difficulty ?? 1) ||
        a.e.display_order - b.e.display_order,
    );
  const best = missions[0];
  return best ? { quiz, mission: { id: best.e.id, key: best.key } } : null;
}

export async function loadParcoursMatrix(client: SupabaseClient): Promise<MatrixParcours[]> {
  const { data: parcours, error } = await client
    .from("parcours")
    .select("id, kind, theme_id, grade_id, display_order")
    .eq("status", "available")
    .order("id");
  if (error) throw new Error(`loadParcoursMatrix.parcours: ${error.message}`);

  const out: MatrixParcours[] = [];
  for (const p of parcours ?? []) {
    let subjects = client
      .from("subjects")
      .select("id")
      .eq("theme_id", p.theme_id as string)
      .order("display_order");
    subjects = p.grade_id
      ? subjects.eq("grade_id", p.grade_id as string)
      : subjects.is("grade_id", null);
    const { data: subjectRows, error: sErr } = await subjects;
    if (sErr) throw new Error(`loadParcoursMatrix.subjects(${p.id}): ${sErr.message}`);

    let plan: ParcoursPlan | null = null;
    for (const s of subjectRows ?? []) {
      const { data: chapters, error: cErr } = await client
        .from("chapters")
        .select("id")
        .eq("subject_id", s.id)
        .order("display_order");
      if (cErr) throw new Error(`loadParcoursMatrix.chapters(${s.id}): ${cErr.message}`);
      const { data: exercises, error: eErr } = await client
        .from("exercises")
        .select(
          "id, chapter_id, mode, source, difficulty, display_order, questions(prompt, question_type, options, correct_option, display_order)",
        )
        .eq("subject_id", s.id);
      if (eErr) throw new Error(`loadParcoursMatrix.exercises(${s.id}): ${eErr.message}`);
      const rows = (exercises ?? []) as unknown as ExerciseRow[];
      for (const c of chapters ?? []) {
        const found = chapterPlan(rows.filter((r) => r.chapter_id === c.id));
        if (found) {
          plan = { subjectId: s.id as string, chapterId: c.id as string, ...found };
          break;
        }
      }
      if (plan) break;
    }
    out.push({ id: p.id as string, kind: p.kind as string, plan });
  }
  return out;
}

/** Le compte jetable d'un parcours : un élève neuf par parcours, pour jouer en parallèle. */
export function matrixEmail(parcoursId: string): string {
  return `matrix.${parcoursId}@e2e.xpscholars.test`;
}

/**
 * Crée (ou remet à neuf) un élève de test SANS parcours : rôle `student`, mot de passe
 * connu, `current_parcours_id` vidé — il doit s'inscrire lui-même, par l'écran.
 * Service-role, projet TEST seulement (le garde-fou de `playwright.config.ts` refuse la prod).
 */
export async function ensureFreshStudent(
  client: SupabaseClient,
  email: string,
  password: string,
): Promise<string> {
  let id: string | null = null;
  for (let page = 1; page <= 20 && !id; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`ensureFreshStudent.listUsers: ${error.message}`);
    id = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id ?? null;
    if (data.users.length < 200) break;
  }
  const display = email.split("@")[0];
  if (id) {
    const { error } = await client.auth.admin.updateUserById(id, {
      password,
      email_confirm: true,
      user_metadata: { display_name: display },
    });
    if (error) throw new Error(`ensureFreshStudent.update: ${error.message}`);
  } else {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: display },
    });
    if (error) throw new Error(`ensureFreshStudent.create: ${error.message}`);
    id = data.user.id;
  }
  const { error: pErr } = await client
    .from("profiles")
    .update({ role: "student", current_parcours_id: null })
    .eq("id", id);
  if (pErr) throw new Error(`ensureFreshStudent.profile: ${pErr.message}`);
  return id;
}
