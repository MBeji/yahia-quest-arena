-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — NOMS DE NIVEAUX SEMÉS, SELON LE GLOSSAIRE.
-- ---------------------------------------------------------
-- Les noms de parcours et de classes sont des données de référence, pas des clés de
-- catalogue : les gardes de typographie ne les voient pas. Constats S5b/S5c/S4c
-- (`docs/stabilisation-2026-12/langue-interface.md` §6.4.10) :
--   * FR : « 1ère », « 8ème » (le glossaire écrit « 1re », « 8e ») ; le parcours IB
--     porte un nom ANGLAIS en français ;
--   * EN : calques « 1st year of basic education », « 6th-grade national exam prep »
--     (le glossaire dit « Year 1 », « Year 6 exam », jamais « grade ») ;
--   * AR : « البكالوريا » (le glossaire dit « الباكالوريا ») ; « مناظرة السادسة أساسي »
--     (le glossaire dit « مناظرة السنة السادسة »).
--
-- Données seulement : `UPDATE … WHERE id = …`, idempotente, sans verrou long (≈ 70
-- lignes de deux petites tables de référence). Aucun identifiant, slug ni code ne change ;
-- aucun code ne compare ces libellés (vérifié : seuls des commentaires et des fixtures
-- de test les citent).
-- =========================================================

-- ---- 1. parcours : les trois langues ------------------------------------------------
UPDATE public.parcours AS p
   SET name_fr = v.name_fr,
       name_en = v.name_en,
       name_ar = v.name_ar
  FROM (VALUES
    -- École de base
    ('ecole-1ere-base', '1re année de base', 'Year 1', 'السنة الأولى أساسي'),
    ('ecole-2eme-base', '2e année de base', 'Year 2', 'السنة الثانية أساسي'),
    ('ecole-3eme-base', '3e année de base', 'Year 3', 'السنة الثالثة أساسي'),
    ('ecole-4eme-base', '4e année de base', 'Year 4', 'السنة الرابعة أساسي'),
    ('ecole-5eme-base', '5e année de base', 'Year 5', 'السنة الخامسة أساسي'),
    ('ecole-7eme-base', '7e année de base', 'Year 7', 'السنة السابعة أساسي'),
    ('ecole-8eme-base', '8e année de base', 'Year 8', 'السنة الثامنة أساسي'),
    -- Concours nationaux
    ('concours-6eme', 'Préparation concours 6e', 'Year 6 exam prep', 'الإعداد لمناظرة السنة السادسة'),
    ('concours-9eme', 'Préparation concours 9e', 'Year 9 exam prep', 'الإعداد لمناظرة السنة التاسعة'),
    -- Secondaire : années, puis sections
    ('ecole-1ere-sec', '1re année secondaire', 'Secondary Year 1', 'السنة الأولى ثانوي'),
    ('ecole-2eme-sec', '2e année secondaire', 'Secondary Year 2', 'السنة الثانية ثانوي'),
    ('ecole-3eme-sec', '3e année secondaire', 'Secondary Year 3', 'السنة الثالثة ثانوي'),
    ('ecole-2eme-sec-sciences', '2e Sciences', 'Secondary Year 2 — Sciences', 'الثانية علوم'),
    ('ecole-2eme-sec-lettres', '2e Lettres', 'Secondary Year 2 — Literature', 'الثانية آداب'),
    ('ecole-2eme-sec-eco-services', '2e Économie et Services', 'Secondary Year 2 — Economics & Services', 'الثانية اقتصاد وخدمات'),
    ('ecole-2eme-sec-info', '2e Technologies de l''informatique', 'Secondary Year 2 — Information Technology', 'الثانية تكنولوجيات الإعلامية'),
    ('ecole-3eme-sec-math', '3e Mathématiques', 'Secondary Year 3 — Mathematics', 'الثالثة رياضيات'),
    ('ecole-3eme-sec-sciences-exp', '3e Sciences expérimentales', 'Secondary Year 3 — Experimental Sciences', 'الثالثة علوم تجريبية'),
    ('ecole-3eme-sec-lettres', '3e Lettres', 'Secondary Year 3 — Literature', 'الثالثة آداب'),
    ('ecole-3eme-sec-eco-gestion', '3e Économie et Gestion', 'Secondary Year 3 — Economics & Management', 'الثالثة اقتصاد وتصرف'),
    ('ecole-3eme-sec-techniques', '3e Sciences techniques', 'Secondary Year 3 — Technical Sciences', 'الثالثة علوم تقنية'),
    ('ecole-3eme-sec-info', '3e Sciences de l''informatique', 'Secondary Year 3 — Computer Science', 'الثالثة علوم الإعلامية'),
    -- Baccalauréat (pas un concours : « Préparation Bac », comme ses sections)
    ('concours-bac', 'Préparation Bac', 'Bac exam prep', 'الإعداد للباكالوريا'),
    -- Parcours libre IB : nom français en français, « الباكالوريا » en arabe
    ('ib', 'IB — Baccalauréat international', 'IB — International Baccalaureate', 'الباكالوريا الدولية IB')
  ) AS v(id, name_fr, name_en, name_ar)
 WHERE p.id = v.id;

-- ---- 2. grades : le nom français de la classe (seule colonne de nom) -----------------
-- Lu par le rapport parent, le test de niveau et les écrans qui n'ont pas de parcours
-- sous la main. Les sections du Bac (« Bac Mathématiques ») sont déjà justes.
UPDATE public.grades AS g
   SET name_fr = regexp_replace(
                   regexp_replace(g.name_fr, '^1ère ', '1re '),
                   '^([0-9])ème ', '\1e ')
 WHERE g.name_fr ~ '^(1ère|[0-9]ème) ';

-- Un parcours semé hors de cette liste (dépôt de contenu) reçoit la même règle FR.
UPDATE public.parcours AS p
   SET name_fr = regexp_replace(
                   regexp_replace(p.name_fr, '([0-9])ère\M', '\1re', 'g'),
                   '([0-9])ème\M', '\1e', 'g')
 WHERE p.name_fr ~ '[0-9](ère|ème)\M';

-- ---- 3. themes : le thème IB portait lui aussi son nom anglais en français ---------
UPDATE public.themes SET name_fr = 'IB — Baccalauréat international' WHERE id = 'ib';
