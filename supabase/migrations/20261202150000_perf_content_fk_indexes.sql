-- Stabilisation 2026-12, axe Performance (S2) — index des clés étrangères qui pointent vers
-- le CONTENU (subjects, chapters, exercises, questions).
--
-- Le conseiller de performance Supabase relève 48 clés étrangères sans index (2026-12-02).
-- Celles-ci sont les seules que le produit paie en régime normal : l'application du contenu
-- (`sql/content/<sujet>.sql`, dépôt privé) SUPPRIME les questions, missions et chapitres
-- retirés d'une matière, et pour chaque ligne supprimée Postgres vérifie — ou propage en
-- cascade — chaque clé qui la référence. Sans index, c'est un balayage complet de la table
-- référente PAR LIGNE supprimée, dans la transaction unique du sujet, verrous tenus.
-- `question_attempts` (une ligne par réponse d'élève) et `attempts` grandissent avec les
-- élèves : à 10× d'élèves, le coût d'une publication de contenu grandirait d'autant.
-- (pg_stat_statements prod : `DELETE FROM public.questions WHERE exercise_id IN (…)` 1,6 s.)
--
-- Les 30 autres (auteur d'un signalement, `resolved_by`, IA, boutique…) pointent vers des
-- lignes qu'on ne supprime pas en régime normal (comptes) ou des tables de quelques lignes :
-- expliquées dans docs/stabilisation-2026-12/performance.md, pas indexées (chaque index
-- coûte à chaque écriture).
--
-- Tables de quelques centaines à 2 000 lignes en prod : CREATE INDEX (non CONCURRENTLY, une
-- migration est transactionnelle) tient le verrou SHARE quelques millisecondes.

CREATE INDEX IF NOT EXISTS idx_theory_scrolls_subject_id_fk ON public.theory_scrolls (subject_id);
CREATE INDEX IF NOT EXISTS idx_spaced_repetition_schedule_subject_id_fk ON public.spaced_repetition_schedule (subject_id);
CREATE INDEX IF NOT EXISTS idx_weekly_quests_subject_id_fk ON public.weekly_quests (subject_id);
CREATE INDEX IF NOT EXISTS idx_user_subject_seals_subject_id_fk ON public.user_subject_seals (subject_id);
CREATE INDEX IF NOT EXISTS idx_theory_scrolls_chapter_id_fk ON public.theory_scrolls (chapter_id);
CREATE INDEX IF NOT EXISTS idx_ai_forged_quizzes_chapter_id_fk ON public.ai_forged_quizzes (chapter_id);
CREATE INDEX IF NOT EXISTS idx_tutor_threads_chapter_id_fk ON public.tutor_threads (chapter_id);
CREATE INDEX IF NOT EXISTS idx_user_chapter_stars_chapter_id_fk ON public.user_chapter_stars (chapter_id);
CREATE INDEX IF NOT EXISTS idx_attempts_exercise_id_fk ON public.attempts (exercise_id);
CREATE INDEX IF NOT EXISTS idx_exercise_sessions_exercise_id_fk ON public.exercise_sessions (exercise_id);
CREATE INDEX IF NOT EXISTS idx_spaced_repetition_schedule_exercise_id_fk ON public.spaced_repetition_schedule (exercise_id);
CREATE INDEX IF NOT EXISTS idx_content_reports_exercise_id_fk ON public.content_reports (exercise_id);
CREATE INDEX IF NOT EXISTS idx_mock_exam_papers_exercise_id_fk ON public.mock_exam_papers (exercise_id);
CREATE INDEX IF NOT EXISTS idx_dungeon_run_questions_question_id_fk ON public.dungeon_run_questions (question_id);
CREATE INDEX IF NOT EXISTS idx_content_reports_question_id_fk ON public.content_reports (question_id);
CREATE INDEX IF NOT EXISTS idx_question_attempts_question_id_fk ON public.question_attempts (question_id);
CREATE INDEX IF NOT EXISTS idx_tutor_threads_question_id_fk ON public.tutor_threads (question_id);
CREATE INDEX IF NOT EXISTS idx_ai_open_answer_verdicts_question_id_fk ON public.ai_open_answer_verdicts (question_id);
