-- =============================================================================
-- Les chiffres d'engagement ne comptent plus les comptes INTERNES (2026-12-29).
-- -----------------------------------------------------------------------------
-- Demande du propriétaire : ses comptes et ceux de ses proches, qui servent à essayer la
-- plateforme, sortent de toutes les statistiques. Sur une base où une semaine compte un à
-- huit actifs, un ou deux comptes d'essai décident du taux : la semaine du 23/11 affichait
-- 8 actifs, dont 2 internes.
--
-- UNE SEULE DÉFINITION, `eng_internal_accounts`, lue par la vue des jours d'activité et par
-- les deux fonctions de mesure. Est interne :
--   * un compte `admin` ;
--   * un compte dont l'e-mail (avant le @) contient le nom de famille d'un admin.
--
-- LE NOM SE DÉDUIT, IL NE S'ÉCRIT PAS : ce dépôt est public. C'est un mot d'au moins quatre
-- lettres du nom complet de l'admin (métadonnées du compte) qui figure AUSSI dans son propre
-- e-mail. Les deux conditions ensemble écartent son prénom, sauf s'il l'a mis dans son adresse.
-- Un compte d'essai créé demain est reconnu sans migration.
--
-- CE QUE LA RÈGLE PEUT RATER, et comment on le voit : un inconnu qui porte le même nom dans son
-- e-mail est écarté ; un proche qui s'inscrit avec une autre adresse est compté. Le nombre de
-- comptes écartés voyage donc avec les chiffres (`notes.internal_excluded`), sur la console et
-- dans le relevé du lundi. Rien d'autre ne lit cette vue : ni accès, ni XP, ni classement.
--
-- Les deux fonctions sont ré-émises à l'identique (20260914140000, 20261112160000), au filtre
-- près, et à ceci près qu'elles lisent chaque vue une seule fois. Les huit semaines sont recalculées à chaque lecture : pas de rupture dans la série.
-- Additif, sans ordre de déploiement : l'application ignore une clé qu'elle ne connaît pas.
-- =============================================================================

CREATE OR REPLACE VIEW public.eng_internal_accounts AS
WITH admins AS (
  SELECT
    p.id,
    split_part(lower(u.email), '@', 1)                     AS mailbox,
    lower(COALESCE(u.raw_user_meta_data->>'full_name', '')) AS full_name
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.role = 'admin'
),
family_names AS (
  SELECT DISTINCT w.word
  FROM admins a
  CROSS JOIN LATERAL regexp_split_to_table(a.full_name, '[^[:alpha:]]+') AS w(word)
  WHERE length(w.word) >= 4
    AND position(w.word IN a.mailbox) > 0
)
SELECT a.id AS user_id FROM admins a
UNION
SELECT u.id
FROM auth.users u
JOIN family_names f ON position(f.word IN split_part(lower(u.email), '@', 1)) > 0;

-- La vue lit `auth.users` : fermée à tout client, comme ses sœurs `eng_*`.
REVOKE ALL ON public.eng_internal_accounts FROM PUBLIC, anon, authenticated;

COMMENT ON VIEW public.eng_internal_accounts IS
  'Comptes écartés des statistiques : les admins, et les comptes dont l''e-mail porte le nom de famille d''un admin. Mesure seulement, aucun droit n''en dépend.';

-- Les jours d'activité : même définition que 20260902130000, moins les comptes internes.
-- `eng_activity_weeks` en dérive et suit sans être ré-émise.
CREATE OR REPLACE VIEW public.eng_activity_days AS
SELECT u.user_id, u.day
FROM (
  SELECT
    a.user_id,
    (a.completed_at AT TIME ZONE 'Africa/Tunis')::date AS day
  FROM public.attempts a
  WHERE a.completed_at IS NOT NULL
  UNION
  SELECT
    p.user_id,
    (p.occurred_at AT TIME ZONE 'Africa/Tunis')::date AS day
  FROM public.learning_pulses p
  WHERE p.surface <> 'browse'
) u
JOIN public.profiles pr ON pr.id = u.user_id AND pr.role = 'student'
WHERE u.user_id NOT IN (SELECT i.user_id FROM public.eng_internal_accounts i);

REVOKE ALL ON public.eng_activity_days FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_engagement_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_out          JSONB;
  v_today        DATE := (now() AT TIME ZONE 'Africa/Tunis')::date;
  v_week         DATE := public.app_current_week_start();
  -- La série se lit sur l'horloge d'`award_xp` (UTC), pas sur celle des semaines.
  v_utc_today    DATE := CURRENT_DATE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  WITH
  -- Les comptes INTERNES, écartés de TOUTE population lue ci-dessous (2026-12-29). Les vues
  -- `eng_*` les excluent déjà ; restent les lectures directes de tables, une par une.
  internal AS MATERIALIZED (
    SELECT i.user_id FROM public.eng_internal_accounts i
  ),
  -- Les vues sont lues UNE fois : la règle des comptes internes les a rendues trop chères pour
  -- être rejouées par élève et par semaine (mesuré : plusieurs secondes sur une base vide).
  activity_days AS MATERIALIZED (
    SELECT d.user_id, d.day FROM public.eng_activity_days d
  ),
  activity_weeks AS MATERIALIZED (
    SELECT DISTINCT d.user_id, date_trunc('week', d.day)::date AS week_start FROM activity_days d
  ),
  -- --- KPI-A : la CURR maison (é26 KPI-4). -------------------------------
  -- Huit semaines TERMINÉES et MESURABLES : une semaine n'a de CURR que si sa
  -- SUIVANTE est elle-même finie. La semaine en cours et la précédente sont donc
  -- hors série — publier « 0 % » sur une semaine encore ouverte serait un faux
  -- chiffre, pas un chiffre prudent.
  weeks AS (
    SELECT generate_series(v_week - INTERVAL '9 weeks', v_week - INTERVAL '2 weeks',
                           INTERVAL '1 week')::date AS week_start
  ),
  curr AS (
    SELECT
      w.week_start,
      (SELECT COUNT(*) FROM activity_weeks a
        WHERE a.week_start = w.week_start)::int AS active,
      (SELECT COUNT(*) FROM activity_weeks a
        WHERE a.week_start = w.week_start
          AND EXISTS (
            SELECT 1 FROM activity_weeks n
             WHERE n.user_id = a.user_id
               AND n.week_start = w.week_start + 7
          ))::int AS returned
    FROM weeks w
  ),
  -- --- KPI-B : rétention par cohorte d'inscription. ----------------------
  -- DÉFINITION ARRÊTÉE ICI (et affichée sur la page) : D-N = « revenu au moins
  -- une fois entre J+1 et J+N après l'inscription ». C'est la lecture par
  -- FENÊTRE, pas par jour exact. Deux raisons : à ce volume, un « exactement le
  -- 30ᵉ jour » ne mesurerait que du bruit ; et la fenêtre est monotone
  -- (D1 ≤ D7 ≤ D30), donc un calcul cassé se voit à l'œil nu.
  -- Le jour de l'inscription lui-même n'entre pas : sinon tout élève qui joue sa
  -- première quête serait « retenu » à J+1, et la courbe dirait 100 %.
  members AS (
    SELECT
      p.id AS user_id,
      (p.created_at AT TIME ZONE 'Africa/Tunis')::date AS signup_day,
      date_trunc('week', (p.created_at AT TIME ZONE 'Africa/Tunis')::date)::date AS cohort_week
    FROM public.profiles p
    WHERE p.role = 'student'
      AND (p.created_at AT TIME ZONE 'Africa/Tunis')::date >= v_week - INTERVAL '8 weeks'
      AND p.id NOT IN (SELECT i.user_id FROM internal i)
  ),
  cohort_flags AS (
    SELECT
      m.cohort_week,
      m.user_id,
      -- Mesurable = la fenêtre est ENTIÈREMENT écoulée. Un compte de la semaine
      -- dernière ne peut pas avoir « raté » son J+30 ; le compter comme perdu
      -- écraserait la cohorte à zéro et ferait paniquer sur une donnée absente.
      (m.signup_day + 1  < v_today) AS d1_measurable,
      (m.signup_day + 7  < v_today) AS d7_measurable,
      (m.signup_day + 30 < v_today) AS d30_measurable,
      EXISTS (SELECT 1 FROM activity_days d
               WHERE d.user_id = m.user_id
                 AND d.day > m.signup_day AND d.day <= m.signup_day + 1)  AS d1_back,
      EXISTS (SELECT 1 FROM activity_days d
               WHERE d.user_id = m.user_id
                 AND d.day > m.signup_day AND d.day <= m.signup_day + 7)  AS d7_back,
      EXISTS (SELECT 1 FROM activity_days d
               WHERE d.user_id = m.user_id
                 AND d.day > m.signup_day AND d.day <= m.signup_day + 30) AS d30_back
    FROM members m
  ),
  cohorts AS (
    SELECT
      c.cohort_week,
      COUNT(*)::int AS size,
      COUNT(*) FILTER (WHERE c.d1_measurable)::int  AS d1_base,
      COUNT(*) FILTER (WHERE c.d7_measurable)::int  AS d7_base,
      COUNT(*) FILTER (WHERE c.d30_measurable)::int AS d30_base,
      COUNT(*) FILTER (WHERE c.d1_measurable  AND c.d1_back)::int  AS d1_back,
      COUNT(*) FILTER (WHERE c.d7_measurable  AND c.d7_back)::int  AS d7_back,
      COUNT(*) FILTER (WHERE c.d30_measurable AND c.d30_back)::int AS d30_back
    FROM cohort_flags c
    GROUP BY c.cohort_week
  ),
  -- --- Activité brute : DAU / WAU / MAU + la courbe des 14 derniers jours. --
  daily AS (
    SELECT
      g.day::date AS day,
      (SELECT COUNT(*) FROM activity_days d WHERE d.day = g.day::date)::int AS actives
    FROM generate_series(v_today - 13, v_today, INTERVAL '1 day') g(day)
  ),
  -- --- KPI-C : la série, telle qu'elle est VRAIMENT. ---------------------
  -- `profiles.current_streak` n'est réécrit que par `award_xp` : un élève parti
  -- depuis dix jours porte encore « 12 ». Lire la colonne brute publierait donc
  -- des séries de fantômes. La série EFFECTIVE vaut la colonne tant que
  -- `last_active_date` est aujourd'hui ou hier (la journée n'est pas finie),
  -- et zéro sinon. Même règle que la bannière de rachat (lot 3).
  streaks AS (
    SELECT
      CASE
        WHEN p.last_active_date IS NULL THEN 0
        WHEN p.last_active_date >= v_utc_today - 1 THEN p.current_streak
        ELSE 0
      END AS effective_streak,
      EXISTS (
        SELECT 1 FROM activity_days d
         WHERE d.user_id = p.id AND d.day > v_today - 7
      ) AS active_7d
    FROM public.profiles p
    WHERE p.role = 'student'
      AND p.id NOT IN (SELECT i.user_id FROM internal i)
  ),
  -- --- KPI-D : le consentement push, ses deux sens. ----------------------
  push AS (
    SELECT
      (SELECT COUNT(DISTINCT s.user_id) FROM public.push_subscriptions s
        WHERE s.user_id NOT IN (SELECT i.user_id FROM internal i))::int AS optin_students,
      (SELECT COUNT(*) FROM public.push_subscriptions s
        WHERE s.user_id NOT IN (SELECT i.user_id FROM internal i))::int AS subscriptions,
      (SELECT COUNT(DISTINCT e.user_id) FROM public.push_consent_events e
        WHERE e.action = 'optin'  AND e.occurred_at >= now() - INTERVAL '30 days'
          AND e.user_id NOT IN (SELECT i.user_id FROM internal i))::int AS optin_30d,
      (SELECT COUNT(DISTINCT e.user_id) FROM public.push_consent_events e
        WHERE e.action = 'optout' AND e.occurred_at >= now() - INTERVAL '30 days'
          AND e.user_id NOT IN (SELECT i.user_id FROM internal i))::int AS optout_30d
  ),
  -- --- KPI-E : LA MÉTRIQUE DE GARDE (R-1). -------------------------------
  -- Précision et progression, publiées à côté de l'engagement. Si l'engagement
  -- monte et que ces deux-là baissent, l'étude a échoué — et ça se lit sur le
  -- même écran, pas dans un rapport séparé qu'on ne relit jamais.
  active_30d AS (
    SELECT DISTINCT d.user_id FROM activity_days d
     WHERE d.day > v_today - 30
  ),
  accuracy AS (
    SELECT
      AVG(a.score_pct)::numeric(6, 2)                                        AS avg_pct,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY a.score_pct)::numeric(6, 2) AS p50_pct,
      COUNT(*)::int                                                          AS attempts
    FROM public.attempts a
    WHERE a.completed_at >= now() - INTERVAL '30 days'
      AND a.variant = 'classic'
      AND a.user_id NOT IN (SELECT i.user_id FROM internal i)
  ),
  -- Chapitre COMPLÉTÉ : la définition canonique de `get_user_parcours_progress`
  -- (é22 R-15/R-16), rejouée en ensemble au lieu d'être rescopée sur un élève.
  -- On part des chapitres RÉELLEMENT touchés : un chapitre publié porte au moins
  -- une mission obligatoire, donc sans tentative il ne peut pas être complété —
  -- cadrage qui évite le produit cartésien élèves × catalogue.
  touched AS (
    SELECT DISTINCT a.user_id, e.chapter_id
    FROM public.attempts a
    JOIN public.exercises e ON e.id = a.exercise_id
    JOIN active_30d ac ON ac.user_id = a.user_id
    WHERE e.chapter_id IS NOT NULL
  ),
  chapter_gate AS (
    SELECT
      t.user_id,
      t.chapter_id
    FROM touched t
    WHERE EXISTS (
      SELECT 1 FROM public.exercises e
       WHERE e.chapter_id = t.chapter_id
         AND e.source = 'admin' AND e.mode IS DISTINCT FROM 'quiz'
    )
  ),
  -- ⭐ ÉTUDE 34 — MÊME DÉFINITION, AUTRE SOURCE : le chapitre maîtrisé se LIT au
  -- grand livre au lieu d'être recalculé. « Maîtrisé » reste « toutes les
  -- missions de catalogue réussies + le quiz » (Q-2 a maintenu la barre), donc
  -- KPI-E garde sa définition ET sa série. Ce qui change est que le chiffre ne
  -- peut plus BAISSER quand une campagne ajoute du contenu : avant, publier une
  -- mission retirait des chapitres à des élèves qui n'avaient rien fait de mal,
  -- et la série mentait sans que personne puisse le voir.
  chapters_done AS (
    SELECT s.user_id, COUNT(*)::int AS chapters
    FROM public.user_chapter_stars s
    JOIN active_30d ac ON ac.user_id = s.user_id
    WHERE s.star = 4
    GROUP BY s.user_id
  ),
  -- La DISTRIBUTION des étoiles sur les chapitres réellement joués par un actif
  -- (R-18). C'est elle qui empêche de lire « 0,3 chapitre par actif » comme
  -- « ils ne font rien » : un parc entier à ★★★☆ produit ce ratio-là.
  stars_dist AS (
    SELECT
      COALESCE((SELECT MAX(s.star) FROM public.user_chapter_stars s
                 WHERE s.user_id = g.user_id AND s.chapter_id = g.chapter_id), 0)::int AS star
    FROM chapter_gate g
    JOIN active_30d ac ON ac.user_id = g.user_id
  ),
  -- Les sceaux détenus par un actif — la reconnaissance de MATIÈRE, pas de chapitre.
  seals_held AS (
    SELECT COUNT(*)::int AS seals
    FROM public.user_subject_seals sl
    JOIN active_30d ac ON ac.user_id = sl.user_id
  ),
  -- ⭐ « ÉTOILES PRÉSERVÉES » : les couples (élève, chapitre) dont le grand livre
  -- est AU-DESSUS du calcul vivant — c'est-à-dire exactement ceux à qui
  -- l'ancienne règle aurait repris quelque chose. La promesse de l'étude en un
  -- chiffre : tant qu'il est nul, aucune campagne n'a encore fait reculer
  -- personne ; dès qu'il monte, il dit combien de régressions ont été évitées.
  --
  -- ⚠️ Non borné aux actifs 30 j, à dessein : un élève parti garde ses étoiles, et
  -- un compteur de promesse qui baisse quand un élève s'éloigne ne mesurerait
  -- plus la promesse. Un appel de `chapter_star_live` par couple, pas par étoile
  -- (l'agrégat précède le filtre) — requête de console admin, pas chemin chaud.
  stars_preserved AS (
    SELECT COUNT(*)::int AS pairs
    FROM (
      SELECT s.user_id, s.chapter_id, MAX(s.star)::int AS star
      FROM public.user_chapter_stars s
      WHERE s.user_id NOT IN (SELECT i.user_id FROM internal i)
      GROUP BY s.user_id, s.chapter_id
    ) g
    WHERE g.star > public.chapter_star_live(g.user_id, g.chapter_id)
  )
  SELECT jsonb_build_object(
    'curr', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'week_start', c.week_start,
        'active',     c.active,
        'returned',   c.returned,
        'curr_pct',   CASE WHEN c.active > 0
                        THEN ROUND(100.0 * c.returned / c.active, 1)
                        ELSE NULL END
      ) ORDER BY c.week_start), '[]'::jsonb)
      FROM curr c
    ),
    'cohorts', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'cohort_week', k.cohort_week,
        'size',        k.size,
        'd1_base',     k.d1_base,  'd1_back',  k.d1_back,
        'd7_base',     k.d7_base,  'd7_back',  k.d7_back,
        'd30_base',    k.d30_base, 'd30_back', k.d30_back,
        -- NULL, pas 0, quand la fenêtre n'est pas écoulée : « pas encore
        -- mesurable » et « personne n'est revenu » ne se ressemblent pas.
        'd1_pct',  CASE WHEN k.d1_base  > 0 THEN ROUND(100.0 * k.d1_back  / k.d1_base,  1) END,
        'd7_pct',  CASE WHEN k.d7_base  > 0 THEN ROUND(100.0 * k.d7_back  / k.d7_base,  1) END,
        'd30_pct', CASE WHEN k.d30_base > 0 THEN ROUND(100.0 * k.d30_back / k.d30_base, 1) END
      ) ORDER BY k.cohort_week), '[]'::jsonb)
      FROM cohorts k
    ),
    'activity', jsonb_build_object(
      'dau', (SELECT COUNT(*) FROM activity_days d WHERE d.day = v_today),
      'wau', (SELECT COUNT(DISTINCT d.user_id) FROM activity_days d
               WHERE d.day > v_today - 7),
      'mau', (SELECT COUNT(*) FROM active_30d),
      'daily', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', d.day, 'actives', d.actives)
                                          ORDER BY d.day), '[]'::jsonb) FROM daily d)
    ),
    'streaks', jsonb_build_object(
      'students',   (SELECT COUNT(*) FROM streaks),
      'b0',         (SELECT COUNT(*) FROM streaks WHERE effective_streak = 0),
      'b1_6',       (SELECT COUNT(*) FROM streaks WHERE effective_streak BETWEEN 1 AND 6),
      'b7_29',      (SELECT COUNT(*) FROM streaks WHERE effective_streak BETWEEN 7 AND 29),
      'b30_plus',   (SELECT COUNT(*) FROM streaks WHERE effective_streak >= 30),
      -- KPI-C : la part des ACTIFS HEBDO qui tiennent une série de 7 jours ou plus.
      'weekly_active',       (SELECT COUNT(*) FROM streaks WHERE active_7d),
      'weekly_active_7plus', (SELECT COUNT(*) FROM streaks WHERE active_7d AND effective_streak >= 7)
    ),
    'push', (
      SELECT jsonb_build_object(
        'optin_students', p.optin_students,
        'subscriptions',  p.subscriptions,
        'optin_30d',      p.optin_30d,
        'optout_30d',     p.optout_30d,
        'students_total', (SELECT COUNT(*) FROM public.profiles p
                            WHERE p.role = 'student'
                              AND p.id NOT IN (SELECT i.user_id FROM internal i)),
        -- Taux d'opt-out mensuel = coupures / base exposée (abonnés encore là +
        -- ceux qui viennent de partir). Garde-fou R-4 : < 5 %.
        'optout_pct', CASE
          WHEN (p.optin_students + p.optout_30d) > 0
            THEN ROUND(100.0 * p.optout_30d / (p.optin_students + p.optout_30d), 1)
          ELSE NULL END
      ) FROM push p
    ),
    'learning', jsonb_build_object(
      'active_30d',          (SELECT COUNT(*) FROM active_30d),
      'accuracy_avg_pct',    (SELECT avg_pct  FROM accuracy),
      'accuracy_p50_pct',    (SELECT p50_pct  FROM accuracy),
      'attempts_30d',        (SELECT attempts FROM accuracy),
      'chapters_completed',  (SELECT COALESCE(SUM(chapters), 0) FROM chapters_done),
      'chapters_per_active', CASE
        WHEN (SELECT COUNT(*) FROM active_30d) > 0
          THEN ROUND((SELECT COALESCE(SUM(chapters), 0) FROM chapters_done)::numeric
                     / (SELECT COUNT(*) FROM active_30d), 2)
        ELSE NULL END,
      -- Étude 34 R-18 — ce qui entoure le ratio, et sans quoi il se lit de travers.
      'stars_distribution', jsonb_build_object(
        's0', (SELECT COUNT(*) FROM stars_dist WHERE star = 0),
        's1', (SELECT COUNT(*) FROM stars_dist WHERE star = 1),
        's2', (SELECT COUNT(*) FROM stars_dist WHERE star = 2),
        's3', (SELECT COUNT(*) FROM stars_dist WHERE star = 3),
        's4', (SELECT COUNT(*) FROM stars_dist WHERE star = 4)
      ),
      -- Le CHIFFRE DE CONTRÔLE de Q-2 : si la médiane stagne pendant que la
      -- pratique monte, c'est que l'élite est hors de portée du plus grand
      -- nombre, et la hauteur de barre se rouvre par amendement de l'étude.
      -- Continue (`percentile_cont`), pas discrète : une médiane qui ne peut
      -- valoir que 2 ou 3 ne montre aucune tendance entre les deux.
      'stars_median', (
        SELECT ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY star)::numeric, 1)
        FROM stars_dist
      ),
      'seals_total', (SELECT seals FROM seals_held),
      'seals_per_active', CASE
        WHEN (SELECT COUNT(*) FROM active_30d) > 0
          THEN ROUND((SELECT seals FROM seals_held)::numeric
                     / (SELECT COUNT(*) FROM active_30d), 2)
        ELSE NULL END,
      'stars_preserved', (SELECT pairs FROM stars_preserved)
    ),
    'notes', jsonb_build_object(
      'generated_at',    now(),
      'week_timezone',   'Africa/Tunis',
      'streak_clock',    'UTC (award_xp)',
      'retention_rule',  'window',
      'activity_rule',   'attempts + learning_pulses hors browse',
      -- Combien de comptes sont écartés : la règle est déduite, donc son effet se VOIT. Un
      -- nombre qui tombe à 1 ou qui s'envole dit qu'elle ne reconnaît plus les bons.
      'internal_excluded', (SELECT COUNT(*) FROM internal),
      'current_week',    v_week,
      -- R-18 : la note voyage AVEC le chiffre. Une console qui change de source
      -- sans le dire fabrique une rupture de série que personne ne saura dater.
      'chapters_source', '2026-09-14 (étude 34) : chapters_completed garde sa définition (toutes les missions de catalogue + le quiz) et change de SOURCE — il se lit au grand livre user_chapter_stars au lieu d''être recalculé. Série continue ; le chiffre ne peut plus baisser quand du contenu arrive.'
    )
  ) INTO v_out;

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_engagement_overview() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_engagement_overview() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_return_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_out   JSONB;
  v_today DATE := (now() AT TIME ZONE 'Africa/Tunis')::date;
  v_week  DATE := public.app_current_week_start();
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  WITH
  -- Les comptes INTERNES, écartés de TOUTE population lue ci-dessous (2026-12-29). Les vues
  -- `eng_*` les excluent déjà ; restent les lectures directes de tables, une par une.
  internal AS MATERIALIZED (
    SELECT i.user_id FROM public.eng_internal_accounts i
  ),
  -- Les vues sont lues UNE fois : la règle des comptes internes les a rendues trop chères pour
  -- être rejouées par élève et par semaine (mesuré : plusieurs secondes sur une base vide).
  activity_days AS MATERIALIZED (
    SELECT d.user_id, d.day FROM public.eng_activity_days d
  ),
  -- Huit lundis, du plus ancien à la semaine en cours. La série est GÉNÉRÉE :
  -- une semaine sans inscription existe quand même, avec des zéros.
  weeks AS (
    SELECT generate_series(v_week - 49, v_week, INTERVAL '1 week')::date AS week
  ),
  members AS (
    SELECT
      p.id AS user_id,
      (p.created_at AT TIME ZONE 'Africa/Tunis')::date AS signup_day,
      date_trunc('week', (p.created_at AT TIME ZONE 'Africa/Tunis')::date)::date AS week,
      (u.email_confirmed_at IS NOT NULL) AS confirmed
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.role = 'student'
      AND (p.created_at AT TIME ZONE 'Africa/Tunis')::date >= v_week - 49
      AND p.id NOT IN (SELECT i.user_id FROM internal i)
  ),
  flags AS (
    SELECT
      m.week,
      m.confirmed,
      -- Mesurable = J+7 est derrière nous. Même borne que KPI-B (`d7_measurable`).
      (m.signup_day + 7 < v_today) AS measurable,
      EXISTS (SELECT 1 FROM activity_days d
               WHERE d.user_id = m.user_id
                 AND d.day >= m.signup_day AND d.day <= m.signup_day + 7) AS played_7d,
      EXISTS (SELECT 1 FROM activity_days d
               WHERE d.user_id = m.user_id
                 AND d.day > m.signup_day AND d.day <= m.signup_day + 7) AS back_7d
    FROM members m
  ),
  cohorts AS (
    SELECT
      w.week,
      COUNT(f.week)::int                                        AS signups,
      COUNT(*) FILTER (WHERE f.confirmed)::int                  AS confirmed,
      COUNT(*) FILTER (WHERE f.measurable AND f.played_7d)::int AS played_7d,
      COUNT(*) FILTER (WHERE f.measurable)::int                 AS played_7d_base,
      COUNT(*) FILTER (WHERE f.measurable AND f.back_7d)::int   AS back_7d,
      COUNT(*) FILTER (WHERE f.measurable)::int                 AS back_7d_base
    FROM weeks w
    LEFT JOIN flags f ON f.week = w.week
    GROUP BY w.week
  ),
  students AS (
    SELECT p.id AS user_id FROM public.profiles p
    WHERE p.role = 'student'
      AND p.id NOT IN (SELECT i.user_id FROM internal i)
  ),
  -- Un parent « lié » a au moins un lien ACTIF ; il se compte une fois, quel que
  -- soit le nombre d'enfants suivis.
  parents AS (
    SELECT DISTINCT l.parent_user_id AS user_id
    FROM public.parent_student_links l
    WHERE l.is_active = true
      AND l.parent_user_id NOT IN (SELECT i.user_id FROM internal i)
      AND l.student_user_id NOT IN (SELECT i.user_id FROM internal i)
  )
  SELECT jsonb_build_object(
    'cohorts', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'week',           c.week,
        'signups',        c.signups,
        'confirmed',      c.confirmed,
        'played_7d',      c.played_7d,
        'played_7d_base', c.played_7d_base,
        'back_7d',        c.back_7d,
        'back_7d_base',   c.back_7d_base
      ) ORDER BY c.week), '[]'::jsonb)
      FROM cohorts c
    ),
    -- Le dénominateur de « jamais joué » : sans lui, « 36 » ne se lit pas.
    'students', (SELECT COUNT(*) FROM students),
    'never_played', (
      SELECT COUNT(*) FROM students s
       WHERE NOT EXISTS (SELECT 1 FROM activity_days d WHERE d.user_id = s.user_id)
    ),
    'push', jsonb_build_object(
      'students_active_30d', (
        SELECT COUNT(DISTINCT d.user_id) FROM activity_days d
         WHERE d.day > v_today - 30
      ),
      'students_reachable', (
        SELECT COUNT(*) FROM students s
         WHERE EXISTS (SELECT 1 FROM public.push_subscriptions ps WHERE ps.user_id = s.user_id)
      ),
      'parents_linked', (SELECT COUNT(*) FROM parents),
      'parents_reachable', (
        SELECT COUNT(*) FROM parents pa
         WHERE EXISTS (SELECT 1 FROM public.push_subscriptions ps WHERE ps.user_id = pa.user_id)
      )
    ),
    'generated_at', now()
  )
  INTO v_out;

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_return_overview() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_return_overview() TO authenticated;
