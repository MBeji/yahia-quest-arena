-- Corpus synthétique au volume de la production (× :scale) — base JETABLE seulement.
--
-- Pourquoi : le corpus réel vit dans le dépôt privé (étude 24) et la chaîne rejouée en local
-- (`PGTAP_KEEP=1 npm run db:test:local`) n'a aucun contenu. Or les RPC lentes de la prod
-- (relevé `pg_stat_statements` du 2026-12-02) coûtent par QUESTION du catalogue, pas par
-- élève : sans corpus, un plan local ne dit rien. Ce script pose un catalogue aux
-- proportions mesurées en prod le 2026-12-02 (136 matières, 1 306 chapitres, 7 614
-- exercices, 47 036 questions — 90 % de QCM à 4 options, énoncé ≈ 260 caractères,
-- explication ≈ 300) et une population d'élèves (104 profils, 550 tentatives, l'élève le
-- plus actif à ≈ 360 tentatives), le tout multiplié par :scale.
--
--   psql -v scale=1  -f scripts/perf/synthetic-corpus.sql    # volume de la prod
--   psql -v scale=10 -f scripts/perf/synthetic-corpus.sql    # la tenue à 10×
--
-- ⚠️ Refuse de tourner sur une base qui porte déjà un vrai corpus (> 5 000 questions) : c'est un banc, pas un seed.
-- Toutes les lignes sont marquées (`synth-` en préfixe d'id texte, e-mails
-- `@corpus.invalid`).

\if :{?scale}
\else
  \set scale 1
\endif

DO $$
BEGIN
  -- La chaîne rejouée sème quelques centaines de questions d'origine ; une base de
  -- production en porte des dizaines de milliers.
  IF (SELECT count(*) FROM public.questions) > 5000
     OR EXISTS (SELECT 1 FROM public.subjects WHERE id LIKE 'synth-%') THEN
    RAISE EXCEPTION 'synthetic-corpus: base déjà peuplée — banc jetable seulement';
  END IF;
END $$;

SELECT setseed(0.42);

-- ---- Catalogue ------------------------------------------------------------------------------
INSERT INTO public.themes (id, name_fr, icon, color_token, has_grades, display_order)
VALUES ('synth-ecole', 'École', 'school', 'primary', true, 1),
       ('synth-libre', 'Libre', 'book', 'primary', false, 2);

INSERT INTO public.grades (theme_id, slug, name_fr, display_order)
SELECT 'synth-ecole', 'synth-g' || g, 'Niveau ' || g, g FROM generate_series(1, 13) g;

-- 136 matières × scale : 120 rattachées à un niveau (≈ 9 par niveau), le reste en « libre ».
INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, display_order,
                             content_language, theme_id, grade_id)
SELECT 'synth-s' || s,
       'Matière ' || s,
       'int', 'primary', 'book', s,
       (ARRAY['fr', 'ar', 'fr', 'en'])[1 + s % 4],
       CASE WHEN s % 136 < 120 THEN 'synth-ecole' ELSE 'synth-libre' END,
       CASE WHEN s % 136 < 120
            THEN (SELECT id FROM public.grades WHERE slug = 'synth-g' || (1 + s % 13))
       END
FROM generate_series(1, 136 * :scale) s;

INSERT INTO public.parcours (id, name_fr, kind, theme_id, grade_id, icon, color, display_order)
SELECT 'synth-p' || g.display_order, 'Parcours ' || g.display_order, 'scolaire', 'synth-ecole',
       g.id, 'book', 'primary', g.display_order
FROM public.grades g WHERE g.slug LIKE 'synth-g%';

-- ≈ 9,6 chapitres par matière : 10, moins un sur vingt-cinq.
INSERT INTO public.chapters (subject_id, title, display_order, lesson_content, summary, domain)
SELECT s.id, 'Chapitre ' || c, c,
       repeat('Leçon synthétique : paragraphe de cours, définitions et exemples. ', 40),
       repeat('Résumé du chapitre. ', 10),
       'domaine-' || (c % 3)
FROM public.subjects s
CROSS JOIN generate_series(1, 10) c
WHERE s.id LIKE 'synth-%' AND (hashtext(s.id || c) % 25) <> 0;

-- ≈ 5,8 missions par chapitre : 6, la dernière en « boss » ; un chapitre sur dix porte en
-- plus un quiz de chapitre (mode quiz, exclu des RPC de mission).
INSERT INTO public.exercises (chapter_id, subject_id, title, difficulty, display_order, mode)
SELECT ch.id, ch.subject_id, 'Mission ' || e, 1 + e % 3, e,
       CASE WHEN e = 6 THEN 'boss' ELSE 'practice' END
FROM public.chapters ch
CROSS JOIN generate_series(1, 6) e
WHERE ch.subject_id LIKE 'synth-%' AND (hashtext(ch.id::text || e) % 12) <> 0
UNION ALL
SELECT ch.id, ch.subject_id, 'Quiz', 2, 99, 'quiz'
FROM public.chapters ch
WHERE ch.subject_id LIKE 'synth-%' AND (hashtext(ch.id::text) % 10) = 0;

-- ≈ 6,2 questions par mission. 90 % de QCM à 4 options ; la bonne réponse est courte (un
-- mot, éligible au Rappel) dans ~45 % des cas, une phrase sinon — c'est la proportion qui
-- fait travailler `is_question_recall_eligible` jusqu'au bout. Énoncé ≈ 260 caractères.
INSERT INTO public.questions (exercise_id, prompt, options, correct_option, explanation,
                              display_order, question_type, answer_key)
SELECT ex.id,
       CASE WHEN qn % 7 = 0 THEN 'Laquelle des propositions suivantes est juste ? ' ELSE '' END
         || CASE WHEN ex.subject_id ~ '[02468]$'
                 THEN repeat('ما هو الجواب الصحيح لهذا السؤال في الدرس ', 6)
                 ELSE repeat('Quelle est la réponse attendue à cette question du cours ? ', 4)
            END,
       CASE WHEN qn % 10 = 9 THEN '[]'::jsonb
            ELSE jsonb_build_array(
              jsonb_build_object('id', 'a', 'text',
                CASE WHEN (hashtext(ex.id::text || qn) & 1) = 0
                     THEN (ARRAY['photosynthèse', 'Carthage', 'المضارع', 'vingt-quatre', 'oxygène', 'الفاعل'])[1 + qn % 6]
                     ELSE 'Une phrase complète qui décrit la bonne réponse de manière détaillée.' END),
              jsonb_build_object('id', 'b', 'text', 'Une première réponse plausible mais fausse.'),
              jsonb_build_object('id', 'c', 'text', 'Une deuxième réponse plausible mais fausse.'),
              jsonb_build_object('id', 'd', 'text', 'Une troisième réponse plausible mais fausse.'))
       END,
       CASE WHEN qn % 10 = 9 THEN NULL ELSE 'a' END,
       repeat('Explication de la correction, pas à pas. ', 7),
       qn,
       CASE WHEN qn % 10 = 9 THEN 'numeric' ELSE 'mcq' END,
       CASE WHEN qn % 10 = 9 THEN '{"value": 12, "tolerance": 0}'::jsonb END
FROM public.exercises ex
CROSS JOIN generate_series(1, 7) qn
WHERE ex.subject_id LIKE 'synth-%' AND (qn < 7 OR (hashtext(ex.id::text) % 5) = 0);

-- ---- Élèves ---------------------------------------------------------------------------------
-- 104 profils × scale ; 550 tentatives × scale, dont un élève très engagé (360 tentatives sur
-- 11 matières) qui sert de pire cas aux RPC « par élève ».
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT gen_random_uuid(), 'synth.' || g || '@corpus.invalid',
       jsonb_build_object('display_name', 'Élève ' || g)
FROM generate_series(1, 104 * :scale) g;

INSERT INTO public.profiles (id, display_name, role)
SELECT u.id, u.raw_user_meta_data ->> 'display_name', 'student'
FROM auth.users u WHERE u.email LIKE 'synth.%@corpus.invalid'
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE synth_students AS
SELECT u.id, row_number() OVER (ORDER BY u.email) AS n
FROM auth.users u WHERE u.email LIKE 'synth.%@corpus.invalid';

-- L'élève n° 1 : 360 tentatives sur les missions des 11 premières matières de son niveau.
-- Les autres : 190 × scale tentatives réparties au hasard.
CREATE TEMP TABLE synth_attempt_plan AS
SELECT (SELECT id FROM synth_students WHERE n = 1) AS user_id, e.id AS exercise_id, e.subject_id
FROM (SELECT ex.id, ex.subject_id
        FROM public.exercises ex
       WHERE ex.subject_id IN (SELECT id FROM public.subjects WHERE id LIKE 'synth-%' ORDER BY id LIMIT 11)
         AND ex.mode <> 'quiz'
       ORDER BY ex.subject_id, ex.id
       LIMIT 360) e
UNION ALL
SELECT st.id, ex.id, ex.subject_id
FROM generate_series(1, 190 * :scale) g
CROSS JOIN LATERAL (SELECT id FROM synth_students WHERE n > 1
                     ORDER BY random() + g * 0 LIMIT 1) st
CROSS JOIN LATERAL (SELECT id, subject_id FROM public.exercises
                     WHERE subject_id LIKE 'synth-%' AND mode <> 'quiz'
                     ORDER BY random() + g * 0 LIMIT 1) ex;

INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count,
                             score_pct, duration_seconds, xp_earned, completed_at)
SELECT user_id, exercise_id, subject_id, 4 + (random() * 2)::int, 6,
       (ARRAY[67, 83, 100])[1 + (random() * 2)::int], 60 + (random() * 240)::int, 50,
       now() - (random() * 40) * interval '1 day'
FROM synth_attempt_plan;

-- Les chemins de règle que les RPC d'étoiles distinguent, pour qu'une comparaison
-- avant/après les traverse tous : quiz de chapitre réussi ou raté, missions familiales
-- (source 'parent'), tentatives précipitées (< 4 s/question) ou à 3 sorties de fenêtre,
-- reprises en Rappel.
INSERT INTO public.exercises (chapter_id, subject_id, title, difficulty, display_order, mode,
                              source, target_student_id)
SELECT ch.id, ch.subject_id, 'Mission familiale', 1, 50, 'practice', 'parent',
       (SELECT id FROM synth_students WHERE n = 1)
FROM public.chapters ch
WHERE ch.subject_id IN (SELECT DISTINCT subject_id FROM synth_attempt_plan)
  AND (hashtext(ch.id::text || 'fam') % 4) = 0;

INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count,
                             score_pct, duration_seconds, xp_earned, completed_at,
                             variant, focus_losses)
SELECT p.user_id, x.id, x.subject_id, 5, 6, x.score, x.duration, 20,
       now() - (random() * 10) * interval '1 day', x.variant, x.focus
FROM (SELECT DISTINCT user_id, subject_id FROM synth_attempt_plan) p
CROSS JOIN LATERAL (
  SELECT e.id, e.subject_id,
         (ARRAY[100, 50, 83, 100])[1 + (hashtext(e.id::text || p.user_id) & 3)] AS score,
         (ARRAY[120, 10, 200, 90])[1 + (hashtext(p.user_id || e.id::text) & 3)] AS duration,
         (ARRAY['classic', 'classic', 'recall', 'classic'])[1 + (hashtext(e.id::text) & 3)] AS variant,
         (ARRAY[0, 0, 0, 3])[1 + (hashtext(e.id::text || 'f') & 3)] AS focus
    FROM public.exercises e
   WHERE e.subject_id = p.subject_id
     AND (e.mode = 'quiz' OR e.source = 'parent' OR (hashtext(e.id::text || p.user_id) % 9) = 0)
   LIMIT 12
) x;

ANALYZE;

SELECT (SELECT count(*) FROM public.subjects WHERE id LIKE 'synth-%') AS subjects,
       (SELECT count(*) FROM public.chapters) AS chapters,
       (SELECT count(*) FROM public.exercises) AS exercises,
       (SELECT count(*) FROM public.questions) AS questions,
       (SELECT count(*) FROM public.profiles WHERE role = 'student') AS students,
       (SELECT count(*) FROM public.attempts) AS attempts;
