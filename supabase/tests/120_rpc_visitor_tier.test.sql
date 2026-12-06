-- =========================================================
-- Borne durable : le palier PAR VISITEUR — stabilisation 2026-12, S3
-- (migrations 20261206110000_rpc_rate_limit_visitor_tier.sql, 20261206130000 ;
--  docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
--   ⭐ notre serveur (clé service + x-nn-visitor-ip) est compté PAR VISITEUR ;
--   ⭐ un visiteur plein ne gêne pas un autre visiteur ;
--   ⭐ le plafond global anonyme tient aussi sur ce chemin ;
--   ⭐ la clé service SANS l'en-tête reste non bornée (cron, scripts) ;
--   ⭐ un anonyme qui pose lui-même l'en-tête n'en tire rien : il reste au palier source.
-- Espace de noms des fixtures : préfixe `f120…`.
-- =========================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(10);

INSERT INTO public.subjects (id, name_fr, attribute, color_token, icon, theme_id)
VALUES ('f120-subj', 'Visiteur', 'Esprit', 'subject-math', 'Brain', 'ecole-tn');
INSERT INTO public.chapters (id, subject_id, title)
VALUES ('f1200000-0000-4000-8000-0000000000c1', 'f120-subj', 'Chapitre');
INSERT INTO public.exercises (id, chapter_id, subject_id, title, source, mode)
VALUES ('f1200000-0000-4000-8000-0000000000e1',
        'f1200000-0000-4000-8000-0000000000c1', 'f120-subj', 'Mission', 'admin', 'practice');
INSERT INTO public.questions (id, exercise_id, prompt, options, correct_option)
VALUES ('f1200000-0000-4000-8000-0000000000f1', 'f1200000-0000-4000-8000-0000000000e1',
        'Q', '[{"id":"a"},{"id":"b"}]'::jsonb, 'a');

DELETE FROM public.rate_limit_events;
UPDATE public.rpc_rate_limit_policies
   SET anon_visitor_max = 2, anon_source_max = 3, anon_global_max = 5, window_seconds = 60
 WHERE scope = 'check_answers';

CREATE FUNCTION pg_temp.check_once() RETURNS INT LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.check_answers(
    'f1200000-0000-4000-8000-0000000000e1',
    '[{"questionId":"f1200000-0000-4000-8000-0000000000f1","choice":"b"}]'::jsonb);
$$;

SELECT has_column('public', 'rpc_rate_limit_policies', 'anon_visitor_max',
  'le plafond par visiteur est une donnée réglable');
SELECT ok(
  has_function_privilege('service_role', 'public.check_answers(uuid,jsonb)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.score_quiz(uuid,jsonb)', 'EXECUTE'),
  '⭐ la clé service exécute les deux RPC, quels que soient les privilèges par défaut du projet'
);

-- Notre serveur, pour le visiteur 1.
SET LOCAL ROLE service_role;
SET LOCAL "request.jwt.claims" = '{"role":"service_role"}';
SET LOCAL "request.headers" = '{"x-nn-visitor-ip":"203.0.113.11"}';
SELECT is(pg_temp.check_once() + pg_temp.check_once(), 2,
  'visiteur 1 : deux corrections servies');
SELECT throws_ok('SELECT pg_temp.check_once()', 'PT429', 'RATE_LIMITED',
  '⭐ visiteur 1 : la troisième est refusée (palier visiteur)');

-- Un autre visiteur, même serveur.
SET LOCAL "request.headers" = '{"x-nn-visitor-ip":"203.0.113.12"}';
SELECT is(pg_temp.check_once(), 1, '⭐ visiteur 2 n''est pas touché par le seau du visiteur 1');

-- Le global : 3 appels comptés (2 + 1) ; deux de plus le remplissent.
SET LOCAL "request.headers" = '{"x-nn-visitor-ip":"203.0.113.13"}';
SELECT is(pg_temp.check_once() + pg_temp.check_once(), 2, 'visiteur 3 : deux corrections');
SET LOCAL "request.headers" = '{"x-nn-visitor-ip":"203.0.113.14"}';
SELECT throws_ok('SELECT pg_temp.check_once()', 'PT429', 'RATE_LIMITED',
  '⭐ plafond global atteint : même un visiteur neuf est refusé');

-- Sans l'en-tête, la clé service n'est pas un visiteur.
SET LOCAL "request.headers" = '';
SELECT lives_ok(
  $$SELECT public.enforce_rpc_rate_limit('check_answers') FROM generate_series(1, 8)$$,
  'clé service sans en-tête visiteur : jamais limitée'
);

-- Un anonyme qui pose l'en-tête lui-même : compté au palier source, pas au visiteur.
RESET ROLE;
DELETE FROM public.rate_limit_events;
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" = '';
SET LOCAL "request.headers" = '{"x-nn-visitor-ip":"203.0.113.99","cf-connecting-ip":"198.51.100.5"}';
SELECT is(pg_temp.check_once(), 1, 'un anonyme qui forge l''en-tête est corrigé...');
RESET ROLE;
SELECT is(
  (SELECT string_agg(split_part(scope_key, ':', 3), ',' ORDER BY scope_key)
     FROM public.rate_limit_events),
  'anon,ip',
  '⭐ ... mais compté au palier source et au global, jamais à un seau visiteur'
);

SELECT * FROM finish();
ROLLBACK;
