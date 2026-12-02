-- Stabilisation 2026-12, axe Performance (S2) — le coût d'une lecture suit l'ACTIVITÉ de
-- l'élève, plus la taille du catalogue.
--
-- Mesuré en production le 2026-12-02 (lecture seule, l'élève le plus actif, 357 tentatives) :
--
--   get_recall_availability('math')           0,43 – 1,47 s  (page matière, tout visiteur)
--   student_subject_stars(élève, NULL)         0,97 – 1,04 s  (rapport parent, carte)
--   student_chapter_gaps(élève, NULL, 3)       2,28 s         (rapport quotidien parent)
--   _student_report_json(élève)                0,99 – 1,10 s  (rapport parent par code)
--   _daily_report_with_scopes(élève, 7 j)      3,28 s
--   get_subject_progress('math')               0,13 – 0,50 s  (hub matière)
--
-- Trois formes d'un même défaut — un coût qui grandit avec le CATALOGUE :
--
--   1. Une valeur DÉRIVÉE DU CONTENU recalculée à chaque visite. `get_recall_availability`
--      évalue `is_question_recall_eligible(q)` — plpgsql, une douzaine d'expressions
--      régulières — sur chaque question de chaque mission de la matière, pour un résultat
--      qui ne change que lorsque le contenu change (constat rt-08, 2026-11-13). Remède :
--      l'éligibilité est calculée UNE fois, à l'écriture de la question, dans
--      `question_recall_eligibility`. La fonction d'éligibilité reste la seule
--      définition : le trigger l'appelle, il ne la recopie pas.
--
--   2. Une fonction PAR MISSION ou PAR CHAPITRE appelée sur tout le périmètre, y compris là
--      où l'élève n'a jamais joué. `mission_is_counted`, `chapter_star_live`,
--      `chapter_quiz_cleared` sont SECURITY DEFINER + `SET search_path` : jamais inlinées,
--      chacune coûte un appel complet. Sur un chapitre que l'élève n'a pas touché, leur
--      réponse est connue d'avance :
--        - `mission_is_counted(u, e)`  exige une tentative de u sur e      → faux ;
--        - `chapter_star_rungs`        sans référence (ni tentative ni étoile dans le
--                                      chapitre) ne compte rien et ne signale rien de neuf ;
--        - `chapter_star_live(u, c)`   sans mission comptée vaut 0 (ses trois branches) ;
--        - `chapter_quiz_cleared(u, c)` sans tentative de quiz vaut NOT chapter_quiz_gated(c).
--      Chaque appel est donc gardé par « l'élève a-t-il une tentative ici ? », lu UNE fois
--      par requête dans un ensemble matérialisé (ses tentatives : quelques centaines de
--      lignes au plus, contre 7 614 missions et 1 306 chapitres). Les prédicats eux-mêmes
--      ne sont PAS recopiés : là où l'élève a joué, c'est toujours la fonction d'origine qui
--      répond. Les garde-fous sont des CASE (ordre d'évaluation garanti), pas des AND.
--
--   3. Une sous-requête corrélée sur une CTE : `student_chapter_gaps` recomptait, pour
--      CHAQUE chapitre, les missions manquantes en rebalayant toute la CTE des missions
--      (chapitres × missions — 1 299 × 7 500 sur le catalogue entier, le cas du rapport
--      quotidien en périmètre « tout »). Remplacée par une jointure agrégée, même compte.
--
-- Équivalence prouvée, pas affirmée : la chaîne rejouée avec un corpus synthétique au volume
-- de la prod (scripts/perf/synthetic-corpus.sql) — chaque fonction réécrite a été appelée
-- pour chaque élève × matière AVANT et APRÈS cette migration, sorties comparées à l'octet
-- (tableaux sans ORDER BY comparés comme ensembles). Le détail et les mesures :
-- docs/stabilisation-2026-12/performance.md. La garde qui empêche le retour du coût par
-- catalogue : supabase/tests/127_rpc_cost_follows_activity.test.sql (compte les appels de
-- fonction par requête, indépendant du processeur).
--
-- Verrous : CREATE TABLE … REFERENCES questions et CREATE TRIGGER prennent SHARE ROW
-- EXCLUSIVE sur `questions` jusqu'au commit — les LECTURES passent, seules les écritures de
-- contenu attendent le remplissage initial (≈ 47 000 évaluations, quelques dizaines de
-- secondes sur l'instance de prod). Aucun ALTER TABLE sur `questions` : pas de verrou
-- ACCESS EXCLUSIVE, pas de rechargement de schéma bloqué derrière lui (panne du
-- 2026-12-02, docs/agents/pieges-du-code.md).

-- ---------------------------------------------------------------------------
-- 1. L'éligibilité au Rappel, calculée à l'écriture.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.question_recall_eligibility (
  question_id UUID PRIMARY KEY REFERENCES public.questions (id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL,
  eligible    BOOLEAN NOT NULL
);

COMMENT ON TABLE public.question_recall_eligibility IS
  'Cache de is_question_recall_eligible(q), tenu par trigger sur questions (S2, 2026-12-02). Jamais écrite à la main ; la fonction reste la seule définition.';

CREATE INDEX IF NOT EXISTS idx_question_recall_eligibility_exercise
  ON public.question_recall_eligibility (exercise_id) WHERE eligible;

-- Lue seulement par des fonctions SECURITY DEFINER : aucun rôle client n'y accède.
ALTER TABLE public.question_recall_eligibility ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.question_recall_eligibility FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.question_recall_eligibility TO service_role;

CREATE OR REPLACE FUNCTION public.sync_question_recall_eligibility()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  INSERT INTO public.question_recall_eligibility (question_id, exercise_id, eligible)
  VALUES (NEW.id, NEW.exercise_id, public.is_question_recall_eligible(NEW))
  ON CONFLICT (question_id) DO UPDATE
    SET exercise_id = EXCLUDED.exercise_id,
        eligible    = EXCLUDED.eligible;
  RETURN NULL;
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.sync_question_recall_eligibility() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_question_recall_eligibility_ins ON public.questions;
CREATE TRIGGER trg_question_recall_eligibility_ins
  AFTER INSERT ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.sync_question_recall_eligibility();

-- L'application du contenu ré-écrit chaque question de la matière (`ON CONFLICT DO UPDATE`
-- sur toutes les colonnes) : on ne réévalue que ce qui a réellement changé parmi les
-- colonnes que lit la fonction d'éligibilité.
DROP TRIGGER IF EXISTS trg_question_recall_eligibility_upd ON public.questions;
CREATE TRIGGER trg_question_recall_eligibility_upd
  AFTER UPDATE ON public.questions
  FOR EACH ROW
  WHEN (OLD.exercise_id    IS DISTINCT FROM NEW.exercise_id
     OR OLD.prompt         IS DISTINCT FROM NEW.prompt
     OR OLD.options        IS DISTINCT FROM NEW.options
     OR OLD.correct_option IS DISTINCT FROM NEW.correct_option
     OR OLD.question_type  IS DISTINCT FROM NEW.question_type)
  EXECUTE FUNCTION public.sync_question_recall_eligibility();

-- Remplissage initial (idempotent).
INSERT INTO public.question_recall_eligibility (question_id, exercise_id, eligible)
SELECT q.id, q.exercise_id, public.is_question_recall_eligible(q)
  FROM public.questions q
ON CONFLICT (question_id) DO UPDATE
  SET exercise_id = EXCLUDED.exercise_id,
      eligible    = EXCLUDED.eligible;

-- Même signature, mêmes droits (CREATE OR REPLACE les conserve, anon compris :
-- 20260715120000). Seul le décompte change de source.
CREATE OR REPLACE FUNCTION public.get_recall_availability(p_subject_id text)
 RETURNS TABLE(exercise_id uuid, eligible_count integer, unlocked boolean, best_recall_pct numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF p_subject_id IS NULL THEN
    RAISE EXCEPTION 'Subject id is required';
  END IF;

  RETURN QUERY
    SELECT
      e.id,
      (SELECT COUNT(*)::int
         FROM public.question_recall_eligibility r
        WHERE r.exercise_id = e.id
          AND r.eligible),
      EXISTS (
        SELECT 1
          FROM public.attempts a
         WHERE a.user_id = v_user
           AND a.exercise_id = e.id
           AND a.variant = 'classic'
           AND a.score_pct = 100
           AND a.duration_seconds >= a.total_count * 4
      ),
      (SELECT MAX(a.score_pct)
         FROM public.attempts a
        WHERE a.user_id = v_user
          AND a.exercise_id = e.id
          AND a.variant = 'recall')
    FROM public.exercises e
    WHERE e.subject_id = p_subject_id
      AND e.source = 'admin'
      AND e.mode IS DISTINCT FROM 'quiz';
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2. Les barreaux d'un chapitre : sans référence, rien ne compte.
--    `ref.at` est NULL exactement quand l'élève n'a ni tentative ni étoile dans le
--    chapitre (chapter_progress_ref) — aucune de ses missions ne peut alors compter.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.chapter_star_rungs(p_user uuid, p_chapter uuid)
 RETURNS TABLE(difficulty smallint, missions_total integer, missions_counted integer, missions_new integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- MATERIALIZED : la référence se calcule UNE fois par appel. Sans ce mot le
  -- planificateur recopie la fonction dans l'expression et l'évalue deux fois
  -- par mission (constat db-01, 2026-10-31).
  WITH ref AS MATERIALIZED (
    SELECT public.chapter_progress_ref(p_user, p_chapter) AS at
  ),
  missions AS (
    SELECT
      -- `exercises.difficulty` n'a aucune contrainte CHECK en base : on borne
      -- ici plutôt que de faire confiance à la donnée.
      LEAST(GREATEST(e.difficulty, 1), 4)::SMALLINT AS d,
      -- S2 2026-12 : pas de référence ⇒ aucune tentative dans le chapitre ⇒ aucune
      -- mission comptée. Le CASE garantit qu'on n'appelle pas la fonction pour rien.
      CASE WHEN r.at IS NULL THEN false
           ELSE public.mission_is_counted(p_user, e.id) END AS counted,
      (
        r.at IS NOT NULL
        AND e.created_at > r.at
        AND NOT EXISTS (
          SELECT 1 FROM public.attempts a
           WHERE a.user_id = p_user AND a.exercise_id = e.id
        )
      ) AS is_new
      FROM public.exercises e
      CROSS JOIN ref r
     WHERE e.chapter_id = p_chapter
       AND e.source = 'admin'
       AND e.mode IS DISTINCT FROM 'quiz'
  )
  SELECT
    m.d,
    count(*)::INT,
    count(*) FILTER (WHERE m.counted)::INT,
    count(*) FILTER (WHERE m.is_new)::INT
    FROM missions m
   GROUP BY m.d
   ORDER BY m.d;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Les étoiles par matière : les tentatives et les étoiles de l'élève lues une fois,
--    les barreaux demandés seulement là où il y a une référence.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.student_subject_stars(p_user uuid, p_subject_ids text[] DEFAULT NULL::text[])
 RETURNS TABLE(subject_id text, chapters_total integer, chapters_started integer, chapters_star1 integer, chapters_star2 integer, chapters_star3 integer, chapters_star4 integer, seal_star smallint, seal_at timestamp with time zone, new_chapters integer, new_missions integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH published AS (
    -- Définition INCHANGÉE depuis é22 R-16 : un chapitre compte s'il porte au
    -- moins une mission de catalogue, donc s'il est jouable.
    SELECT c.id AS chapter_id, c.subject_id, c.created_at
      FROM public.chapters c
     WHERE (p_subject_ids IS NULL OR c.subject_id = ANY (p_subject_ids))
       AND EXISTS (
         SELECT 1 FROM public.exercises e
          WHERE e.chapter_id = c.id
            AND e.source = 'admin'
            AND e.mode IS DISTINCT FROM 'quiz'
       )
  ),
  -- S2 2026-12 : les chapitres où l'élève a une tentative (toute mission, tout mode —
  -- la même jointure que `started` et que chapter_progress_ref) et ses étoiles, lus
  -- UNE fois : O(tentatives de l'élève), plus O(chapitres du périmètre) sondes.
  touched AS MATERIALIZED (
    SELECT DISTINCT e.chapter_id
      FROM public.attempts a
      JOIN public.exercises e ON e.id = a.exercise_id
     WHERE a.user_id = p_user
  ),
  my_stars AS MATERIALIZED (
    SELECT s.chapter_id, MAX(s.star) AS star
      FROM public.user_chapter_stars s
     WHERE s.user_id = p_user
     GROUP BY s.chapter_id
  ),
  subject_ref AS (
    -- La référence de nouveauté d'une MATIÈRE : son dernier sceau, ou sa
    -- dernière tentative. Même esprit que `chapter_progress_ref`.
    SELECT
      p.subject_id,
      GREATEST(
        (SELECT MAX(sl.reached_at) FROM public.user_subject_seals sl
          WHERE sl.user_id = p_user AND sl.subject_id = p.subject_id),
        (SELECT MAX(a.completed_at) FROM public.attempts a
          WHERE a.user_id = p_user AND a.subject_id = p.subject_id)
      ) AS at
      FROM (SELECT DISTINCT pb.subject_id FROM published pb) p
  ),
  per_chapter_base AS (
    SELECT
      pb.subject_id,
      pb.chapter_id,
      pb.created_at,
      COALESCE(ms.star, 0) AS star,
      (t.chapter_id IS NOT NULL) AS started
      FROM published pb
      LEFT JOIN my_stars ms ON ms.chapter_id = pb.chapter_id
      LEFT JOIN touched t ON t.chapter_id = pb.chapter_id
  ),
  per_chapter AS (
    SELECT
      b.*,
      -- Sans tentative ni étoile dans le chapitre, chapter_progress_ref est NULL et
      -- aucun barreau ne signale de mission nouvelle : 0, sans appel.
      CASE WHEN b.started OR b.star > 0 THEN
        (SELECT COALESCE(SUM(r.missions_new), 0)::INT
           FROM public.chapter_star_rungs(p_user, b.chapter_id) r)
      ELSE 0 END AS new_missions
      FROM per_chapter_base b
  )
  SELECT
    pc.subject_id,
    count(*)::INT,
    count(*) FILTER (WHERE pc.started)::INT,
    count(*) FILTER (WHERE pc.star >= 1)::INT,
    count(*) FILTER (WHERE pc.star >= 2)::INT,
    count(*) FILTER (WHERE pc.star >= 3)::INT,
    count(*) FILTER (WHERE pc.star >= 4)::INT,
    (SELECT MAX(sl.star) FROM public.user_subject_seals sl
      WHERE sl.user_id = p_user AND sl.subject_id = pc.subject_id)::SMALLINT,
    (SELECT sl.reached_at FROM public.user_subject_seals sl
      WHERE sl.user_id = p_user AND sl.subject_id = pc.subject_id
      ORDER BY sl.star DESC LIMIT 1),
    -- Un chapitre NOUVEAU : publié après la référence de la matière, et jamais
    -- touché. Jamais signalé à qui n'a pas de référence (R-7).
    count(*) FILTER (
      WHERE sr.at IS NOT NULL AND pc.created_at > sr.at AND NOT pc.started
    )::INT,
    COALESCE(SUM(pc.new_missions), 0)::INT
    FROM per_chapter pc
    JOIN subject_ref sr ON sr.subject_id = pc.subject_id
   GROUP BY pc.subject_id;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Les lacunes : mission comptée et quiz franchi demandés là où l'élève a joué.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.student_chapter_gaps(p_user uuid, p_subject_ids text[] DEFAULT NULL::text[], p_per_subject integer DEFAULT 3)
 RETURNS TABLE(subject_id text, chapter_id uuid, title text, missions_total integer, missions_passed integer, quiz_gated boolean, quiz_satisfied boolean, next_star smallint, missing_for_next integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH my_attempts AS MATERIALIZED (
    -- S2 2026-12 : les missions et chapitres où l'élève a une tentative, lus une fois.
    SELECT DISTINCT a.exercise_id, e.chapter_id
      FROM public.attempts a
      JOIN public.exercises e ON e.id = a.exercise_id
     WHERE a.user_id = p_user
  ),
  missions AS (
    SELECT
      c.id AS chapter_id,
      c.subject_id,
      c.title,
      c.display_order,
      e.id AS exercise_id,
      LEAST(GREATEST(e.difficulty, 1), 4)::SMALLINT AS difficulty,
      CASE WHEN e.id IN (SELECT ma.exercise_id FROM my_attempts ma)
           THEN public.mission_is_counted(p_user, e.id)
           ELSE false END AS passed
      FROM public.chapters c
      JOIN public.exercises e
        ON e.chapter_id = c.id
       AND e.source = 'admin'
       AND e.mode IS DISTINCT FROM 'quiz'
     WHERE (p_subject_ids IS NULL OR c.subject_id = ANY (p_subject_ids))
  ),
  rolled_base AS (
    SELECT
      m.subject_id,
      m.chapter_id,
      m.title,
      m.display_order,
      count(*)::INT AS missions_total,
      count(*) FILTER (WHERE m.passed)::INT AS missions_passed,
      public.chapter_quiz_gated(m.chapter_id) AS quiz_gated,
      (m.chapter_id IN (SELECT ma.chapter_id FROM my_attempts ma)) AS touched,
      -- La prochaine étoile se lit sur le GRAND LIVRE : un chapitre dont
      -- l'étoile 2 est acquise vise la 3, même si le contenu a grandi depuis.
      (LEAST(COALESCE((SELECT MAX(s.star) FROM public.user_chapter_stars s
                        WHERE s.user_id = p_user AND s.chapter_id = m.chapter_id), 0), 3) + 1)::SMALLINT AS next_star
      FROM missions m
     GROUP BY m.subject_id, m.chapter_id, m.title, m.display_order
  ),
  rolled AS (
    SELECT
      rb.subject_id,
      rb.chapter_id,
      rb.title,
      rb.display_order,
      rb.missions_total,
      rb.missions_passed,
      rb.quiz_gated,
      -- Sans tentative dans le chapitre (quiz compris), le quiz n'est franchi que
      -- s'il ne gate pas : la définition de chapter_quiz_cleared, sans l'appel.
      CASE WHEN rb.touched THEN public.chapter_quiz_cleared(p_user, rb.chapter_id)
           ELSE NOT rb.quiz_gated END AS quiz_satisfied,
      rb.next_star
      FROM rolled_base rb
  ),
  -- La DISTANCE à la prochaine étoile, en gestes : les missions de difficulté
  -- <= next_star qui ne comptent pas encore, PLUS le quiz s'il gate et n'est pas
  -- franchi. S2 2026-12 : une jointure agrégée, là où une sous-requête rebalayait
  -- toute la CTE des missions pour CHAQUE chapitre (chapitres × missions du
  -- périmètre : 1 299 × 7 500 sur le catalogue entier).
  unpassed AS (
    SELECT r.chapter_id,
           count(*) FILTER (WHERE m.difficulty <= r.next_star AND NOT m.passed)::INT AS n
      FROM rolled r
      JOIN missions m ON m.chapter_id = r.chapter_id
     GROUP BY r.chapter_id
  ),
  distanced AS (
    SELECT
      r.*,
      (
        u.n
        + CASE WHEN r.quiz_gated AND NOT r.quiz_satisfied THEN 1 ELSE 0 END
      ) AS missing_for_next
      FROM rolled r
      JOIN unpassed u ON u.chapter_id = r.chapter_id
  ),
  ranked AS (
    SELECT
      d.*,
      row_number() OVER (
        PARTITION BY d.subject_id
        ORDER BY d.missing_for_next ASC,
                 (d.missions_total - d.missions_passed) ASC,
                 d.missions_passed DESC,
                 d.display_order,
                 d.chapter_id
      ) AS rn
      FROM distanced d
     WHERE NOT (d.quiz_satisfied AND d.missions_passed = d.missions_total)
  )
  SELECT
    ranked.subject_id,
    ranked.chapter_id,
    ranked.title,
    ranked.missions_total,
    ranked.missions_passed,
    ranked.quiz_gated,
    ranked.quiz_satisfied,
    ranked.next_star,
    ranked.missing_for_next
    FROM ranked
   WHERE ranked.rn <= GREATEST(p_per_subject, 0)
   ORDER BY ranked.subject_id, ranked.rn;
$function$;

-- ---------------------------------------------------------------------------
-- 5. La charge du hub matière.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_subject_progress(p_subject_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH agg AS (
    SELECT s.*
      FROM public.student_subject_stars((SELECT auth.uid()), ARRAY[p_subject_id]) s
  ),
  subject_ref AS (
    SELECT GREATEST(
      (SELECT MAX(sl.reached_at) FROM public.user_subject_seals sl
        WHERE sl.user_id = (SELECT auth.uid()) AND sl.subject_id = p_subject_id),
      (SELECT MAX(a.completed_at) FROM public.attempts a
        WHERE a.user_id = (SELECT auth.uid()) AND a.subject_id = p_subject_id)
    ) AS at
  ),
  -- S2 2026-12 : les missions et chapitres où l'élève a une tentative, lus une fois.
  my_attempts AS MATERIALIZED (
    SELECT DISTINCT a.exercise_id, e.chapter_id
      FROM public.attempts a
      JOIN public.exercises e ON e.id = a.exercise_id
     WHERE a.user_id = (SELECT auth.uid())
  ),
  published AS (
    SELECT c.id AS chapter_id, c.created_at, c.display_order
      FROM public.chapters c
     WHERE c.subject_id = p_subject_id
       AND EXISTS (
         SELECT 1 FROM public.exercises e
          WHERE e.chapter_id = c.id
            AND e.source = 'admin'
            AND e.mode IS DISTINCT FROM 'quiz'
       )
  ),
  chapters_base AS (
    SELECT
      pb.chapter_id,
      pb.display_order,
      COALESCE((SELECT MAX(s.star) FROM public.user_chapter_stars s
                 WHERE s.user_id = (SELECT auth.uid()) AND s.chapter_id = pb.chapter_id), 0)::SMALLINT AS star,
      -- Sans tentative dans le chapitre, aucune mission ne compte : l'étoile vivante
      -- vaut 0 (les trois branches de chapter_star_live y mènent).
      CASE WHEN pb.chapter_id IN (SELECT ma.chapter_id FROM my_attempts ma)
           THEN public.chapter_star_live((SELECT auth.uid()), pb.chapter_id)
           ELSE 0::SMALLINT END AS star_live,
      public.chapter_quiz_gated(pb.chapter_id) AS quiz_gated,
      CASE WHEN pb.chapter_id IN (SELECT ma.chapter_id FROM my_attempts ma)
           THEN public.chapter_quiz_cleared((SELECT auth.uid()), pb.chapter_id)
           ELSE NOT public.chapter_quiz_gated(pb.chapter_id) END AS quiz_cleared,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'difficulty', r.difficulty,
                'total',      r.missions_total,
                'counted',    r.missions_counted,
                'new',        r.missions_new
              ) ORDER BY r.difficulty), '[]'::jsonb)
         FROM public.chapter_star_rungs((SELECT auth.uid()), pb.chapter_id) r) AS rungs,
      -- Les missions FAMILIALES (source 'parent') sont affichées, mais ne comptent
      -- jamais dans une étoile ni dans un sceau (R-2, Q-5 arbitrée).
      (SELECT count(*)::INT FROM public.exercises e
        WHERE e.chapter_id = pb.chapter_id AND e.source = 'parent'
          AND e.mode IS DISTINCT FROM 'quiz') AS family_total,
      (SELECT count(*)::INT FROM public.exercises e
        WHERE e.chapter_id = pb.chapter_id AND e.source = 'parent'
          AND e.mode IS DISTINCT FROM 'quiz'
          AND CASE WHEN e.id IN (SELECT ma.exercise_id FROM my_attempts ma)
                   THEN public.mission_is_counted((SELECT auth.uid()), e.id)
                   ELSE false END) AS family_counted,
      -- Un CHAPITRE nouveau : publié après la référence de la matière, et
      -- jamais touché (R-7).
      (
        (SELECT sr.at FROM subject_ref sr) IS NOT NULL
        AND pb.created_at > (SELECT sr.at FROM subject_ref sr)
        AND NOT EXISTS (
          SELECT 1 FROM public.attempts a
            JOIN public.exercises e ON e.id = a.exercise_id
           WHERE a.user_id = (SELECT auth.uid()) AND e.chapter_id = pb.chapter_id
        )
      ) AS is_new
      FROM published pb
  ),
  chapters AS (
    -- Les missions nouvelles d'un chapitre sont la somme de ses barreaux : on la lit
    -- dans `rungs` au lieu d'appeler chapter_star_rungs une seconde fois (reliquat
    -- db-01, « trois fois par chapitre »).
    SELECT
      cb.*,
      (SELECT COALESCE(SUM((r ->> 'new')::INT), 0)::INT
         FROM jsonb_array_elements(cb.rungs) r) AS new_missions
      FROM chapters_base cb
  ),
  missions AS (
    SELECT
      e.id AS exercise_id,
      e.chapter_id,
      e.source,
      CASE WHEN e.id IN (SELECT ma.exercise_id FROM my_attempts ma)
           THEN public.mission_is_counted((SELECT auth.uid()), e.id)
           ELSE false END AS counted,
      (SELECT MAX(a.score_pct)::INT FROM public.attempts a
        WHERE a.user_id = (SELECT auth.uid()) AND a.exercise_id = e.id
          AND a.variant = 'classic') AS best_classic,
      (
        (SELECT sr.at FROM subject_ref sr) IS NOT NULL
        AND e.created_at > (SELECT sr.at FROM subject_ref sr)
        AND NOT EXISTS (
          SELECT 1 FROM public.attempts a
           WHERE a.user_id = (SELECT auth.uid()) AND a.exercise_id = e.id
        )
      ) AS is_new
      FROM public.exercises e
     WHERE e.subject_id = p_subject_id
       AND e.mode IS DISTINCT FROM 'quiz'
  )
  SELECT jsonb_build_object(
    'subjectId', p_subject_id,
    'seals', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('star', sl.star, 'reachedAt', sl.reached_at) ORDER BY sl.star)
        FROM public.user_subject_seals sl
       WHERE sl.user_id = (SELECT auth.uid()) AND sl.subject_id = p_subject_id
    ), '[]'::jsonb),
    'nextSeal', (
      SELECT CASE
        WHEN COALESCE(a.seal_star, 0) >= 4 THEN NULL
        ELSE jsonb_build_object(
          'star',          COALESCE(a.seal_star, 0) + 1,
          'chaptersReady', CASE COALESCE(a.seal_star, 0)
                             WHEN 0 THEN a.chapters_star1
                             WHEN 1 THEN a.chapters_star2
                             WHEN 2 THEN a.chapters_star3
                             ELSE a.chapters_star4
                           END,
          'chaptersTotal', a.chapters_total,
          'newChapters',   a.new_chapters
        )
      END FROM agg a
    ),
    'effort', jsonb_build_object(
      'missionsCounted', (SELECT count(*)::INT FROM missions m WHERE m.counted AND m.source = 'admin'),
      'xp',              COALESCE((SELECT SUM(a.xp_earned)::INT FROM public.attempts a
                                    WHERE a.user_id = (SELECT auth.uid())
                                      AND a.subject_id = p_subject_id), 0),
      'chaptersStarted',  COALESCE((SELECT a.chapters_started FROM agg a), 0),
      'chaptersMastered', COALESCE((SELECT a.chapters_star4 FROM agg a), 0)
    ),
    'chapters', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'chapterId',   ch.chapter_id,
        'star',        ch.star,
        'starLive',    ch.star_live,
        'mastered',    ch.star >= 4,
        'isNew',       ch.is_new,
        'quiz',        jsonb_build_object('gated', ch.quiz_gated, 'cleared', ch.quiz_cleared),
        'rungs',       ch.rungs,
        'newMissions', ch.new_missions,
        'family',      jsonb_build_object('total', ch.family_total, 'counted', ch.family_counted)
      ) ORDER BY ch.display_order, ch.chapter_id)
        FROM chapters ch
    ), '[]'::jsonb),
    'missions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'exerciseId',  m.exercise_id,
        'chapterId',   m.chapter_id,
        'source',      m.source,
        'counted',     m.counted,
        'bestClassic', m.best_classic,
        'mastered',    COALESCE(m.best_classic, 0) >= 100,
        'isNew',       m.is_new
      ))
        FROM missions m
    ), '[]'::jsonb)
  );
$function$;

-- ---------------------------------------------------------------------------
-- 6. Le rapport parent : la couverture des matières travaillées, pas du catalogue.
--    Corps repris tel quel de sa révision vivante (20260823101000), une ligne changée.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._student_report_json(p_student uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_student public.profiles;
  v_total_exercises INT := 0;
  v_total_time_minutes INT := 0;
  v_avg_score INT := 0;
  v_days_active INT := 0;
  v_last10_avg NUMERIC := 0;
  v_prev10_avg NUMERIC := 0;
  v_score_trend INT := 0;
  v_seriousness INT := 0;
  v_verdict TEXT := 'inactive';
  v_subject_stats JSONB := '[]'::jsonb;
  v_daily_activity JSONB := '[]'::jsonb;
  v_week_comparison JSONB;
  v_strengths JSONB := '[]'::jsonb;
  v_weaknesses JSONB := '[]'::jsonb;
BEGIN
  SELECT * INTO v_student
  FROM public.profiles
  WHERE id = p_student;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found.';
  END IF;

  SELECT
    COUNT(*)::INT,
    ROUND(COALESCE(SUM(duration_seconds), 0)::NUMERIC / 60)::INT,
    ROUND(COALESCE(AVG(score_pct), 0))::INT,
    COUNT(DISTINCT (completed_at AT TIME ZONE 'UTC')::DATE) FILTER (
      WHERE completed_at >= clock_timestamp() - INTERVAL '7 days'
    )::INT
  INTO v_total_exercises, v_total_time_minutes, v_avg_score, v_days_active
  FROM public.attempts
  WHERE user_id = p_student;

  SELECT COALESCE(AVG(score_pct), 0)
  INTO v_last10_avg
  FROM (
    SELECT score_pct
    FROM public.attempts
    WHERE user_id = p_student
    ORDER BY completed_at DESC
    LIMIT 10
  ) t;

  SELECT COALESCE(AVG(score_pct), 0)
  INTO v_prev10_avg
  FROM (
    SELECT score_pct
    FROM public.attempts
    WHERE user_id = p_student
    ORDER BY completed_at DESC
    OFFSET 10
    LIMIT 10
  ) t;

  IF v_prev10_avg > 0 THEN
    v_score_trend := ROUND(v_last10_avg - v_prev10_avg);
  ELSE
    v_score_trend := 0;
  END IF;

  v_seriousness := ROUND(
    LEAST(COALESCE(v_student.current_streak, 0)::NUMERIC / 7, 1) * 25
    + LEAST(v_days_active::NUMERIC / 5, 1) * 25
    + LEAST(v_avg_score::NUMERIC / 80, 1) * 25
    + LEAST(v_total_time_minutes::NUMERIC / 120, 1) * 25
  );

  IF v_seriousness >= 80 THEN
    v_verdict := 'excellent';
  ELSIF v_seriousness >= 60 THEN
    v_verdict := 'good';
  ELSIF v_seriousness >= 40 THEN
    v_verdict := 'average';
  ELSIF v_total_exercises > 0 THEN
    v_verdict := 'needs_improvement';
  ELSE
    v_verdict := 'inactive';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(s) ORDER BY s.name), '[]'::jsonb)
  INTO v_subject_stats
  FROM (
    -- La couverture des matières, en UN appel au lieu d'un par ligne.
    --
    -- Ce qui était ici appelait la fonction avec `ARRAY[sub.id]`, donc une fois
    -- par ligne de la jointure sur `attempts` — soit une fois par TENTATIVE, et
    -- non par matière. Mesuré en prod le 2026-08-18 : 157 appels pour un élève à
    -- 157 tentatives, 99,85 % des buffers de la requête. La couverture d'une
    -- matière était recalculée autant de fois que l'élève y avait travaillé.
    --
    -- MATERIALIZED est délibéré : il rend l'appel unique GARANTI plutôt que
    -- dépendant d'un choix de planificateur — et c'est un choix de planificateur
    -- qui a produit le défaut. Le `NULL` demande toutes les matières d'un coup ;
    -- celles qui ne publient aucun chapitre restent absentes du résultat, donc à
    -- 0/0 par le COALESCE, exactement comme le LATERAL les laissait à NULL.
    WITH coverage AS MATERIALIZED (
      SELECT pp.subject_id, pp.chapters_total, pp.chapters_completed
        FROM public.student_parcours_progress(
               p_student,
               -- S2 2026-12 : la couverture des SEULES matières que l'élève a
               -- travaillées — les autres ne survivent pas à la jointure sur
               -- `attempts` ci-dessous. Avec NULL, c'était tout le catalogue
               -- (1,07 s mesuré en prod contre 0,15 s, pour le même résultat).
               ARRAY(SELECT DISTINCT a.subject_id FROM public.attempts a
                      WHERE a.user_id = p_student)
             ) pp
    )
    SELECT
      sub.id AS "subjectId",
      sub.name_fr AS "name",
      -- Le NIVEAU, sans lequel « Mathématiques » s'affichait quatre fois à
      -- l'identique : une matière appartient à un niveau (math-6, math-9…).
      g.name_fr AS "gradeName",
      sub.color_token AS "colorToken",
      COALESCE(cov.chapters_total, 0)::INT AS "chaptersTotal",
      COALESCE(cov.chapters_completed, 0)::INT AS "chaptersCompleted",
      COUNT(a.*)::INT AS "attempts",
      ROUND(COALESCE(AVG(a.score_pct), 0))::INT AS "avgScore",
      ROUND(COALESCE(SUM(a.duration_seconds), 0)::NUMERIC / 60)::INT AS "totalTimeMinutes"
    FROM public.subjects sub
    LEFT JOIN public.grades g ON g.id = sub.grade_id
    LEFT JOIN coverage cov ON cov.subject_id = sub.id
    JOIN public.attempts a
      ON a.subject_id = sub.id
     AND a.user_id = p_student
    GROUP BY sub.id, sub.name_fr, g.name_fr, sub.color_token,
             cov.chapters_total, cov.chapters_completed
    HAVING COUNT(a.*) > 0
  ) s;

  WITH days AS (
    SELECT (clock_timestamp() AT TIME ZONE 'UTC')::DATE - i AS day
    FROM generate_series(29, 0, -1) AS i
  ), attempts_by_day AS (
    SELECT
      (completed_at AT TIME ZONE 'UTC')::DATE AS day,
      COUNT(*)::INT AS exercises,
      ROUND(COALESCE(SUM(duration_seconds), 0)::NUMERIC / 60)::INT AS minutes,
      ROUND(COALESCE(AVG(score_pct), 0))::INT AS avg_score
    FROM public.attempts
    WHERE user_id = p_student
      AND completed_at >= (clock_timestamp() AT TIME ZONE 'UTC')::DATE - INTERVAL '29 days'
    GROUP BY (completed_at AT TIME ZONE 'UTC')::DATE
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'date', to_char(d.day, 'YYYY-MM-DD'),
      'exercises', COALESCE(a.exercises, 0),
      'minutes', COALESCE(a.minutes, 0),
      'avgScore', COALESCE(a.avg_score, 0)
    )
    ORDER BY d.day
  ), '[]'::jsonb)
  INTO v_daily_activity
  FROM days d
  LEFT JOIN attempts_by_day a ON a.day = d.day;

  -- Semaine glissante courante (J-7 → maintenant) vs la précédente (J-14 → J-7).
  SELECT jsonb_build_object(
    'thisWeek', jsonb_build_object(
      'exercises', COALESCE(SUM(CASE WHEN completed_at >= clock_timestamp() - INTERVAL '7 days' THEN 1 ELSE 0 END), 0)::INT,
      'minutes', ROUND(COALESCE(SUM(duration_seconds) FILTER (
        WHERE completed_at >= clock_timestamp() - INTERVAL '7 days'
      ), 0)::NUMERIC / 60)::INT,
      'avgScore', ROUND(COALESCE(AVG(score_pct) FILTER (
        WHERE completed_at >= clock_timestamp() - INTERVAL '7 days'
      ), 0))::INT
    ),
    'lastWeek', jsonb_build_object(
      'exercises', COALESCE(SUM(CASE WHEN completed_at < clock_timestamp() - INTERVAL '7 days' THEN 1 ELSE 0 END), 0)::INT,
      'minutes', ROUND(COALESCE(SUM(duration_seconds) FILTER (
        WHERE completed_at < clock_timestamp() - INTERVAL '7 days'
      ), 0)::NUMERIC / 60)::INT,
      'avgScore', ROUND(COALESCE(AVG(score_pct) FILTER (
        WHERE completed_at < clock_timestamp() - INTERVAL '7 days'
      ), 0))::INT
    )
  )
  INTO v_week_comparison
  FROM public.attempts
  WHERE user_id = p_student
    AND completed_at >= clock_timestamp() - INTERVAL '14 days';

  -- Forces / points à renforcer par chapitre (30 j, ≥ 2 tentatives).
  WITH chapter_stats AS (
    SELECT
      ch.id AS chapter_id,
      ch.title AS chapter_title,
      sub.name_fr AS subject_name,
      sub.id AS subject_id,
      COUNT(a.*)::INT AS attempts,
      ROUND(COALESCE(AVG(a.score_pct), 0))::INT AS avg_score
    FROM public.attempts a
    JOIN public.exercises e ON e.id = a.exercise_id
    JOIN public.chapters ch ON ch.id = e.chapter_id
    JOIN public.subjects sub ON sub.id = ch.subject_id
    WHERE a.user_id = p_student
      AND a.completed_at >= clock_timestamp() - INTERVAL '30 days'
    GROUP BY ch.id, ch.title, sub.name_fr, sub.id
    HAVING COUNT(a.*) >= 2
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'chapterId', chapter_id,
        'chapterTitle', chapter_title,
        'subjectId', subject_id,
        'subjectName', subject_name,
        'attempts', attempts,
        'avgScore', avg_score
      ) ORDER BY avg_score DESC, attempts DESC)
      FROM (SELECT * FROM chapter_stats WHERE avg_score >= 80 ORDER BY avg_score DESC, attempts DESC LIMIT 3) top
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'chapterId', chapter_id,
        'chapterTitle', chapter_title,
        'subjectId', subject_id,
        'subjectName', subject_name,
        'attempts', attempts,
        'avgScore', avg_score
      ) ORDER BY avg_score ASC, attempts DESC)
      FROM (SELECT * FROM chapter_stats WHERE avg_score < 60 ORDER BY avg_score ASC, attempts DESC LIMIT 3) low
    ), '[]'::jsonb)
  INTO v_strengths, v_weaknesses;

  RETURN jsonb_build_object(
    'student', jsonb_build_object(
      'displayName', v_student.display_name,
      'heroClass', v_student.hero_class,
      'level', v_student.level,
      'xp', v_student.xp,
      'currentStreak', v_student.current_streak,
      'longestStreak', v_student.longest_streak,
      'lastActiveDate', v_student.last_active_date,
      'createdAt', v_student.created_at
    ),
    'summary', jsonb_build_object(
      'totalTimeMinutes', v_total_time_minutes,
      'totalExercises', v_total_exercises,
      'avgScore', v_avg_score,
      'daysActiveThisWeek', v_days_active,
      'seriousnessScore', v_seriousness,
      'verdict', v_verdict,
      'scoreTrend', v_score_trend
    ),
    'subjectStats', v_subject_stats,
    'dailyActivity', v_daily_activity,
    'weekComparison', v_week_comparison,
    'chapterInsights', jsonb_build_object(
      'strengths', v_strengths,
      'weaknesses', v_weaknesses
    ),
    -- Étude 04 A2.2 (US-3) : les erreurs NOMMÉES, à côté des chapitres faibles.
    -- Deux axes sur la même donnée : `chapterInsights` dit OÙ ça coince,
    -- celui-ci dit QUOI réviser — et c'est le seul des deux sur lequel un
    -- parent peut agir le soir même.
    'misconceptionInsights', public._student_weakness_insights(p_student)
  );
END;
$function$;
