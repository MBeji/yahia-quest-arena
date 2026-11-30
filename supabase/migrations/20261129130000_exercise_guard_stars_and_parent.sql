-- =============================================================================
-- Garde d'exercice, troisième temps (besoin du propriétaire, 2026-11-29).
--
-- La garde compte déjà, au serveur, les sorties de fenêtre d'une partie
-- (`exercise_sessions.focus_losses`, 20261129100000) et retire XP et pièces à la
-- 3ᵉ. Deux décisions du propriétaire s'y ajoutent :
--
--   A. LE PARENT LE VOIT. Chaque ligne d'exercice du suivi quotidien porte le
--      nombre de sorties de la partie — un fait, sans jugement. C'est le seul
--      levier contre ce qu'aucun navigateur ne voit (un téléphone posé à côté).
--
--   B. LA SANCTION S'ALOURDIT. À partir de 3 sorties, la partie ne compte plus
--      pour une étoile de chapitre, ni pour franchir le quiz de compréhension.
--      Ce qui est DÉJÀ inscrit au grand livre n'en sort pas (R-6, étoiles et
--      sceaux) : la garde retient un gain, elle n'en reprend aucun. Le score et
--      la correction ne bougent pas.
--
-- Ce que fait cette migration, additive de bout en bout :
--   1. `attempts.focus_losses` — les sorties de la partie, gelées sur la
--      tentative (défaut 0 : l'historique n'est pas réécrit) ;
--   2. un déclencheur BEFORE INSERT qui les recopie depuis la session : aucune
--      réécriture de `submit_exercise_attempt` (700 lignes) pour une colonne ;
--   3. `mission_is_counted` et `chapter_quiz_cleared` — les DEUX définitions dont
--      dépendent étoiles, sceaux, porte du quiz et démarrage d'une mission —
--      excluent une tentative à 3 sorties ou plus ;
--   4. `_student_daily_report_json` réémis depuis sa révision vivante
--      (20260819113000), avec `focusLosses` sur chaque ligne d'exercice.
--
-- Le seuil, 3, est celui de `submit_exercise_attempt` et de
-- `GUARD_NO_REWARD_DEPARTURES` (src/shared/constants/gamification.ts).
-- =============================================================================

-- 1. La colonne ---------------------------------------------------------------
ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS focus_losses INT NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.attempts.focus_losses IS
  'Garde d''exercice : sorties de fenêtre comptées pendant la partie, recopiées de exercise_sessions à la soumission. >= 3 : ni XP, ni étoile, ni quiz franchi.';

-- 2. La recopie ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.attempts_copy_focus_losses()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  -- Une tentative sans session (historique, décor de test) garde ce qu'on lui donne.
  IF NEW.session_id IS NOT NULL THEN
    NEW.focus_losses := GREATEST(
      NEW.focus_losses,
      COALESCE((SELECT es.focus_losses FROM public.exercise_sessions es WHERE es.id = NEW.session_id), 0)
    );
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.attempts_copy_focus_losses() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS attempts_copy_focus_losses ON public.attempts;
CREATE TRIGGER attempts_copy_focus_losses
  BEFORE INSERT ON public.attempts
  FOR EACH ROW EXECUTE FUNCTION public.attempts_copy_focus_losses();

-- 3. Les deux définitions -----------------------------------------------------
--    Corps recopiés de 20260914120000 et 20260905130000 ; LA SEULE MODIFICATION
--    est la ligne `focus_losses < 3`.
CREATE OR REPLACE FUNCTION public.mission_is_counted(p_user UUID, p_exercise UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1
      FROM public.attempts a
     WHERE a.user_id = p_user
       AND a.exercise_id = p_exercise
       AND a.variant = 'classic'
       AND a.score_pct >= 60
       AND a.duration_seconds >= a.total_count * 4
       AND a.focus_losses < 3
  );
$fn$;
COMMENT ON FUNCTION public.mission_is_counted(UUID, UUID) IS
  'Étude 34 R-3 : une mission compte pour une étoile quand une tentative CLASSIQUE l''a réussie (>= 60 %) SANS précipitation (>= 4 s/question) et SANS 3 sorties de fenêtre ou plus (garde d''exercice). Une reprise en Rappel ne compte jamais.';

CREATE OR REPLACE FUNCTION public.chapter_quiz_cleared(p_user UUID, p_chapter UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  -- N'IMPORTE LEQUEL des quiz du chapitre suffit — exactement ce que le hub de
  -- l'élève applique depuis toujours (`quest.server.ts`, `quizPassedByChapter`).
  -- Le seuil est inchangé : 80 % ET au moins 4 s par question, pour qu'une
  -- réussite au hasard en vitesse n'ouvre pas le chapitre ; et, depuis la garde
  -- d'exercice, moins de 3 sorties de fenêtre pendant la partie.
  SELECT NOT public.chapter_quiz_gated(p_chapter)
      OR EXISTS (
        SELECT 1
          FROM public.attempts a
          JOIN public.exercises q ON q.id = a.exercise_id
         WHERE q.chapter_id = p_chapter
           AND q.mode = 'quiz'
           AND a.user_id = p_user
           AND a.score_pct >= 80
           AND a.duration_seconds >= a.total_count * 4
           AND a.focus_losses < 3
      );
$fn$;
REVOKE ALL ON FUNCTION public.chapter_quiz_cleared(UUID, UUID) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.chapter_quiz_cleared(UUID, UUID) IS
  'La porte du quiz de compréhension, définie UNE fois : non gaté, ou au moins un quiz du chapitre réussi a 80 %, >= 4 s/question et moins de 3 sorties de fenêtre. Miroir exact de quizPassedByChapter (quest.server.ts).';

-- 4. Le suivi quotidien du parent --------------------------------------------
--    Réémis depuis 20260819113000, corps identique hors les deux lignes marquées.
CREATE OR REPLACE FUNCTION public._student_daily_report_json(
  p_student UUID,
  p_from DATE,
  p_to DATE,
  p_subject_ids TEXT[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  c_tz CONSTANT TEXT := 'Africa/Tunis';
  -- Une nouvelle « session » d'application démarre après ce silence.
  c_session_gap CONSTANT INTERVAL := INTERVAL '30 minutes';
  -- Miroir de PASS_THRESHOLD_PCT (src/shared/constants/gamification.ts).
  c_pass_pct CONSTANT INT := 60;
  -- « Réellement étudié » vs « seulement ouvert » : il faut À LA FOIS du temps
  -- et de la descente dans la page. Deux minutes sur 60 % du cours, c'est le
  -- minimum pour parler de lecture ; en dessous, la page a été ouverte.
  c_studied_seconds CONSTANT INT := 120;
  c_studied_pct CONSTANT INT := 60;
  -- Bornes de charge utile : le tableau de bord affiche des listes, pas un export.
  c_max_days CONSTANT INT := 92;
  c_max_rows CONSTANT INT := 300;

  v_from DATE;
  v_to DATE;
  v_span INT;
  v_prev_from DATE;
  v_from_ts TIMESTAMPTZ;
  v_to_ts TIMESTAMPTZ;
  v_prev_from_ts TIMESTAMPTZ;

  v_student public.profiles;
  v_grade_id UUID;
  v_grade_name TEXT;
  v_excluded_minutes INT := 0;
  v_excluded_exercises INT := 0;
  v_measured_since TIMESTAMPTZ;
  v_days JSONB := '[]'::jsonb;
  v_lessons JSONB := '[]'::jsonb;
  v_exercises JSONB := '[]'::jsonb;
  v_subjects JSONB := '[]'::jsonb;
  v_chapters JSONB := '[]'::jsonb;
  v_totals JSONB;
  v_previous JSONB;
BEGIN
  SELECT * INTO v_student FROM public.profiles WHERE id = p_student;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found.';
  END IF;

  -- Normalisation de la période : ordre, longueur maximale, période précédente
  -- de même longueur (c'est elle qui porte « progression sur 7 / 30 jours »).
  v_from := LEAST(p_from, p_to);
  v_to := GREATEST(p_from, p_to);
  IF v_to - v_from + 1 > c_max_days THEN
    v_from := v_to - (c_max_days - 1);
  END IF;
  v_span := v_to - v_from + 1;
  v_prev_from := v_from - v_span;

  -- Bornes absolues : minuit local du premier jour → minuit local du lendemain
  -- du dernier. Comparer des timestamptz évite de recalculer un fuseau par ligne
  -- et laisse les index (user_id, occurred_at) travailler.
  v_from_ts := (v_from::TIMESTAMP AT TIME ZONE c_tz);
  v_to_ts := ((v_to + 1)::TIMESTAMP AT TIME ZONE c_tz);
  v_prev_from_ts := (v_prev_from::TIMESTAMP AT TIME ZONE c_tz);

  -- La classe de l'élève, au sens que le classement « Ma classe » emploie déjà
  -- (décision D-5 : un « Concours 9ème » et un « 9ème » sont des pairs). Un élève
  -- sans classe — parcours libre — n'a rien à filtrer.
  SELECT g.id, g.name_fr INTO v_grade_id, v_grade_name
  FROM public.grades g
  WHERE g.id = v_student.current_grade_id;

  -- Ce que le filtre écarte : révisions d'autres niveaux, extras (matières sans
  -- niveau), et l'activité qu'aucune matière ne porte (donjon, duels, navigation).
  IF p_subject_ids IS NOT NULL THEN
    SELECT
      ROUND(COALESCE(SUM(lp.active_seconds), 0)::NUMERIC / 60)::INT
    INTO v_excluded_minutes
    FROM public.learning_pulses lp
    WHERE lp.user_id = p_student
      AND lp.occurred_at >= v_from_ts
      AND lp.occurred_at < v_to_ts
      AND (lp.subject_id IS NULL OR NOT (lp.subject_id = ANY (p_subject_ids)));

    SELECT COUNT(*)::INT
    INTO v_excluded_exercises
    FROM public.attempts a
    WHERE a.user_id = p_student
      AND a.completed_at >= v_from_ts
      AND a.completed_at < v_to_ts
      AND NOT (a.subject_id = ANY (p_subject_ids));
  END IF;

  SELECT MIN(occurred_at) INTO v_measured_since
  FROM public._scoped_pulses(p_student, p_subject_ids, '-infinity'::TIMESTAMPTZ, 'infinity'::TIMESTAMPTZ)
  WHERE user_id = p_student;

  -- -------------------------------------------------------------------------
  -- Jour par jour : temps mesuré, plage horaire, sessions, activité.
  -- -------------------------------------------------------------------------
  WITH days AS (
    SELECT generate_series(v_from, v_to, INTERVAL '1 day')::DATE AS day
  ),
  pulses AS (
    SELECT
      (occurred_at AT TIME ZONE c_tz)::DATE AS day,
      occurred_at,
      surface,
      active_seconds,
      occurred_at - LAG(occurred_at) OVER (
        PARTITION BY (occurred_at AT TIME ZONE c_tz)::DATE
        ORDER BY occurred_at
      ) AS gap
    FROM public._scoped_pulses(p_student, p_subject_ids, v_from_ts, v_to_ts)
    WHERE user_id = p_student
      AND occurred_at >= v_from_ts
      AND occurred_at < v_to_ts
  ),
  pulse_days AS (
    SELECT
      day,
      SUM(active_seconds)::INT AS app_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface <> 'browse'), 0)::INT AS learning_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface = 'lesson'), 0)::INT AS lesson_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface = 'exercise'), 0)::INT AS exercise_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface = 'quiz'), 0)::INT AS quiz_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface = 'recall'), 0)::INT AS recall_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface IN ('dungeon', 'duel')), 0)::INT AS arena_seconds,
      COALESCE(SUM(active_seconds) FILTER (WHERE surface = 'browse'), 0)::INT AS browse_seconds,
      MIN(occurred_at) AS first_at,
      MAX(occurred_at) AS last_at,
      COUNT(*) FILTER (WHERE gap IS NULL OR gap > c_session_gap)::INT AS sessions
    FROM pulses
    GROUP BY day
  ),
  attempt_days AS (
    SELECT
      (completed_at AT TIME ZONE c_tz)::DATE AS day,
      COUNT(*)::INT AS exercises,
      ROUND(AVG(score_pct))::INT AS avg_score,
      SUM(correct_count)::INT AS correct,
      SUM(total_count)::INT AS questions
    FROM public._scoped_attempts(p_student, p_subject_ids, v_from_ts, v_to_ts)
    WHERE user_id = p_student
      AND completed_at >= v_from_ts
      AND completed_at < v_to_ts
    GROUP BY (completed_at AT TIME ZONE c_tz)::DATE
  ),
  lesson_days AS (
    SELECT
      (occurred_at AT TIME ZONE c_tz)::DATE AS day,
      COUNT(DISTINCT chapter_id)::INT AS chapters_read
    FROM public._scoped_pulses(p_student, p_subject_ids, v_from_ts, v_to_ts)
    WHERE user_id = p_student
      AND surface = 'lesson'
      AND chapter_id IS NOT NULL
      AND occurred_at >= v_from_ts
      AND occurred_at < v_to_ts
    GROUP BY (occurred_at AT TIME ZONE c_tz)::DATE
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'date', to_char(d.day, 'YYYY-MM-DD'),
      'appMinutes', ROUND(COALESCE(p.app_seconds, 0)::NUMERIC / 60)::INT,
      'learningMinutes', ROUND(COALESCE(p.learning_seconds, 0)::NUMERIC / 60)::INT,
      -- Minutes par type d'activité — la ventilation demandée par le parent.
      'byActivity', jsonb_build_object(
        'lesson', ROUND(COALESCE(p.lesson_seconds, 0)::NUMERIC / 60)::INT,
        'exercise', ROUND(COALESCE(p.exercise_seconds, 0)::NUMERIC / 60)::INT,
        'quiz', ROUND(COALESCE(p.quiz_seconds, 0)::NUMERIC / 60)::INT,
        'recall', ROUND(COALESCE(p.recall_seconds, 0)::NUMERIC / 60)::INT,
        'arena', ROUND(COALESCE(p.arena_seconds, 0)::NUMERIC / 60)::INT,
        'browse', ROUND(COALESCE(p.browse_seconds, 0)::NUMERIC / 60)::INT
      ),
      -- Heures rendues en heure LOCALE : le client les affiche telles quelles,
      -- il n'a aucune conversion de fuseau à refaire.
      'firstAt', CASE WHEN p.first_at IS NULL THEN NULL
                      ELSE to_char(p.first_at AT TIME ZONE c_tz, 'HH24:MI') END,
      'lastAt', CASE WHEN p.last_at IS NULL THEN NULL
                     ELSE to_char(p.last_at AT TIME ZONE c_tz, 'HH24:MI') END,
      'sessions', COALESCE(p.sessions, 0),
      'exercises', COALESCE(a.exercises, 0),
      'lessonsRead', COALESCE(l.chapters_read, 0),
      -- « Nombre total d'activités réalisées » : un exercice terminé ou un
      -- chapitre ouvert comptent chacun pour une activité.
      'activities', COALESCE(a.exercises, 0) + COALESCE(l.chapters_read, 0),
      'avgScore', COALESCE(a.avg_score, 0),
      'correct', COALESCE(a.correct, 0),
      'questions', COALESCE(a.questions, 0)
    ) ORDER BY d.day
  ), '[]'::jsonb)
  INTO v_days
  FROM days d
  LEFT JOIN pulse_days p ON p.day = d.day
  LEFT JOIN attempt_days a ON a.day = d.day
  LEFT JOIN lesson_days l ON l.day = d.day;

  -- -------------------------------------------------------------------------
  -- Cours consultés — une ligne par (jour, chapitre).
  -- -------------------------------------------------------------------------
  WITH lesson_pulses AS (
    SELECT
      (lp.occurred_at AT TIME ZONE c_tz)::DATE AS day,
      lp.chapter_id,
      lp.occurred_at,
      lp.active_seconds,
      lp.progress_pct,
      lp.occurred_at - LAG(lp.occurred_at) OVER (
        PARTITION BY (lp.occurred_at AT TIME ZONE c_tz)::DATE, lp.chapter_id
        ORDER BY lp.occurred_at
      ) AS gap
    FROM public._scoped_pulses(p_student, p_subject_ids, v_from_ts, v_to_ts) lp
    WHERE lp.user_id = p_student
      AND lp.surface = 'lesson'
      AND lp.chapter_id IS NOT NULL
      AND lp.occurred_at >= v_from_ts
      AND lp.occurred_at < v_to_ts
  ),
  per_chapter_day AS (
    SELECT
      day,
      chapter_id,
      SUM(active_seconds)::INT AS seconds,
      COALESCE(MAX(progress_pct), 0)::INT AS progress_pct,
      -- « Nombre de consultations » : deux ouvertures séparées de plus de
      -- 30 minutes comptent pour deux, un aller-retour dans la page pour une.
      COUNT(*) FILTER (WHERE gap IS NULL OR gap > c_session_gap)::INT AS views,
      MIN(occurred_at) AS first_at,
      MAX(occurred_at) AS last_at
    FROM lesson_pulses
    GROUP BY day, chapter_id
  ),
  top_lessons AS (
    SELECT * FROM per_chapter_day
    ORDER BY last_at DESC
    LIMIT c_max_rows
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'date', to_char(tl.day, 'YYYY-MM-DD'),
      'firstAt', to_char(tl.first_at AT TIME ZONE c_tz, 'HH24:MI'),
      'at', to_char(tl.last_at AT TIME ZONE c_tz, 'HH24:MI'),
      'chapterId', tl.chapter_id,
      'chapterTitle', COALESCE(ch.title, ''),
      'subjectId', ch.subject_id,
      'subjectName', COALESCE(sub.name_fr, ''),
      'gradeName', g.name_fr,
      'seconds', tl.seconds,
      'progressPct', tl.progress_pct,
      'views', tl.views,
      -- Le verdict « étudié » est calculé ICI et nulle part ailleurs : le même
      -- seuil sert au détail et aux totaux, ils ne peuvent pas diverger.
      'studied', (tl.seconds >= c_studied_seconds AND tl.progress_pct >= c_studied_pct)
    ) ORDER BY tl.last_at DESC
  ), '[]'::jsonb)
  INTO v_lessons
  FROM top_lessons tl
  LEFT JOIN public.chapters ch ON ch.id = tl.chapter_id
  LEFT JOIN public.subjects sub ON sub.id = ch.subject_id
  LEFT JOIN public.grades g ON g.id = sub.grade_id;

  -- -------------------------------------------------------------------------
  -- Exercices réalisés — une ligne par tentative, avec son rang et l'écart de
  -- score par rapport à la tentative précédente sur le MÊME exercice.
  -- -------------------------------------------------------------------------
  WITH ranked AS (
    SELECT
      a.id,
      a.exercise_id,
      a.completed_at,
      a.duration_seconds,
      -- 20261129130000 — LA SEULE MODIFICATION (1/2) : les sorties de fenêtre de la partie.
      a.focus_losses,
      a.score_pct,
      a.correct_count,
      a.total_count,
      a.variant,
      ROW_NUMBER() OVER (PARTITION BY a.exercise_id ORDER BY a.completed_at) AS attempt_no,
      LAG(a.score_pct) OVER (PARTITION BY a.exercise_id ORDER BY a.completed_at) AS prev_score
    -- Fenêtre sur TOUT l'historique de l'élève, filtrée ensuite sur la période :
    -- sinon « 3ᵉ tentative » redeviendrait « 1ʳᵉ » dès qu'on regarde une semaine.
    FROM public._scoped_attempts(p_student, p_subject_ids, '-infinity'::TIMESTAMPTZ, 'infinity'::TIMESTAMPTZ) a
    WHERE a.user_id = p_student
  ),
  top_attempts AS (
    SELECT * FROM ranked
    WHERE completed_at >= v_from_ts
      AND completed_at < v_to_ts
    ORDER BY completed_at DESC
    LIMIT c_max_rows
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'attemptId', ta.id,
      'date', to_char(ta.completed_at AT TIME ZONE c_tz, 'YYYY-MM-DD'),
      'at', to_char(ta.completed_at AT TIME ZONE c_tz, 'HH24:MI'),
      'exerciseId', ta.exercise_id,
      'exerciseTitle', COALESCE(e.title, ''),
      'mode', COALESCE(e.mode, 'practice'),
      'variant', ta.variant,
      'difficulty', COALESCE(e.difficulty, 0),
      'chapterId', e.chapter_id,
      'chapterTitle', COALESCE(ch.title, ''),
      'subjectId', COALESCE(e.subject_id, ch.subject_id),
      'subjectName', COALESCE(sub.name_fr, ''),
      'gradeName', g.name_fr,
      'durationSeconds', ta.duration_seconds,
      -- 20261129130000 — LA SEULE MODIFICATION (2/2) : un fait, pas un jugement. Le parent
      -- lit combien de fois l'enfant a quitté la fenêtre pendant CETTE partie.
      'focusLosses', ta.focus_losses,
      'scorePct', ROUND(ta.score_pct)::INT,
      'correct', ta.correct_count,
      'wrong', GREATEST(ta.total_count - ta.correct_count, 0),
      'total', ta.total_count,
      'attemptNo', ta.attempt_no::INT,
      -- NULL sur la première tentative : « pas de point de comparaison » n'est
      -- pas « aucune évolution ».
      'previousScorePct', CASE WHEN ta.prev_score IS NULL THEN NULL
                               ELSE ROUND(ta.prev_score)::INT END
    ) ORDER BY ta.completed_at DESC
  ), '[]'::jsonb)
  INTO v_exercises
  FROM top_attempts ta
  LEFT JOIN public.exercises e ON e.id = ta.exercise_id
  LEFT JOIN public.chapters ch ON ch.id = e.chapter_id
  LEFT JOIN public.subjects sub ON sub.id = COALESCE(e.subject_id, ch.subject_id)
  LEFT JOIN public.grades g ON g.id = sub.grade_id;

  -- -------------------------------------------------------------------------
  -- Par matière : temps mesuré, cours, exercices, réussite, et l'écart de score
  -- avec la période précédente (la colonne « Progression » du tableau).
  -- -------------------------------------------------------------------------
  -- La matière d'un pouls se retrouve de trois façons : celle que le client a
  -- envoyée, sinon celle de l'exercice, sinon celle du chapitre. Un écran qui
  -- ne connaît que son exercice n'a donc rien à savoir du catalogue.
  WITH subject_time AS (
    SELECT
      COALESCE(lp.subject_id, e.subject_id, ch.subject_id) AS subject_id,
      SUM(lp.active_seconds)::INT AS seconds
    FROM public._scoped_pulses(p_student, p_subject_ids, v_from_ts, v_to_ts) lp
    LEFT JOIN public.exercises e ON e.id = lp.exercise_id
    LEFT JOIN public.chapters ch ON ch.id = lp.chapter_id
    WHERE lp.user_id = p_student
      AND lp.surface <> 'browse'
      AND lp.occurred_at >= v_from_ts
      AND lp.occurred_at < v_to_ts
      AND COALESCE(lp.subject_id, e.subject_id, ch.subject_id) IS NOT NULL
    GROUP BY COALESCE(lp.subject_id, e.subject_id, ch.subject_id)
  ),
  subject_lessons AS (
    SELECT ch.subject_id, COUNT(DISTINCT lp.chapter_id)::INT AS lessons
    FROM public._scoped_pulses(p_student, p_subject_ids, v_from_ts, v_to_ts) lp
    JOIN public.chapters ch ON ch.id = lp.chapter_id
    WHERE lp.user_id = p_student
      AND lp.surface = 'lesson'
      AND lp.occurred_at >= v_from_ts
      AND lp.occurred_at < v_to_ts
    GROUP BY ch.subject_id
  ),
  subject_attempts AS (
    SELECT
      subject_id,
      COUNT(*) FILTER (WHERE completed_at >= v_from_ts)::INT AS exercises,
      ROUND(AVG(score_pct) FILTER (WHERE completed_at >= v_from_ts))::INT AS avg_score,
      ROUND(AVG(score_pct) FILTER (WHERE completed_at < v_from_ts))::INT AS prev_avg_score,
      COUNT(*) FILTER (WHERE completed_at < v_from_ts)::INT AS prev_exercises
    FROM public._scoped_attempts(p_student, p_subject_ids, v_prev_from_ts, v_to_ts)
    WHERE user_id = p_student
      AND completed_at >= v_prev_from_ts
      AND completed_at < v_to_ts
    GROUP BY subject_id
  ),
  rows_subjects AS (
    SELECT
      sub.id,
      sub.name_fr,
      sub.color_token,
      g.name_fr AS grade_name,
      COALESCE(st.seconds, 0) AS seconds,
      COALESCE(sl.lessons, 0) AS lessons,
      COALESCE(sa.exercises, 0) AS exercises,
      COALESCE(sa.avg_score, 0) AS avg_score,
      COALESCE(sa.prev_exercises, 0) AS prev_exercises,
      COALESCE(cov.chapters_total, 0) AS chapters_total,
      COALESCE(cov.chapters_completed, 0) AS chapters_completed,
      CASE WHEN COALESCE(sa.prev_exercises, 0) = 0 THEN NULL
           ELSE sa.avg_score - sa.prev_avg_score END AS score_delta
    FROM public.subjects sub
    LEFT JOIN public.grades g ON g.id = sub.grade_id
    -- Couverture du programme : la MÊME règle que la carte /parcours de l'élève.
    LEFT JOIN LATERAL (
      SELECT pp.chapters_total, pp.chapters_completed
        FROM public.student_parcours_progress(p_student, ARRAY[sub.id]) pp
    ) cov ON TRUE
    LEFT JOIN subject_time st ON st.subject_id = sub.id
    LEFT JOIN subject_lessons sl ON sl.subject_id = sub.id
    LEFT JOIN subject_attempts sa ON sa.subject_id = sub.id
    -- Une matière travaillée la période PRÉCÉDENTE et plus du tout maintenant
    -- doit rester dans la liste : c'est exactement le signal « matière
    -- délaissée ». Sans elle, la matière disparaîtrait au lieu d'alerter.
    WHERE COALESCE(st.seconds, 0) > 0
       OR COALESCE(sl.lessons, 0) > 0
       OR COALESCE(sa.exercises, 0) > 0
       OR COALESCE(sa.prev_exercises, 0) > 0
    ORDER BY COALESCE(st.seconds, 0) DESC, COALESCE(sa.exercises, 0) DESC, sub.name_fr
    LIMIT 60
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'subjectId', rs.id,
      'name', rs.name_fr,
      'colorToken', rs.color_token,
      'gradeName', rs.grade_name,
      'minutes', ROUND(rs.seconds::NUMERIC / 60)::INT,
      'lessons', rs.lessons,
      'exercises', rs.exercises,
      'previousExercises', rs.prev_exercises,
      'chaptersTotal', rs.chapters_total,
      'chaptersCompleted', rs.chapters_completed,
      'avgScore', rs.avg_score,
      -- NULL (et non 0) quand il n'y a pas de période précédente comparable.
      'scoreDelta', rs.score_delta
    ) ORDER BY rs.seconds DESC, rs.exercises DESC, rs.name_fr
  ), '[]'::jsonb)
  INTO v_subjects
  FROM rows_subjects rs;

  -- -------------------------------------------------------------------------
  -- Par chapitre : la granularité qui rend une recommandation actionnable
  -- (« les fractions restent à 58 % »).
  -- -------------------------------------------------------------------------
  WITH rows_chapters AS (
    SELECT
      ch.id,
      ch.title,
      sub.id AS subject_id,
      sub.name_fr AS subject_name,
      COUNT(a.*)::INT AS exercises,
      ROUND(AVG(a.score_pct))::INT AS avg_score,
      SUM(a.correct_count)::INT AS correct,
      SUM(a.total_count)::INT AS questions
    FROM public._scoped_attempts(p_student, p_subject_ids, v_from_ts, v_to_ts) a
    JOIN public.exercises e ON e.id = a.exercise_id
    JOIN public.chapters ch ON ch.id = e.chapter_id
    JOIN public.subjects sub ON sub.id = ch.subject_id
    WHERE a.user_id = p_student
      AND a.completed_at >= v_from_ts
      AND a.completed_at < v_to_ts
    GROUP BY ch.id, ch.title, sub.id, sub.name_fr
    ORDER BY ROUND(AVG(a.score_pct)), COUNT(a.*) DESC
    LIMIT 60
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'chapterId', rc.id,
      'title', rc.title,
      'subjectId', rc.subject_id,
      'subjectName', rc.subject_name,
      'exercises', rc.exercises,
      'avgScore', rc.avg_score,
      'correct', rc.correct,
      'questions', rc.questions
    ) ORDER BY rc.avg_score, rc.exercises DESC
  ), '[]'::jsonb)
  INTO v_chapters
  FROM rows_chapters rc;

  -- -------------------------------------------------------------------------
  -- Totaux de la période, puis les MÊMES totaux sur la période précédente.
  -- -------------------------------------------------------------------------
  v_totals := public.student_activity_totals(
    p_student, v_from_ts, v_to_ts, c_tz, c_session_gap,
    c_pass_pct, c_studied_seconds, c_studied_pct, p_subject_ids
  );
  v_previous := public.student_activity_totals(
    p_student, v_prev_from_ts, v_from_ts, c_tz, c_session_gap,
    c_pass_pct, c_studied_seconds, c_studied_pct, p_subject_ids
  );

  RETURN jsonb_build_object(
    'student', jsonb_build_object(
      'displayName', v_student.display_name,
      'level', v_student.level,
      'currentStreak', v_student.current_streak,
      'longestStreak', v_student.longest_streak,
      'lastActiveDate', v_student.last_active_date
    ),
    'range', jsonb_build_object(
      'from', to_char(v_from, 'YYYY-MM-DD'),
      'to', to_char(v_to, 'YYYY-MM-DD'),
      'days', v_span,
      'timezone', c_tz,
      -- Depuis quand le temps est réellement mesuré : avant cette date, les
      -- durées valent 0 parce que rien ne les enregistrait, pas parce que
      -- l'enfant n'a rien fait. Le tableau de bord doit pouvoir le dire.
      'measuredSince', CASE WHEN v_measured_since IS NULL THEN NULL
                            ELSE to_char(v_measured_since AT TIME ZONE c_tz, 'YYYY-MM-DD') END
    ),
    -- Le périmètre appliqué, et surtout CE QU'IL MET DE CÔTÉ. Un filtre qui
    -- cache sans le dire ferait croire à une baisse d'activité.
    'scope', jsonb_build_object(
      'applied', CASE WHEN p_subject_ids IS NULL THEN 'all' ELSE 'class' END,
      'gradeId', v_grade_id,
      'gradeName', v_grade_name,
      'hasClass', (v_grade_id IS NOT NULL),
      'excludedMinutes', v_excluded_minutes,
      'excludedExercises', v_excluded_exercises
    ),
    'thresholds', jsonb_build_object(
      'passPct', c_pass_pct,
      'studiedSeconds', c_studied_seconds,
      'studiedPct', c_studied_pct,
      'sessionGapMinutes', 30
    ),
    'days', v_days,
    'lessons', v_lessons,
    'exercises', v_exercises,
    'subjects', v_subjects,
    'chapters', v_chapters,
    'totals', v_totals,
    'previous', v_previous
  );
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public._student_daily_report_json(UUID, DATE, DATE, TEXT[])
  FROM PUBLIC, anon, authenticated;

