-- =========================================================
-- Les comptes INTERNES ne pèsent sur aucun chiffre d'engagement (20261229140000).
-- ---------------------------------------------------------
-- Ce que ce fichier tient :
--   1. LA RÈGLE. Admin, ou e-mail portant le nom de famille d'un admin — et rien de plus :
--      ni son prénom, ni le nom de domaine, ni un nom qu'il porte sans l'avoir dans son adresse.
--   2. ⭐ L'ÉTANCHÉITÉ. On photographie les deux mesures, on inscrit des comptes internes et on
--      les fait vivre dans TOUT ce qu'elles lisent (tentatives, pouls, étoiles, sceaux, push, consentement,
--      lien parental), on reprend la photo : elle doit être IDENTIQUE. Une lecture ajoutée
--      demain sans le filtre fait échouer ce test sans qu'on ait à le modifier.
--   3. LE TÉMOIN. La même activité chez un élève ordinaire, elle, change les deux photos :
--      sans lui, une mesure qui ne lirait plus rien passerait pour étanche.
--
-- ⚠️ AUCUNE DATE EN DUR : tout est relatif à `app_current_week_start()` et à `now()`.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(15);

INSERT INTO public.themes (id, name_fr, icon, color_token, has_grades)
VALUES ('int-theme', 'Interne', 'Brain', 'subject-math', false);
INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, theme_id, content_language)
VALUES ('int-subj', 'INT Maths', 'Esprit', 'subject-math', 'Brain', 'int-theme', 'fr');
INSERT INTO public.chapters (id, subject_id, title, summary, lesson_content)
VALUES ('f6000000-0000-4000-8000-0000000000c1'::uuid, 'int-subj', 'INT Chapitre', 'Résumé', '## Leçon');
INSERT INTO public.exercises (id, chapter_id, subject_id, title, difficulty, mode, source)
VALUES ('f6000000-0000-4000-8000-0000000000e1'::uuid,
        'f6000000-0000-4000-8000-0000000000c1'::uuid, 'int-subj', 'INT Ex', 1, 'practice', 'admin');

-- Un compte du décor, inscrit il y a trois semaines : sa fenêtre de sept jours est écoulée,
-- il pèse donc sur les cohortes dès sa création.
CREATE FUNCTION pg_temp.inscrire(p_n text, p_email text, p_role text, p_meta jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_id uuid := ('f6000000-0000-4000-8000-0000000000' || p_n)::uuid;
BEGIN
  INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                          created_at, updated_at, aud, role, instance_id)
  VALUES (v_id, p_email, 'x', now(), p_meta, now(), now(), 'authenticated', 'authenticated',
          '00000000-0000-0000-0000-000000000000'::uuid);
  UPDATE public.profiles
     SET role = p_role,
         created_at = ((public.app_current_week_start() - 21 + TIME '09:00') AT TIME ZONE 'Africa/Tunis')
   WHERE id = v_id;
END $$;

CREATE FUNCTION pg_temp.photo() RETURNS jsonb LANGUAGE sql AS $$
  -- Le nombre d'écartés est le seul chiffre qui DOIT bouger : il a son propre test.
  SELECT jsonb_build_object('console', public.admin_engagement_overview() #- '{notes,internal_excluded}',
                            'retour',  public.admin_return_overview())
$$;

-- L'admin s'appelle « Karim Zorbane » et écrit depuis zorbane.k@ : « zorbane » est retenu.
SELECT pg_temp.inscrire('01', 'Zorbane.K@test.local', 'admin',   '{"full_name":"Karim Zorbane"}');
SELECT pg_temp.inscrire('04', 'karim.autre@test.local', 'student', '{}');                       -- même PRÉNOM
SELECT pg_temp.inscrire('05', 'eleve@zorbane.local', 'student', '{}');                          -- même DOMAINE
SELECT pg_temp.inscrire('06', 'eleve6@test.local', 'student', '{"full_name":"Sami Zorbane"}');  -- nom hors de l'e-mail
SELECT pg_temp.inscrire('07', 'parent7@test.local', 'parent', '{}');

SET LOCAL request.jwt.claims = '{"sub":"f6000000-0000-4000-8000-000000000001","role":"authenticated"}';
-- ⭐ La photo de référence précède l'INSCRIPTION des proches : s'inscrire est déjà peser.
CREATE TEMP TABLE photos AS SELECT 'avant'::text AS quand, pg_temp.photo() AS p;

SELECT pg_temp.inscrire('02', 'petit.zorbane+quiz@test.local', 'student', '{}');  -- proche, élève
SELECT pg_temp.inscrire('03', 'maman-ZORBANE@test.local', 'parent', '{}');        -- proche, parent

-- =========================================================
-- 1. La règle.
-- =========================================================
SELECT ok(
  NOT has_table_privilege('anon', 'public.eng_internal_accounts', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.eng_internal_accounts', 'SELECT'),
  '⭐ la liste des comptes internes est fermée aux clients — elle se déduit des e-mails'
);

SELECT set_eq(
  $$ SELECT user_id FROM public.eng_internal_accounts WHERE user_id::text LIKE 'f6000000-%' $$,
  ARRAY['f6000000-0000-4000-8000-000000000001',
        'f6000000-0000-4000-8000-000000000002',
        'f6000000-0000-4000-8000-000000000003']::uuid[],
  '⭐ internes : l''admin et les deux adresses à son nom — ni son prénom, ni le domaine, ni un homonyme sans l''adresse'
);

SELECT is(
  (SELECT COUNT(*) FROM public.eng_internal_accounts),
  (SELECT COUNT(DISTINCT user_id) FROM public.eng_internal_accounts),
  'un compte n''est écarté qu''une fois, même admin ET porteur du nom'
);

-- Un admin sans nom complet n'emporte personne : la règle se tait, elle n'invente pas.
SAVEPOINT sans_nom;
UPDATE auth.users SET raw_user_meta_data = '{}'::jsonb WHERE id = 'f6000000-0000-4000-8000-000000000001'::uuid;
SELECT set_eq(
  $$ SELECT user_id FROM public.eng_internal_accounts WHERE user_id::text LIKE 'f6000000-%' $$,
  ARRAY['f6000000-0000-4000-8000-000000000001']::uuid[],
  'sans nom complet, seul l''admin lui-même est interne'
);
ROLLBACK TO SAVEPOINT sans_nom;

-- =========================================================
-- 2. ⭐ L'étanchéité : tout ce que les mesures lisent, rempli par des comptes internes.
-- =========================================================
CREATE FUNCTION pg_temp.vivre(p_eleve uuid, p_parent uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_lundi date := public.app_current_week_start();
  v_jour  date;
BEGIN
  -- Actif trois semaines de suite, et aujourd'hui.
  FOREACH v_jour IN ARRAY ARRAY[v_lundi - 21, v_lundi - 14, v_lundi - 7,
                                (now() AT TIME ZONE 'Africa/Tunis')::date] LOOP
    INSERT INTO public.attempts (user_id, exercise_id, subject_id, correct_count, total_count, score_pct,
                                 duration_seconds, xp_earned, variant, completed_at)
    VALUES (p_eleve, 'f6000000-0000-4000-8000-0000000000e1'::uuid, 'int-subj', 1, 10, 10, 60, 0, 'classic',
            LEAST((v_jour + TIME '12:00') AT TIME ZONE 'Africa/Tunis', now()));
    INSERT INTO public.learning_pulses (user_id, surface, active_seconds, occurred_at)
    VALUES (p_eleve, 'lesson', 120, LEAST((v_jour + TIME '12:00') AT TIME ZONE 'Africa/Tunis', now()));
  END LOOP;
  UPDATE public.profiles SET current_streak = 40, last_active_date = CURRENT_DATE WHERE id = p_eleve;
  INSERT INTO public.user_chapter_stars (user_id, chapter_id, star, missions_at_reach)
  SELECT p_eleve, 'f6000000-0000-4000-8000-0000000000c1'::uuid, s, 1 FROM generate_series(1, 4) s
  ON CONFLICT DO NOTHING;
  INSERT INTO public.user_subject_seals (user_id, subject_id, star, chapters_at_reach)
  VALUES (p_eleve, 'int-subj', 4, 1) ON CONFLICT DO NOTHING;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
  VALUES (p_eleve, 'https://push.test/' || p_eleve, 'k', 'a'),
         (p_parent, 'https://push.test/' || p_parent, 'k', 'a');
  INSERT INTO public.push_consent_events (user_id, action) VALUES (p_eleve, 'optin'), (p_eleve, 'optout');
  INSERT INTO public.parent_student_links (parent_user_id, student_user_id, is_active)
  VALUES (p_parent, p_eleve, true);
END $$;

SELECT pg_temp.vivre('f6000000-0000-4000-8000-000000000002'::uuid,
                     'f6000000-0000-4000-8000-000000000003'::uuid);
INSERT INTO photos SELECT 'internes', pg_temp.photo();

SELECT is(
  (SELECT p->'console' FROM photos WHERE quand = 'internes'),
  (SELECT p->'console' FROM photos WHERE quand = 'avant'),
  '⭐ une famille interne très active ne change RIEN à la console d''engagement'
);

SELECT is(
  (SELECT p->'retour' FROM photos WHERE quand = 'internes'),
  (SELECT p->'retour' FROM photos WHERE quand = 'avant'),
  '⭐ ni à la mesure du retour'
);

SELECT is(
  (public.admin_engagement_overview()->'notes'->>'internal_excluded')::int,
  (SELECT COUNT(*)::int FROM public.eng_internal_accounts),
  'le nombre de comptes écartés voyage avec les chiffres'
);

-- Un lien dont UN SEUL bout est interne n'est pas une famille à compter, dans les deux sens.
INSERT INTO public.parent_student_links (parent_user_id, student_user_id, is_active)
VALUES ('f6000000-0000-4000-8000-000000000007'::uuid, 'f6000000-0000-4000-8000-000000000002'::uuid, true),
       ('f6000000-0000-4000-8000-000000000003'::uuid, 'f6000000-0000-4000-8000-000000000005'::uuid, true);
SELECT is(
  public.admin_return_overview()->'push',
  (SELECT p->'retour'->'push' FROM photos WHERE quand = 'avant'),
  'un lien dont un seul bout est interne ne compte ni le parent, ni son push'
);

-- =========================================================
-- 3. Le témoin : la même vie, chez un élève ordinaire, se voit partout.
-- =========================================================
SELECT pg_temp.vivre('f6000000-0000-4000-8000-000000000004'::uuid,
                     'f6000000-0000-4000-8000-000000000007'::uuid);
INSERT INTO photos SELECT 'temoin', pg_temp.photo();

SELECT is(
  (SELECT (p->'console'->'learning'->>'attempts_30d')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'console'->'learning'->>'attempts_30d')::int FROM photos WHERE quand = 'avant'),
  4, 'témoin : quatre tentatives de plus'
);
SELECT is(
  (SELECT (p->'console'->'activity'->>'mau')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'console'->'activity'->>'mau')::int FROM photos WHERE quand = 'avant'),
  1, 'témoin : un actif de plus sur trente jours'
);
SELECT is(
  (SELECT (p->'console'->'push'->>'subscriptions')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'console'->'push'->>'subscriptions')::int FROM photos WHERE quand = 'avant'),
  2, 'témoin : deux abonnements push de plus'
);
SELECT is(
  (SELECT (p->'console'->'push'->>'optout_30d')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'console'->'push'->>'optout_30d')::int FROM photos WHERE quand = 'avant'),
  1, 'témoin : une coupure push de plus'
);
SELECT is(
  (SELECT (p->'console'->'streaks'->>'b30_plus')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'console'->'streaks'->>'b30_plus')::int FROM photos WHERE quand = 'avant'),
  1, 'témoin : une longue série de plus'
);
SELECT is(
  (SELECT (p->'retour'->>'never_played')::int FROM photos WHERE quand = 'avant')
  - (SELECT (p->'retour'->>'never_played')::int FROM photos WHERE quand = 'temoin'),
  1, 'témoin : un « jamais joué » de moins'
);
SELECT is(
  (SELECT (p->'retour'->'push'->>'parents_linked')::int FROM photos WHERE quand = 'temoin')
  - (SELECT (p->'retour'->'push'->>'parents_linked')::int FROM photos WHERE quand = 'avant'),
  1, 'témoin : un parent relié de plus'
);

SELECT * FROM finish();
ROLLBACK;
