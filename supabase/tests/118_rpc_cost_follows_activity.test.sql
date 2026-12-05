-- =========================================================
-- LE COÛT D'UNE LECTURE SUIT L'ACTIVITÉ, PAS LE CATALOGUE (stabilisation 2026-12, S2)
-- ---------------------------------------------------------
-- Garde de 20261202140000_perf_rpc_cost_follows_activity.sql. Mesuré en prod le
-- 2026-12-02 : la page matière attendait 0,4-1,5 s `get_recall_availability`, le
-- rapport quotidien parent 3,3 s, parce que ces lectures payaient une fonction par
-- QUESTION, par MISSION ou par CHAPITRE du périmètre — y compris là où l'élève n'a
-- jamais joué. Ce fichier empêche ce coût de revenir en silence, sans dépendre de la
-- vitesse de la machine :
--
--   RC-1..4  le cache d'éligibilité au Rappel suit la table `questions` (insertion,
--            mise à jour d'une colonne lue, suppression) et rend le même décompte
--            que la fonction d'éligibilité, qui reste la seule définition ;
--   RC-5     `get_recall_availability` ne réévalue plus la fonction par question ;
--   RC-6..7  croissance : dix fois plus de chapitres jamais ouverts coûtent moins de
--            dix fois plus (la sous-requête corrélée par chapitre de l'ancienne
--            `student_chapter_gaps` faisait ×13,8 à cette taille, et pire au-delà) ;
--   RC-8..9  quand le rôle peut activer `track_functions` (cluster local de
--            `npm run db:test:local`), on compte : zéro appel de mission_is_counted
--            ni de chapter_quiz_cleared sur un catalogue que l'élève n'a pas touché.
--            Ailleurs (rôle non superutilisateur), ces deux assertions sont sautées.
--
-- Tout est annulé à la fin.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

INSERT INTO auth.users (id, email) VALUES
  ('c0570000-0000-0000-0000-0000000000aa', 'cout-eleve@test.local');
INSERT INTO public.profiles (id, display_name, role) VALUES
  ('c0570000-0000-0000-0000-0000000000aa', 'Élève coût', 'student')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.themes (id, name_fr, icon, color_token)
VALUES ('cout-theme', 'Coût', 'book', 'primary');

-- Une petite matière (60 chapitres) et dix grandes (60 chapitres chacune) : même forme,
-- dix fois le volume. 6 missions par chapitre, 4 questions par mission.
INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, theme_id)
SELECT 'cout-s' || s, 'Coût ' || s, 'int', 'primary', 'book', 'cout-theme'
FROM generate_series(0, 10) s;

INSERT INTO public.chapters (subject_id, title, display_order)
SELECT 'cout-s' || s, 'Chapitre ' || c, c
FROM generate_series(0, 10) s CROSS JOIN generate_series(1, 60) c;

INSERT INTO public.exercises (chapter_id, subject_id, title, difficulty, display_order)
SELECT ch.id, ch.subject_id, 'Mission ' || e, 1 + e % 4, e
FROM public.chapters ch CROSS JOIN generate_series(1, 6) e
WHERE ch.subject_id LIKE 'cout-s%';

INSERT INTO public.questions (exercise_id, prompt, options, correct_option, display_order)
SELECT ex.id,
       'Quelle est la capitale ?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', CASE WHEN q % 2 = 0 THEN 'Tunis' ELSE 'Une longue phrase de plus de six mots ici' END),
         jsonb_build_object('id', 'b', 'text', 'Sfax'),
         jsonb_build_object('id', 'c', 'text', 'Sousse')),
       'a', q
FROM public.exercises ex CROSS JOIN generate_series(1, 4) q
WHERE ex.subject_id LIKE 'cout-s%';

-- Statistiques à jour : sur une base neuve (la CI en est une), le planificateur ne voit
-- pas ces lignes et choisit des boucles imbriquées qui faussent le rapport RC-6/7
-- (mesuré : ×31 sans ANALYZE, ×5 avec). ANALYZE voit les lignes de la transaction.
ANALYZE public.subjects, public.chapters, public.exercises, public.questions,
        public.attempts, public.user_chapter_stars, public.question_recall_eligibility;

-- ---- RC-1..4 : le cache suit la table --------------------------------------------------------
SELECT is(
  (SELECT count(*)::INT FROM public.questions q
     LEFT JOIN public.question_recall_eligibility r ON r.question_id = q.id
    WHERE q.exercise_id IN (SELECT id FROM public.exercises WHERE subject_id LIKE 'cout-s%')
      AND (r.question_id IS NULL
           OR r.eligible IS DISTINCT FROM public.is_question_recall_eligible(q)
           OR r.exercise_id IS DISTINCT FROM q.exercise_id)),
  0,
  'RC-1 : chaque question insérée a son éligibilité en cache, égale à is_question_recall_eligible');

-- Une bonne réponse qui devient longue : la question cesse d'être éligible.
UPDATE public.questions q
   SET options = jsonb_set(q.options, '{0,text}', '"Une réponse beaucoup trop longue pour être tapée de mémoire"')
 WHERE q.exercise_id IN (SELECT id FROM public.exercises WHERE subject_id = 'cout-s0')
   AND q.display_order = 2;

SELECT is(
  (SELECT count(*)::INT FROM public.questions q
     JOIN public.question_recall_eligibility r ON r.question_id = q.id
    WHERE q.exercise_id IN (SELECT id FROM public.exercises WHERE subject_id = 'cout-s0')
      AND r.eligible IS DISTINCT FROM public.is_question_recall_eligible(q)),
  0,
  'RC-2 : une mise à jour des options réévalue l''éligibilité');

DELETE FROM public.questions q
 WHERE q.exercise_id IN (SELECT id FROM public.exercises WHERE subject_id = 'cout-s0')
   AND q.display_order = 4;

SELECT is(
  (SELECT count(*)::INT FROM public.question_recall_eligibility r
    WHERE NOT EXISTS (SELECT 1 FROM public.questions q WHERE q.id = r.question_id)),
  0,
  'RC-3 : une question supprimée sort du cache');

SELECT is(
  (SELECT jsonb_object_agg(x.exercise_id, x.eligible_count)
     FROM public.get_recall_availability('cout-s0') x),
  (SELECT jsonb_object_agg(e.id,
            (SELECT count(*) FROM public.questions q
              WHERE q.exercise_id = e.id AND public.is_question_recall_eligible(q)))
     FROM public.exercises e WHERE e.subject_id = 'cout-s0'),
  'RC-4 : get_recall_availability rend le décompte de la fonction d''éligibilité');

-- ---- RC-5 : plus de fonction par question dans la lecture ------------------------------------
SELECT ok(
  (SELECT prosrc NOT LIKE '%is_question_recall_eligible%'
     FROM pg_proc WHERE oid = 'public.get_recall_availability(text)'::regprocedure),
  'RC-5 : get_recall_availability lit le cache, elle ne réévalue pas l''éligibilité par question');

-- ---- RC-6..7 : croissance avec le catalogue --------------------------------------------------
-- Le meilleur de cinq passes, pour 60 chapitres puis pour 600, élève sans aucune tentative.
-- Seuil réglé sur mesure (cluster local, 2026-12-02) : la version corrigée fait ×5,4 pour
-- student_chapter_gaps et ×2,7 pour student_subject_stars (frais fixes amortis) ; la
-- version à sous-requête corrélée par chapitre faisait ×13,8. Le seuil ×10 sépare les deux.
CREATE TEMP TABLE cout_t (fn TEXT, scope TEXT, ms NUMERIC);
DO $$
DECLARE
  small TEXT[] := ARRAY['cout-s0'];
  big   TEXT[] := ARRAY(SELECT 'cout-s' || s FROM generate_series(1, 10) s);
  u     UUID := 'c0570000-0000-0000-0000-0000000000aa';
  t0    TIMESTAMPTZ;
  i     INT;
  sc    TEXT;
  ids   TEXT[];
BEGIN
  FOR i IN 1..5 LOOP
    FOREACH sc IN ARRAY ARRAY['small', 'big'] LOOP
      ids := CASE sc WHEN 'small' THEN small ELSE big END;
      t0 := clock_timestamp();
      PERFORM count(*) FROM public.student_chapter_gaps(u, ids, 3);
      INSERT INTO cout_t VALUES ('gaps', sc, extract(epoch FROM clock_timestamp() - t0) * 1000);
      t0 := clock_timestamp();
      PERFORM count(*) FROM public.student_subject_stars(u, ids);
      INSERT INTO cout_t VALUES ('stars', sc, extract(epoch FROM clock_timestamp() - t0) * 1000);
    END LOOP;
  END LOOP;
END $$;

SELECT cmp_ok(
  (SELECT min(ms) FILTER (WHERE scope = 'big') / GREATEST(min(ms) FILTER (WHERE scope = 'small'), 0.05)
     FROM cout_t WHERE fn = 'gaps'),
  '<', 10::NUMERIC,
  'RC-6 : student_chapter_gaps — 10× de chapitres coûtent moins de 10× (pas de terme quadratique)');

SELECT cmp_ok(
  (SELECT min(ms) FILTER (WHERE scope = 'big') / GREATEST(min(ms) FILTER (WHERE scope = 'small'), 0.05)
     FROM cout_t WHERE fn = 'stars'),
  '<', 10::NUMERIC,
  'RC-7 : student_subject_stars — 10× de chapitres coûtent moins de 10×');

-- ---- RC-8..9 : compter les appels, quand le rôle le permet ------------------------------------
CREATE TEMP TABLE cout_calls (fn TEXT, calls BIGINT);
DO $$
DECLARE
  u UUID := 'c0570000-0000-0000-0000-0000000000aa';
  big TEXT[] := ARRAY(SELECT 'cout-s' || s FROM generate_series(0, 10) s);
BEGIN
  BEGIN
    PERFORM set_config('track_functions', 'all', true);
  EXCEPTION WHEN insufficient_privilege THEN
    RETURN;  -- table vide : RC-8..9 sautées
  END;
  PERFORM count(*) FROM public.student_chapter_gaps(u, big, 3);
  PERFORM count(*) FROM public.student_subject_stars(u, big);
  INSERT INTO cout_calls
  SELECT p.proname, pg_stat_get_xact_function_calls(p.oid)
    FROM pg_proc p
   WHERE p.oid IN ('public.mission_is_counted(uuid,uuid)'::regprocedure,
                   'public.chapter_quiz_cleared(uuid,uuid)'::regprocedure);
END $$;

SELECT CASE WHEN EXISTS (SELECT 1 FROM cout_calls)
  THEN is((SELECT COALESCE(sum(calls), 0)::INT FROM cout_calls WHERE fn = 'mission_is_counted'), 0,
          'RC-8 : aucun appel de mission_is_counted sur 3 960 missions jamais jouées')
  ELSE skip('RC-8 : track_functions indisponible pour ce rôle', 1) END;

SELECT CASE WHEN EXISTS (SELECT 1 FROM cout_calls)
  THEN is((SELECT COALESCE(sum(calls), 0)::INT FROM cout_calls WHERE fn = 'chapter_quiz_cleared'), 0,
          'RC-9 : aucun appel de chapter_quiz_cleared sur 660 chapitres jamais ouverts')
  ELSE skip('RC-9 : track_functions indisponible pour ce rôle', 1) END;

SELECT * FROM finish();
ROLLBACK;
