-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — FILTRES DU RAPPORT PARENT EN TROIS LANGUES.
-- ---------------------------------------------------------
-- `_student_activity_scopes` nommait chaque filtre par `grades.name_fr` /
-- `themes.name_fr` : le parent arabophone ou anglophone lisait « 1ère année de base »,
-- « Culture générale », « Améliore ton français » (constat S4c, rapport parent).
-- Ces deux tables n'ont qu'une colonne de nom ; les trois langues vivent sur `parcours`.
--
-- Chaque entrée gagne `labels: {fr, en, ar}`, pris du parcours qui porte la piste :
--   * une classe → le parcours de cette classe, `scolaire` d'abord (une classe de
--     concours n'a que son parcours de concours) ;
--   * un thème sans classe → son parcours libre.
-- `label` reste en place (le français, ou le nom de la classe/du thème en repli) : un
-- client qui ne lit pas `labels` voit exactement ce qu'il voyait. Le CLIENT choisit la
-- langue — le serveur ne la connaît pas.
--
-- `CREATE OR REPLACE` à signature identique (les droits restent ; on réaffirme le
-- REVOKE). Aucune donnée ni table touchée. Les enveloppes `_daily_report_with_scopes`
-- recopient le tableau tel quel : rien d'autre à rouvrir.
-- =========================================================

CREATE OR REPLACE FUNCTION public._student_activity_scopes(p_student UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH touched AS (
    -- Une matière est « utilisée » dès qu'elle porte une tentative ou du temps.
    SELECT a.subject_id FROM public.attempts a WHERE a.user_id = p_student
    UNION
    SELECT lp.subject_id FROM public.learning_pulses lp
     WHERE lp.user_id = p_student AND lp.subject_id IS NOT NULL
  ),
  grouped AS (
    SELECT
      CASE WHEN s.grade_id IS NOT NULL
           THEN 'grade:' || s.grade_id::text
           ELSE 'theme:' || s.theme_id END AS key,
      CASE WHEN s.grade_id IS NOT NULL THEN 'grade' ELSE 'theme' END AS kind,
      COALESCE(pc.name_fr, g.name_fr, th.name_fr, s.theme_id) AS label,
      jsonb_build_object(
        'fr', COALESCE(pc.name_fr, g.name_fr, th.name_fr, s.theme_id),
        'en', NULLIF(btrim(pc.name_en), ''),
        'ar', NULLIF(btrim(pc.name_ar), '')
      ) AS labels,
      COALESCE(g.display_order, 900 + th.display_order) AS sort_order,
      (s.grade_id IS NOT NULL AND s.grade_id = p.current_grade_id) AS is_current
      FROM touched t
      JOIN public.subjects s ON s.id = t.subject_id
      LEFT JOIN public.grades g ON g.id = s.grade_id
      LEFT JOIN public.themes th ON th.id = s.theme_id
      LEFT JOIN LATERAL (
        SELECT x.name_fr, x.name_en, x.name_ar
          FROM public.parcours x
         WHERE (s.grade_id IS NOT NULL AND x.grade_id = s.grade_id)
            OR (s.grade_id IS NULL AND x.grade_id IS NULL AND x.theme_id = s.theme_id)
         ORDER BY (x.kind = 'scolaire') DESC, x.display_order, x.id
         LIMIT 1
      ) pc ON true
      CROSS JOIN (SELECT current_grade_id FROM public.profiles WHERE id = p_student) p
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'key', r.key,
        'kind', r.kind,
        'label', r.label,
        'labels', r.labels,
        -- La classe de l'élève est mise en tête côté client, pas ici : le
        -- serveur rend des faits, l'ordre d'affichage est une décision d'écran.
        'isCurrent', r.is_current
      ) ORDER BY r.is_current DESC, r.sort_order, r.label
    ),
    '[]'::jsonb
  )
  FROM (SELECT DISTINCT key, kind, label, labels, sort_order, is_current FROM grouped) r;
$fn$;

REVOKE EXECUTE ON FUNCTION public._student_activity_scopes(UUID)
  FROM PUBLIC, anon, authenticated;
