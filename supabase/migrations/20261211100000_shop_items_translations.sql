-- =========================================================
-- Stabilisation 2026-12, axe langue (S5d) — LA BOUTIQUE EN TROIS LANGUES.
-- ---------------------------------------------------------
-- `shop_items.name` / `description` n'avaient qu'une langue : l'élève arabophone ou
-- anglophone voyait « Potion XP x2 », « Protege une serie quotidienne… » (accents
-- perdus) dans une interface arabe ou anglaise (constat S4c, boutique).
--
-- Migration ADDITIVE, en deux temps :
--   1. quatre colonnes nullables (`name_en`, `name_ar`, `description_en`,
--      `description_ar`). `name` / `description` restent la source française et le
--      repli : un article ajouté plus tard sans traduction s'affiche en français, jamais
--      vide. Le code qui lit les nouvelles colonnes arrive dans une PR SUIVANTE.
--   2. les données des 19 articles semés : français corrigé (accents, « × », espaces
--      insécables du glossaire autour de « », « mission » côté élève), anglais
--      britannique, arabe selon `docs/stabilisation-2026-12/glossaire-interface.md`.
--      Les titres reprennent `dashboard.heroTitles` des catalogues.
--
-- Idempotente : `ADD COLUMN IF NOT EXISTS`, `UPDATE … WHERE code = …` (un code absent
-- ne fait rien, la rejouer réécrit les mêmes valeurs). Aucun verrou long : ajout de
-- colonnes sans défaut + mise à jour de 19 lignes d'un catalogue.
-- =========================================================

ALTER TABLE public.shop_items
  ADD COLUMN IF NOT EXISTS name_en TEXT,
  ADD COLUMN IF NOT EXISTS name_ar TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT,
  ADD COLUMN IF NOT EXISTS description_ar TEXT;

COMMENT ON COLUMN public.shop_items.name_en IS 'Nom anglais ; repli sur name (français) si NULL.';
COMMENT ON COLUMN public.shop_items.name_ar IS 'Nom arabe ; repli sur name (français) si NULL.';
COMMENT ON COLUMN public.shop_items.description_en IS 'Description anglaise ; repli sur description si NULL.';
COMMENT ON COLUMN public.shop_items.description_ar IS 'Description arabe ; repli sur description si NULL.';

-- Le catalogue reste lisible par tous (RLS `USING (true)`) : le GRANT de table couvre
-- les nouvelles colonnes ; on le réaffirme pour qu'une pile neuve ne dépende de rien.
GRANT SELECT ON public.shop_items TO anon, authenticated;

UPDATE public.shop_items AS si
   SET name           = v.name_fr,
       description    = v.description_fr,
       name_en        = v.name_en,
       description_en = v.description_en,
       name_ar        = v.name_ar,
       description_ar = v.description_ar
  FROM (VALUES
    ('skin_samurai', 'Armure Samouraï', 'Un avatar de guerrier japonais.', 'Samurai Armour', 'A Japanese warrior avatar.', 'درع الساموراي', 'صورة رمزيّة لمحارب ياباني.'),
    ('skin_ninja', 'Tenue Ninja', 'Silencieux et redoutable.', 'Ninja Outfit', 'Silent and deadly.', 'زيّ النينجا', 'صامت وفتّاك.'),
    ('skin_mage', 'Robe de Mage', 'Maître des arcanes.', 'Mage Robe', 'Master of the arcane arts.', 'رداء الساحر', 'سيّد العلوم الخفيّة.'),
    ('skin_dragon', 'Écailles de Dragon', 'Une forme draconique légendaire.', 'Dragon Scales', 'A legendary dragon form.', 'حراشف التنّين', 'هيئة تنّين أسطوريّة.'),
    ('skin_pharaoh', 'Masque du Pharaon', 'La puissance des anciens rois.', 'Pharaoh''s Mask', 'The power of the ancient kings.', 'قناع الفرعون', 'قوّة الملوك القدامى.'),
    ('skin_samourai', 'Samouraï Néon', 'Une transformation cosmétique de ton avatar.', 'Neon Samurai', 'A cosmetic makeover for your avatar.', 'ساموراي النيون', 'تحويل تجميلي لصورتك الرمزيّة.'),
    ('potion_xp_boost', 'Potion XP ×2', 'Double les XP gagnés pendant une quête.', 'XP Potion ×2', 'Doubles the XP earned during one quest.', 'جرعة الخبرة ×2', 'تضاعف نقاط الخبرة المكتسبة خلال مهمّة واحدة.'),
    ('potion_xp_mega', 'Méga Potion XP ×3', 'Triple les XP gagnés pendant une quête.', 'Mega XP Potion ×3', 'Triples the XP earned during one quest.', 'جرعة الخبرة الكبرى ×3', 'تضاعف نقاط الخبرة المكتسبة ثلاث مرّات خلال مهمّة واحدة.'),
    ('potion_coins', 'Pierre Philosophale', 'Double les pièces gagnées pendant une quête.', 'Philosopher''s Stone', 'Doubles the coins earned during one quest.', 'حجر الفلاسفة', 'يضاعف العملات المكتسبة خلال مهمّة واحدة.'),
    ('potion_rappel', 'Potion de Rappel', 'Accorde un indice sur une question difficile.', 'Recall Potion', 'Grants a hint on a hard question.', 'جرعة الاسترجاع', 'تمنحك تلميحًا في سؤال صعب.'),
    ('shield_retry', 'Bouclier de Réessai', 'Permet de recommencer une mission ratée sans pénalité.', 'Retry Shield', 'Lets you redo a failed mission with no penalty.', 'درع الإعادة', 'يتيح لك إعادة مهمّة لم تنجح فيها دون عقوبة.'),
    ('bouclier_flamme', 'Bouclier de Flamme', 'Protège ta série quotidienne pendant un jour.', 'Flame Shield', 'Protects your daily streak for one day.', 'درع اللهب', 'يحمي سلسلتك اليوميّة ليوم واحد.'),
    ('booster_hint', 'Indice Mystique', 'Révèle un indice sur une question difficile.', 'Mystic Hint', 'Reveals a hint on a hard question.', 'التلميح الغامض', 'يكشف تلميحًا في سؤال صعب.'),
    ('frame_bronze', 'Cadre de Bronze', 'Une bordure sobre autour de ton avatar.', 'Bronze Frame', 'A simple border around your avatar.', 'الإطار البرونزي', 'إطار بسيط حول صورتك الرمزيّة.'),
    ('frame_gold', 'Cadre d''Or', 'La bordure dorée de l''Académie.', 'Gold Frame', 'The Academy''s golden border.', 'الإطار الذهبي', 'الإطار الذهبي للأكاديميّة.'),
    ('frame_neon', 'Cadre Néon', 'Une bordure qui pulse — pour qui ne passe pas inaperçu.', 'Neon Frame', 'A pulsing border, for anyone who stands out.', 'إطار النيون', 'إطار نابض يلفت الأنظار.'),
    ('title_studious', 'Titre « L''Assidu »', 'Le titre de celui qui revient chaque jour.', 'Title: The Steady', 'The title of those who come back every day.', 'لقب «المواظب»', 'لقب من يعود كلّ يوم.'),
    ('title_sharp', 'Titre « La Lame »', 'Le titre de celui qui ne rate rien.', 'Title: The Blade', 'The title of those who miss nothing.', 'لقب «النصل»', 'لقب من لا يفوته شيء.'),
    ('title_legend', 'Titre « Légende »', 'Le titre que personne n''obtient par hasard.', 'Title: Legend', 'The title nobody earns by chance.', 'لقب «أسطورة»', 'لقب لا يناله أحد بالصدفة.')
  ) AS v(code, name_fr, description_fr, name_en, description_en, name_ar, description_ar)
 WHERE si.code = v.code;
