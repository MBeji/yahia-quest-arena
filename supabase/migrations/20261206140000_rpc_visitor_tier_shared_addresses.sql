-- =========================================================
-- Palier par visiteur : 60 par minute et par adresse
-- (stabilisation 2026-12, S3 — docs/stabilisation-2026-12/securite-base.md)
-- ---------------------------------------------------------
-- Une « adresse » n'est pas toujours une personne : les opérateurs mobiles mettent des
-- centaines d'abonnés derrière une même IP (CGNAT), une classe ou une famille partage une
-- box. Une correction = un appel par exercice ; 60/min (au lieu de 30) laisse de la marge à
-- un usage partagé réel. La valeur reste en données (`anon_visitor_max`), réglable par une
-- ligne. ADDITIVE : un défaut de colonne et deux lignes d'une table froide.
-- =========================================================

ALTER TABLE public.rpc_rate_limit_policies ALTER COLUMN anon_visitor_max SET DEFAULT 60;
UPDATE public.rpc_rate_limit_policies SET anon_visitor_max = 60
 WHERE scope IN ('check_answers', 'score_quiz') AND anon_visitor_max < 60;
