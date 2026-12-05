# Politique de consolidation — arabe (décisions de l'arbitre, à appliquer telles quelles)

Tu consolides DEUX passes de relecture indépendantes en UNE liste de corrections à appliquer. Tu es toi-même
relecteur arabophone natif : tu ne recopies pas, tu juges. Une correction entre dans la liste si le défaut est réel.
Quand les deux passes proposent deux textes, tu écris le meilleur (souvent une synthèse). Correction MINIMALE :
on ne réécrit pas une phrase juste.

## Décisions fixées

1. **Adresse** : l'élève au masculin singulier ; le parent / l'adulte au **pluriel de politesse** partout où le
   français vouvoie (catalogue `parent:*`, bloc famille de la landing `public.landing.famille*` et `personaParent*`,
   clés `placement.*parent*`, `auth.allianceCodeHint`, `auth.allianceLinkFailed`, `settings.deleteDialogWhatParent`,
   `tutor.digest.notLinked`, `guide.tips.parentLink`, clés `ai.*` de configuration qui vouvoient en français).
   « votre enfant » = **ابنكم** partout (jamais طفلك/طفلكم/ابنك) ; « ton parent » = **وليّك** (jamais والدك/والدي).
2. **Nom compté après une interpolation** : toute forme fausse pour 1, 2, 3-10 ou 11+ est reformulée en tournure
   indépendante du nombre, le plus souvent « الاسم: {n} » ou « {done}/{total} » précédé du libellé. On garde
   EXACTEMENT les mêmes interpolations (même noms, aucune ajoutée ni supprimée) — pour `dashboard.streakRecovered`
   garder `{n}` et `{unit}`. Les abréviations d'unité collées au nombre (« {n} د » pour minutes, « {n} ث ») sont admises.
3. **Lexique imposé** : pièces = **عملات** (jamais قطع/قطعة ; « +{coins} 🪙 » reste tel quel) ; donjon = **القبو**
   (masculin : مقفل، يتطلّب ; jamais السرداب) ; boss = **الزعيم** (jamais البوس/الوحش) ; mission = **مهمّة**, pluriel
   **مهمّات** (jamais مهامّ/مهام/مهمات/مهمة sans chadda) ; chapitre = **فصل** ; cours/leçon = **درس** ; badge(s) =
   **وسام / أوسمة** (« شارة » seulement pour une pastille d'interface) ; classement = **الترتيب** ; parcours = **مسار** ;
   classe (école) = **القسم** ; classe de héros = **رتبة البطل** ; suivi parental = **المتابعة** ; code alliance =
   **رمز التحالف** ; série = **سلسلة** ; tableau de bord = **لوحة القيادة** ; bac = **الباكالوريا** ; école de base =
   **أساسي** (jamais ابتدائي pour « de base ») ; note sur 20 = **العدد** (usage scolaire tunisien, « عددك من 20 ») ;
   moyenne = **المعدّل** ; devoirs de synthèse = **الفروض التأليفيّة** ; mai = **ماي** ; calendrier = **الروزنامة** ;
   tenu/acquis (test de niveau) = **مكتسب** (« متقَن » est réservé au chapitre maîtrisé, étoile 4) ; valider une
   réponse = **تحقّق** ; révoquer une clé = **إبطال** (« إلغاء » = annuler) ; pseudo = **اسم مستعار** ; spam =
   **الرسائل غير المرغوب فيها** ; session de travail = **حصّة** ; minute abrégée = **د** ; nom du produit en arabe =
   **نقرا نلعب** sans guillemets.
4. **Symboles** : aucun « ≥ ≤ < > » dans une phrase arabe (ils s'inversent en RTL) → « على الأقل » / « على الأكثر ».
5. **Graphie** : tanwin fatḥ écrit **ًا** (jamais اً) quand il est écrit ; n'ajoute pas de tanwin là où le mot est
   écrit sans voyelles, sauf faute ; le signe pour cent s'écrit **٪** collé au nombre (« 80٪ », « {pct}٪ ») ; chadda
   cohérente pour un même mot dans un même catalogue (مجّانًا، مجّاني، تمّ، المادّة، المنصّة، أيّام).
6. **Suivre le français corrigé** : le français vient d'être corrigé (liste avant/après dans
   scratchpad/fr-review.txt — lis-la). Quand le SENS du français a changé pour une clé, l'arabe doit dire la même
   chose (ex. `guide.screens.subject.items[4].text` : les quatre échelons s'appellent socle · pratique · boss · élite
   = الأساس · التطبيق · الزعيم · النخبة — vérifie le libellé arabe déjà employé dans `progress.chapterStars.tier1..4`
   et reprends-le ; `arena.subtitle` : classement de l'Académie ; `placement.runner.unanswered` : ne rapporteront
   aucun point ; `auth.googleNotConfigured` : message sans jargon ; `explain.lockedChapter` : débloque les missions
   du chapitre ; `progress.seal.rule` : tu gagnes un sceau quand…). Mentions payantes (`subscription.*`,
   `betaAccess.*`, `layout.subscriptions`) : aligne sur le nouveau français, sans « مميّز », « اشتراك », « مدفوع ».
7. **Hors périmètre de cette liste** : ne touche PAS `auth.errorGeneric` ni `auth.oauthErrorPrefix` ; « La Forge »
   (`ai.forge*` : المِطْرَقة / اطرق) reste telle quelle (arbitrage du propriétaire) ; les constats P3 et les constats
   `sure:false` que tu ne confirmes pas toi-même ne sont PAS appliqués — range-les dans la liste « laissés ».
8. Longueur : un libellé de bouton ou de puce ne doit pas s'allonger de plus de ~40 %.

## Sortie

Fichier JSON (tableau) au chemin indiqué : `{"key":"<catalogue:chemin>","lang":"ar","current":"<valeur actuelle exacte du dump>",
"proposed":"<valeur finale complète>","class":"<classe>","sev":"P0|P1|P2","why":"<raison, 12 mots max>"}`.
Une seule entrée par clé (fusionne les défauts d'une même clé). Vérifie par script, avant de rendre : `current`
identique au dump ; mêmes interpolations `{…}` dans `current` et `proposed` ; aucun caractère [≥≤<>] , aucun « اً »,
aucun « % », aucun chiffre arabo-indien, aucune virgule/point-virgule/point d'interrogation latins dans `proposed`
(sauf à l'intérieur d'une interpolation ou d'un mot latin) ; `proposed` ≠ `current`.
Second fichier `<même nom>-laisses.json` : les constats non appliqués `{"key","why"}` (P3, doutes, arbitrages).
Applique aussi les décisions 3-5 aux clés du dump que les passes n'ont PAS signalées (cherche par script chaque
graphie bannie dans tout le fichier dump de ton lot) — la liste doit laisser le lot entièrement conforme.
