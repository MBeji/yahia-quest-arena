# Stabilisation 2026-12 — axe S5 : langue et légitimité de l'interface

> Rapport d'axe du chantier « Stabilisation & passage en mode run » (commande du propriétaire,
> 2026-12-02). Session S5, close le 2026-12-05 sur consigne (« une session qui a fini sa mission
> se clôture ») : **la relecture est faite dans les trois langues, le français est corrigé et
> gardé (#1401) ; l'arabe l'est aussi (session S5b, 2026-12-06 — [§6.1](#61-arabe--livré-session-s5b-2026-12-06)) ;
> l'anglais aussi, avec les titres d'onglet et les chaînes en dur visibles hors catalogue
> (session S5c, 2026-12-06 — [§6.3](#63-anglais-et-hors-catalogue--livré-session-s5c-2026-12-06)).**
> Les **écrans connectés** sont capturés et relus dans les trois langues, mobile et bureau
> (session S4c, 2026-12-11 — [§6.6](#66-écrans)) : quatre défauts corrigés, trois restes listés.
> Ce qui reste (messages serveur, pages légales, écrans connectés) est dans la [Reprise](#6-reprise--ce-quune-session-neuve-fait-sans-relire).

## 1. Méthode

- **Extraction à plat** des dix catalogues (`src/lib/i18n/{fr,en,ar}.ts` et leurs jumeaux
  publics, `parent/`, `badges/`, `progress/`, `guide/`, `placement/`, `install/`, `keep/`,
  `invite/`, `study/`) : **2 035 clés × 3 langues**, lues dans les catalogues évalués.
- **Relecture intégrale, sans échantillonnage** : deux passes indépendantes en français, deux
  en arabe (la seconde sans connaître la première, avec un autre angle : sens et naturel contre
  orthographe et typographie), une en anglais. Chaque constat porte la clé, la valeur actuelle,
  la valeur proposée, une classe, une gravité (P0 à P3) et un indice de certitude.
- **Balayages mécaniques** : ponctuation, chiffres, parité des interpolations, valeurs
  identiques d'une langue à l'autre, vocabulaire payant, symboles qui s'inversent en RTL,
  chaînes JSX écrites en dur (AST TypeScript).
- **Inventaire hors catalogue** : notifications push, messages d'erreur des server fns suivis
  jusqu'au composant qui les affiche, `RAISE EXCEPTION`, pages légales, `head()`, manifeste,
  page hors ligne, données de référence semées en SQL.
- **Captures** : 15 écrans publics en FR, AR et EN à 360 px, sur le projet Supabase de TEST.
- **Arbitrage** : les deux passes sont fusionnées par clé selon une politique écrite
  (`langue-interface-constats/politique-consolidation-*.md`) ; les P3 et les doutes non
  confirmés ne sont pas appliqués, ils sont listés.

## 2. Volumes

| Langue         | Lignes relues | Passes | Constats bruts | Retenus après arbitrage         | État                        |
| -------------- | ------------- | ------ | -------------- | ------------------------------- | --------------------------- |
| Français       | 2 035 clés    | 2      | 168 + 237      | 196 + 292 typographiques        | **appliqué** (#1401)        |
| Arabe          | 2 035 clés    | 2      | 405 + 313      | 281 + 160 = **441**             | **appliqué** (S5b, §6.1)    |
| Anglais        | 2 035 clés    | 1      | 165 + 87       | **208** (dont 14 balayage)      | **appliqué** (S5c, §6.3)    |
| Hors catalogue | 9 surfaces    | 1      | 274            | titres, chaînes en dur visibles | **partiel** (S5c, §6.3-6.4) |

Les deux passes se recoupent largement : 118 clés communes en français, dont 80 avec la même
correction au mot près — c'est ce recoupement qui donne confiance dans les constats.

**Ce qui était déjà propre, vérifié** : 0 clé manquante (contrat typé), 0 interpolation
divergente entre langues, 0 chiffre arabo-indien, 0 ponctuation latine collée à de l'arabe, 0
débordement horizontal de page à 360 px sur les 15 écrans publics, lexique « donjon /
classement / code alliance » tenu par `lexicon.test.ts`.

## 3. Constats par classe

### 3.1 P0 — écran d'entrée ou texte qui trompe

| Classe                 | Langue     | Où                                                                                 | Avant                                                                     | Après                                       | État |
| ---------------------- | ---------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- | ---- |
| Symbole inversé en RTL | AR         | `quest.quizContract`, `public.subject.quizContract`                                | « انجح بـ ≥ {pct}٪ » — s'affiche « ≤ 80٪ » : l'élève lit « au plus 80 % » | « … {pct}٪ على الأقل »                      | fait |
| Parent tutoyé          | FR         | `auth.allianceCodeHint`                                                            | « Entre le code de ton enfant… »                                          | « Entrez le code de votre enfant… »         | fait |
| Parent tutoyé          | FR         | `parentDaily.scopeExcluded`                                                        | « Bascule sur « Tout » »                                                  | « Passez sur « Tout » »                     | fait |
| Parent au singulier    | AR         | ≈ 45 clés (rapport parent, bloc famille de l'accueil, test de niveau)              | « طفلك », « تابع »                                                        | pluriel de politesse, « ابنكم »             | fait |
| Faux ami               | AR         | `auth.heroNameLabel`                                                               | « الاسم أو الكنية » (kunya)                                               | « الاسم أو اسم مستعار »                     | fait |
| Nom compté faux        | FR, AR, EN | `parentDaily.q1Yes`, `placement.summary.correctOf`, `dashboard.weeklyRecapStars`   | « {exercises} exercices » → « 1 exercices »                               | « Exercices : {exercises} »                 | fait |
| Calque                 | EN         | accueil : `public.landing.heroSubtitle`, `proofExercisesTitle`, `familleFeatPrint` | « corrected exercises », « school bulletin »                              | « exercises with answers », « report card » | fait |

### 3.2 P1 — faute visible, contresens, mauvaise langue

| Classe                  | Langue     | Exemple avant → après                                                                                                              | Clés                   |
| ----------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Nom compté après `{n}`  | AR         | « {n} أيام » (faux pour 1, 2, 11+) → « الأيّام: {n} »                                                                              | ≈ 95                   |
| Nom compté après `{n}`  | FR         | « {n} missions réussies » → « Missions réussies : {n} »                                                                            | ≈ 30 (fait)            |
| Nom compté après `{n}`  | EN         | « {n} papers » → « Papers: {n} »                                                                                                   | ≈ 40                   |
| Contresens              | AR         | « يسقط الختم » (le sceau est perdu) → « تنال الختم عندما… »                                                                        | 12                     |
| Contresens              | AR         | « إلغاء » pour révoquer ET annuler, dans le même dialogue → « إبطال »                                                              | 4                      |
| Accord                  | AR         | « القبو مقفلة » → « القبو مقفل » (masculin)                                                                                        | 12                     |
| Lexique imposé          | AR         | « السرداب », « قطعة », « البوس » → « القبو », « عملات », « الزعيم »                                                                | ≈ 80                   |
| Terminologie scolaire   | AR         | « ابتدائي » pour « de base » → « أساسي » ; « البكالوريا » → « الباكالوريا »                                                        | ≈ 10                   |
| Point médian            | FR         | « Intéressé·e ✓ » → « Ça m'intéresse ✓ »                                                                                           | 3 (fait)               |
| Ordinaux                | FR         | « 1ère année » → « 1re année »                                                                                                     | 5 (fait)               |
| Jargon technique        | FR         | « Le provider Google n'est pas configuré dans Supabase Auth. » → « La connexion avec Google n'est pas disponible pour le moment. » | 1 (fait)               |
| Mention payante         | FR, AR, EN | « Fonctionnalité Premium » → « Accès réservé » (surfaces dormantes ou admin)                                                       | 9 par langue (FR fait) |
| Texte resté en français | EN         | « Concours parcours » dans `subscription.*` → « exam track »                                                                       | 11                     |
| Faux ami                | EN         | « Validate » → « Check » ; « correction » → « answers »                                                                            | ≈ 10                   |

### 3.3 P2 — typographie, incohérence terminologique

| Classe                   | Langue | Exemple                                                                                           | Clés                  |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------------- | --------------------- |
| Espace insécable         | FR     | « Déjà un compte ? » passait « ? » seul à la ligne à 360 px                                       | 292 (fait)            |
| Deux apostrophes         | FR     | 18 « ’ » sur les pages publiques, 378 « ' » ailleurs                                              | 18 (fait : une seule) |
| Majuscules à l'anglaise  | FR     | « Flamme de 7 Jours » → « Flamme de 7 jours »                                                     | 16 (fait)             |
| Un objet, plusieurs noms | FR     | paramétrage / paramètres / Réglages ; Le Prof / El Ostedh ; email / e-mail ; course / descente    | ≈ 50 (fait)           |
| Un objet, plusieurs noms | AR     | مهمّات / مهامّ ; شارات / أوسمة ; لوحة القيادة / لوحة التحكّم                                      | ≈ 60                  |
| Graphie                  | AR     | trois graphies du tanwin (ـًا, ـاً, nu) ; « ٪ » et « % » ; chadda flottante                       | ≈ 90                  |
| Variante                 | EN     | britannique majoritaire, mais « program », « practice » (verbe), « math »                         | ≈ 20                  |
| Un objet, plusieurs noms | EN     | suivi → tracking / report / follow ; parcours → path / track ; classement → ranking / leaderboard | ≈ 50                  |

### 3.4 P3 — listés, non appliqués

Formulations épicènes (« Tu es tombé », « guerrier »), « Secondaire » contre « Lycée », nom du
badge « Rang 10 », casse des noms de badges anglais, ajouts de tanwin sur des mots écrits sans
voyelles. Ils sont dans les fichiers `*-laisses.json` et, pour le français, dans `fr1.json` /
`fr2.json` (gravité `P3`).

### 3.5 Hors catalogue (274 constats, `surfaces.md`)

| Surface                          | Constat                                                                                                                                                                                     | Gravité |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Messages d'erreur des server fns | ≈ 137 messages français (ou anglais) seuls, rendus bruts par `error.message` dans le tableau de bord, la boutique, le donjon, le duel, l'examen, le rapport parent ; deux vouvoient l'élève | P0 à P1 |
| `no-xp-reason.ts`                | la raison « aucune XP » de l'écran de résultat est en français seul, avec « 60 » en dur                                                                                                     | P0      |
| Rapport parent                   | code brut de la classe de héros (`novice`, `s_rank`) ; unités « j », « min » en dur                                                                                                         | P0 à P1 |
| `push-copy.ts`                   | trois accords de nombre arabes faux, parent tutoyé en arabe                                                                                                                                 | P1      |
| `auth-refusals.ts`               | sept refus en anglais                                                                                                                                                                       | P1      |
| Pages légales                    | français seul, `dir="ltr"` forcé (I-1 de l'audit du 2026-09-12, jamais traité) ; 34 insécables manquantes ; aucune faute d'orthographe                                                      | P1      |
| Titres et méta                   | `/niveau` et `/matiere` gardent un titre d'onglet français et la marque latine en arabe ; la 404 porte le titre de l'accueil ; `quest.$exerciseId.tsx` a son titre en dur                   | P1 à P2 |
| « Premium » en dur               | `subject-path-card.tsx:90`, `quest.server.ts:47,50` — dormant tant que `is_premium = false`                                                                                                 | P1      |
| Boutique                         | 19 objets semés en français seul, certains sans accents (« Protege une serie »)                                                                                                             | P1      |
| Consoles admin                   | français en dur — outil interne, hors périmètre                                                                                                                                             | —       |

## 4. Critères de sortie

| Critère                                                                                        | État                                                                                          | Preuve                                     |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 100 % des chaînes visibles relues dans les trois langues, double passe en arabe et en français | **tenu** pour les catalogues ; hors catalogue : une passe                                     | fichiers de constats, 2 035 clés par passe |
| Zéro faute connue restante                                                                     | tenu pour les catalogues (FR, AR, EN) ; hors catalogue : messages serveur restants            | §6                                         |
| Zéro clé manquante, zéro repli de langue                                                       | tenu pour les catalogues ; **non tenu** hors catalogue (messages serveur, pages légales)      | §3.5                                       |
| Zéro chaîne visible écrite en dur                                                              | **non tenu** — 264 relevées, dont 123 dans les pages légales et ≈ 110 dans les consoles admin | §3.5                                       |
| Glossaire versionné et respecté                                                                | versionné ; respecté en français et en arabe (gardé par test)                                 | `glossaire-interface.md`                   |
| Vingt écrans relus en capture dans les trois langues                                           | **non tenu** — 15 écrans publics faits, aucun écran connecté                                  | §6.6                                       |
| Gardes automatiques dans le gate et vertes                                                     | FR, AR, EN : tenu (`typography.test.ts`, `lexicon.test.ts`) ; chaînes en dur : à écrire       | §6.3                                       |

## 5. Arbitrages laissés au propriétaire

Aucun ne bloque les corrections ; chacun a une recommandation.

1. **Un vrai mécanisme de pluriel.** Les catalogues n'en ont pas : « {n} jours » est figé.
   La tournure « Jours : {n} » appliquée partout est juste dans les trois langues mais moins
   naturelle. _Recommandation_ : un assistant fondé sur `Intl.PluralRules` (six formes en
   arabe) après le gel — c'est du code, donc hors chantier.
2. **Pages légales en arabe et en anglais.** Elles n'existent qu'en français alors que le
   parent qui consent est souvent arabophone. _Recommandation_ : les traduire, dans le chunk
   de leur route (pas dans `i18n-*`), avec la clause « la version française fait foi ».
3. **« La Forge » en arabe.** Rendue par « المِطْرَقة » (le marteau), d'où « اطرق التمرين »
   (« frappe l'exercice ») sur 12 clés. _Recommandation_ : « المَسبك » et le verbe « صاغ ».
4. **Lettres d'options A-B-C-D** dans un exercice en arabe (relevé en capture).
   _Recommandation_ : les garder — les manuels tunisiens mêlent les deux usages, et le clavier
   de raccourcis repose dessus.
5. **Apostrophe typographique en français.** Unifiée sur l'apostrophe droite parce que « ’ »
   coûte ≈ 0,7 Ko à `i18n-fr` (63,40 Ko pour 64). _Recommandation_ : y revenir au prochain
   relèvement du budget, en une passe mécanique.
6. **Budget `i18n-parent`** : à 46,00 Ko pour 46 après les corrections françaises (2 octets de
   marge). Les listes arabes sont à solde négatif ; l'anglais devra l'être aussi, ou le
   plafond être relevé par le propriétaire.

## 6. Reprise — ce qu'une session neuve fait sans relire

Tout est dans `docs/stabilisation-2026-12/langue-interface-constats/`. Format commun d'un
constat : `{"key": "<catalogue>:<chemin.de.clé>", "lang", "current", "proposed", "class", "sev",
"why"}` — le catalogue `app` désigne `src/lib/i18n/{fr,en,ar}.ts` (et leur jumeau `-public`),
les autres leur dossier.

**L'outil** : `node docs/stabilisation-2026-12/langue-interface-constats/appliquer.cjs <liste.json>`
(depuis la racine du dépôt). Il retrouve chaque clé par son chemin dans l'AST, vérifie que la
valeur en place est bien `current` (sinon il écrit `STALE` et n'y touche pas), remplace par
`proposed` en échappant les caractères invisibles (` `, `‎`), puis il faut lancer
`npx prettier --write "src/lib/i18n/**"`. Une PR par langue, courte, sur des fichiers que
personne d'autre ne touche.

### 6.1 Arabe — livré (session S5b, 2026-12-06)

**Appliqué : 441 corrections** (`ar-final-app.json` 281, `ar-final-rest.json` 160), relues une
à une en lecteur natif AVANT application — les deux fichiers versionnés portent le texte
réellement appliqué. Défauts graves fermés, constatés dans les catalogues et à l'écran :

- **« ≥ »** : plus aucun signe de comparaison dans une chaîne arabe (`quest.quizContract`,
  `public.subject.quizContract`, `explain.questResultXp`, `parentDaily.coverageHint` →
  « على الأقل »). Lu sur la page matière et sur le lecteur d'exercice :
  « انجح بنسبة 80٪ على الأقل لفتح مهمّات الفصل ».
- **Parent au pluriel de politesse**, « ابنكم » partout, « وليّك » pour « ton parent » (rapport
  parent, page famille de l'accueil, /suivi, test de niveau, réglages IA, invitation).
- **« الكنية » → « اسم مستعار »** ; **noms comptés** en « libellé : {n} » (faute de mécanisme
  de pluriel, arbitrage 1) ; **contresens** (« يسقط الختم » → « تفوز بختم عندما… », « إبطال »
  pour révoquer, « إلغاء » pour annuler) ; **lexique** (القبو masculin, عملات, الزعيم, مهمّات,
  أوسمة, الباكالوريا, أساسي, العدد, مكتسب) ; **graphie** (tanwin `ًا`, `٪` collé, chadda).

**Écarté ou amendé à la relecture** (15 clés sur 442) :

| Clé                                                                                | Décision                         | Pourquoi                                                                                                        |
| ---------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ai.errForgeNoContext`                                                             | écartée                          | douzième clé « La Forge » (« لطرق تمرين ») : arbitrage 3, laissée en l'état                                     |
| `quest.bossHp`                                                                     | « نقاط حياة الزعيم »             | la liste écrivait « حياة الزعيم » ; le glossaire dit « نقاط الحياة »                                            |
| `settings.helpTitle`                                                               | « المساعدة والمعلومات »          | « المساعدة وحول المنصّة » était un calque de « à propos »                                                       |
| `public.catalogue.programmeDesc`                                                   | « لامتحانها الوطني »             | alignée sur `cyclesSubtitle` : le bac n'est pas une « مناظرة »                                                  |
| `parentReport.adviceInactive`                                                      | « حصّة قصيرة من 15 دقيقة »       | « بـ15 » collait une préposition à un chiffre                                                                   |
| `parentDaily.alertSubjectNeglected`                                                | « (تمارين الفترة السابقة: {n}) » | « تمارينها قبلها مباشرة » était illisible                                                                       |
| `exam.rewards`, `arena.dungeonReward`, `arena.duelReward`, `dashboard.podiumCoins` | « ‎+{xp} XP », « ‎+{coins} 🪙 »  | forme compteur du glossaire, déjà en place ailleurs ; « من نقاط الخبرة / من العملات » pesait 105 octets de trop |
| `auth.emailSentSpam`, `emailSentResendDone`, `forgotSentSpam`                      | sans « مجلد »                    | même sens, 27 octets de moins                                                                                   |
| `tutor.cacheStats.window`, `adaptive.provenBy`                                     | tournures raccourcies            | budget `i18n-ar`                                                                                                |

Non appliqués, inchangés : `ar-final-*-laisses.json` (les 11 autres clés de La Forge, P3,
ajouts de tanwin, « bilan » = الحصيلة ou التقرير), `auth.errorGeneric` et
`auth.oauthErrorPrefix` (axe S1).

**`no-xp-reason.ts`** : les cinq phrases de l'écran de résultat (trop rapide, sorties de
fenêtre, sous le seuil, déjà réussi, défaut) sortent du code — elles étaient en français seul,
« 60 » en dur — vers `progress.noXp.*` (FR, AR, EN), avec `{pct}` lu dans
`PASS_THRESHOLD_PCT`. Elles sont dans le catalogue `progress` et non dans le catalogue
principal : l'écran de résultat le charge déjà, et `i18n-fr` (63,40 Ko pour 64) comme
`i18n-ar` n'avaient pas la place.

**Garde arabe, dans le gate** : `typography.test.ts`, bloc « arabe » sur les dix catalogues
(aucun `≥ ≤ < >` ; « → » seulement en tête d'un libellé de retour, « ← » jamais en tête ;
aucun `اً` ; aucun `%` ni espace devant `٪` ; aucun chiffre arabo-indien ; aucune `, ; ?`
latine après une lettre arabe ; `×`) et `lexicon.test.ts` (douze graphies bannies du
glossaire, catalogue `study` désormais relu aussi).

**Budgets après application** : `i18n-ar` 75,72 Ko pour 76 ; `i18n-parent` 45,99 pour 46
(8 octets de marge — toute correction anglaise de `parent:*` doit rester à solde négatif) ;
`i18n-progress` 6,82 pour 16 ; `index` inchangé.

**Captures relues** (arabe, 360 × 740, serveur local sur le catalogue en lecture seule, aucun
compte créé) : accueil, programme, classe, matière, chapitre, exercice public, extras, suivi,
connexion, inscription, test de niveau, 404 — `dir="rtl"`, aucun débordement horizontal,
aucune erreur de page. Constats qui restent, hors mission : le titre d'onglet de /niveau,
/matiere, /chapitre et /exercice garde « 1ère année de base · Na9ra Nal3ab » en arabe, la 404
porte le titre de l'accueil (§6.4.5) ; /extras affiche « البكالوريا الدولية IB », nom de thème semé en base (donnée de référence, pas le catalogue — à corriger en « الباكالوريا » avec le hors-catalogue) ; la barre de navigation coupe « اختبار المستوى » (S4).
Écrans connectés : `e2e-auth.yml` sur la branche, voir §6.6.

### 6.2 Ce qui reste en arabe

- Arbitrages 1 (pluriel) et 3 (La Forge) : au propriétaire.
- Hors catalogue : `push-copy.ts` (accords, parent au pluriel), titres d'onglet, messages
  serveur — §6.4.
- ~~Captures des écrans connectés en arabe~~ — faites (S4c, §6.6) ; restes listés là.

**Ce qui reste, toutes langues** (après S5c, mis à jour par S4c puis S5d) : ~~les captures des
écrans connectés~~ (faites, §6.6) ; ~~la boutique et les filtres du rapport parent~~ (S5d,
§6.7) ; les messages serveur affichés bruts hors boutique, donjon et duel (§6.4.1, §6.7, avec
l'axe S1) ; les pages légales si le propriétaire les veut traduites (arbitrage 2) ; les unités
du rapport parent (§6.4.3) ; ~~les noms de niveaux semés en base~~ (S5d, §6.7) ; les noms de
matière monolingues (`subjects.name_fr`, §6.7) ; la règle de lint contre les chaînes en dur
(§6.4.8).

### 6.3 Anglais et hors catalogue — livré (session S5c, 2026-12-06)

**Anglais des catalogues : 208 corrections appliquées** (`en-final.json`, une entrée par clé,
valeur en place exacte, relue en lecteur natif AVANT application ; `en-final-laisses.json` : 57
non appliquées). Source : les 252 constats bruts de `en-app.json` / `en-rest.json`, consolidés
selon `politique-consolidation-en.md` ; 40 propositions amendées à la relecture, 14 corrections
ajoutées par balayage mécanique du catalogue entier (les formes bannies que la passe n'avait
pas relevées). Défauts fermés :

- **Calques de l'accueil** : « Every lesson in the Tunisian school curriculum », « exercises
  with answers » (titre, sous-titre, chiffre « missions with answers »), « like a report card
  to keep », « The whole Tunisian school curriculum » (pied de page, programme).
- **Variante unique, britannique** : programme (×11), practise (verbe), maths, prioritise,
  finalising ; `100%` collé ; une seule apostrophe (8 « ’ » retirées) ; « × » au lieu de « x ».
- **Glossaire** : track (jamais « path » ni « parcours »), leaderboard, parent report (plus de
  « tracking » / « mentor tracking »), report (plus de « review » / « digest » / « recap »
  pour le bilan), consistency, Check (plus de « Validate »), Sign in, El Ostedh (plus de « the
  Prof »), Heroes' Hall, placement test, class (plus de « grade » pour une classe ; « mark »
  pour une note), solid pour « tenu » au test de niveau, answers pour une correction,
  end-of-term exams, mock exam, Year 1.
- **Phase gratuite** : `subscription.*`, `betaAccess.*`, `layout.subscriptions` sans
  « premium » ni mot français (« Track access », « Restricted access »).
- **Noms comptés** (≈ 35 clés) : « Papers: {n} », « Missions this week: {done}/{target} »,
  « ×{n} » — même tournure que le français et l'arabe, faute de mécanisme de pluriel.
- **Majuscules** : casse de phrase (« Quest review », « Restricted access ») ; noms de badges
  en casse de titre (« Back to School 2026 », « End-of-Term Exams », « May Revision »).

**Écartées à la relecture** (non appliquées, `en-final-laisses.json`) : `subscription.purchase`
et `layout.parcours` (« Adventure », décision du propriétaire), consigne de la politique ;
`parentDaily.alertNoActivity` (le nombre de jours est toujours ≥ 2) ; neuf retouches
`parentReport.*` / `parentDaily.*` justes mais non nécessaires, rendues au budget (« detail » →
« details », « No gap » → « No gaps »…), et `parentDaily.engagementTitle` (pas une faute). Les 44 constats P3 restent listés. Les résumés
juridiques `public.legal.*` (« unauthorized ») ne sont pas touchés : pages légales en attente
d'arbitrage (n° 2), la garde les exclut nommément.

**Budgets** (build local) : `i18n-parent` 45,95 Ko pour 46 (solde anglais **−46 octets**) ;
`i18n-en` 55,91 pour 60 ; `i18n-fr` 63,41 pour 64 (+1 clé `public.titles.mission`) ; `i18n-ar`
75,74 pour 76 ; `index` 242,83 pour 243 (+0,06 Ko sur `main` : titres d'onglet et 404).

**Garde anglaise, dans le gate** : `typography.test.ts`, bloc « anglais » sur les dix
catalogues (` %`, `’ ‘ « » "`, `...`, `x{n}`, variante américaine : `program(s)`, `math`,
`color`, `center`, `favorite`, `behavior`, `practices/practiced/practicing`, `-ize`) ;
`lexicon.test.ts`, 17 règles du glossaire (calques, « tracking », « regularity », « Validate »,
« the Prof », « Heroes Hall », « level test », « grade », « held », « synthesis », « Log in »,
« Baccalauréat », « parcours » / « Concours », « premium » / « subscription »).

**Hors catalogue, appliqué** :

- **Titres d'onglet** : `/niveau`, `/matiere`, `/chapitre` nomment le niveau par
  `parcoursName()` dans la langue de la requête, et `publicPageHead` écrit la marque dans
  cette langue (« نقرا نلعب ») — vérifié au rendu serveur, cookie `ar` :
  « الرياضيات — السنة الثامنة أساسي · نقرا نلعب ». La description et le JSON-LD restent en
  français (la langue que reçoit un robot, sans cookie) ; `/exercice` n'avait que des titres
  de contenu, il prend la marque localisée. `/quest` : « Mission · … » par
  `public.titles.mission` (3 langues). **404** : l'onglet dit « Page not found » /
  « الصفحة غير موجودة » / « Page introuvable » au lieu du titre de l'accueil (`_notFound` de
  la racine).
- **Rapport parent** : la classe de héros n'est plus le code brut (`novice`, `s_rank`) mais
  `t.dashboard.heroClasses` ; la série n'a plus le « j » français ; l'infobulle d'activité ne
  dit plus « exercice(s) » (`parentReport.exercisesLabel`).
- **« Premium » en dur** (`subject-path-card.tsx`) : la puce garde son cadenas, son nom
  accessible vient du catalogue (« Accès réservé »).
- **Toast** « Unable to start the quest » → `errors.sessionStartFailed`.
- **`push-copy.ts`** (arabe) : trois accords faux remplacés par « libellé : {n} »
  (« أيّام متتالية: {n} », « مراجعات اليوم: {n} », « توقّفت سلسلتك (الأيّام: {n}) ») ; le
  parent au pluriel (« افتحوا متابعة ابنكم »).
- **Page d'erreur SSR** (`error-page.ts`) : anglais seul → FR · EN · AR empilés, l'arabe en
  `dir="rtl"`, comme `offline.html`. **Méta EN du document** (`meta.ts`) : « exercises with
  answers », « Year 1 », « Baccalaureate ». `programme.tsx` : « 1re année ».

**Captures relues** (anglais, 360 × 740, serveur local sur le projet de TEST, aucun compte
créé) : accueil, programme, niveau, matière, chapitre, exercice public, extras, suivi,
connexion, test de niveau, 404 — aucun débordement, aucune erreur de page hormis S4-06
(hydratation du cours, connue). Titres au rendu serveur relevés en FR, EN, AR pour niveau,
matière, chapitre, exercice et 404. Aucune attente de texte exact de `e2e/**` ne portait sur
une valeur changée ; deux tests unitaires alignés (`subject-path-card`, `error-page`).
Constats à l'écran, hors catalogue et hors mission : les **noms de niveaux semés en base**
restent calqués en anglais (« 1st year of basic education », « 6th-grade national exam prep »
— le glossaire dit « Year 1 », « Year 6 exam ») et en français ancien (« 8ème année ») ; la
barre de navigation coupe « Placement test » à 360 px (défilement, S4).

### 6.4 PR hors catalogue — par ordre de gravité (`surfaces.json`, `surfaces.md`)

1. **Messages serveur affichés bruts** : le modèle existe (`RATE_LIMITED_CODE`,
   `parentCodeErrorLabel`, `userFacingError` dans `src/shared/lib/error-message.ts`) — passer
   les ≈ 137 messages par un code stable traduit côté client, ou au minimum faire appeler
   `userFacingError` par les composants qui rendent `error.message` (liste en §2 de
   `surfaces.md`). Coordonner avec l'axe S1, qui touche les mêmes chemins.
   **En partie fait (S5d, §6.7)** : boutique, donjon, duel (`translatedError`, codes
   `RATE_LIMITED` et `DUNGEON_LOCKED`). Restent les écrans d'examen, de quête et le reste de
   la liste — détail en §6.7.
2. ~~`src/features/quest/no-xp-reason.ts`~~ — fait (S5b, `progress.noXp.*`).
3. Rapport parent : ~~`report-content.tsx:126`, `:139`, `:411`~~ (S5c). Restent les unités
   « min », « h », « s » (`report-content.tsx` `formatTime`, `insights/kpis.ts`
   `formatMinutes`/`formatSeconds`, `daily-dashboard.tsx`) : il faut passer les unités du
   catalogue parent à des fonctions pures, et `i18n-parent` est au plafond (45,95 / 46).
4. ~~`push-copy.ts` (accords arabes, parent au pluriel)~~ — fait (S5c). Reste : « {n} days »
   en anglais et « {n} jours » en français pour une série perdue ou menacée à 1 jour.
5. ~~Titres d'onglet et 404~~ — fait (S5c, §6.3). Restent les **descriptions** `head()` en
   français en dur (`auth`, `programme`, `extras`, `test-de-niveau`, `suivi`, `lycee`,
   `niveau`, `matiere`, `exercice`) et le titre `lycee` (« toutes les sections du lycée »).
6. « Premium » en dur : ~~`subject-path-card.tsx:90`~~ (S5c) ; reste `quest.server.ts:47,50`
   (message serveur, avec le point 1).
7. Pages légales : 34 insécables ; traduction selon l'arbitrage n° 2.
8. **Règle de lint** `local/no-hardcoded-jsx-text` (non écrite par S5c : elle demande une
   règle ESLint et sa liste blanche, plus qu'un test simple) (modèle : `scripts/lint/eslint-rules/`,
   testée par `RuleTester`) : texte JSX et attributs `aria-label`, `title`, `placeholder`,
   `alt` littéraux contenant deux lettres ; liste blanche : la marque, « XP », les fichiers
   `admin.*`, `*-admin.tsx`, `return-block.tsx`, et les pages légales tant qu'elles ne sont pas
   traduites. La faire naître verte.
9. Garde du vocabulaire payant sur tous les catalogues (liste blanche :
   `subscription.purchase`, `ai.consentProvider`, `ai.sectionDesc`).
10. ~~**Noms de niveaux semés en base**~~ — fait (S5d, #1450, §6.7).
11. `error-page.ts`, `offline.html` : faits ; `manifest.webmanifest` (description FR seule,
    P3) non touché.

### 6.7 Données et messages serveur — livré (session S5d, 2026-12-11)

Quatre PR, chaque migration appliquée en production par `db-migrate-prod.yml` et constatée
dans son journal (« Applying migration … », puis colonnes locale = distante), jamais à la main.

| PR    | Quoi                                                                                                                                                                                                                                                                                                                                    | Migration (appliquée)                                              | Preuve                                                                                                     |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| #1447 | Boutique, données : `shop_items.name_en/name_ar/description_en/description_ar`, 19 articles traduits ; français corrigé (accents, « × », insécables, « mission »)                                                                                                                                                                       | `20261211100000_shop_items_translations` (run 48798210669)         | pgTAP 123 : aucun article actif sans traduction, pas de « x2 », pas de lettre latine en arabe hors « XP »  |
| #1450 | Noms de niveaux semés selon le glossaire : parcours FR/EN/AR (« 1re année de base », « Year 1 », « Year 6 exam prep », « Secondary Year 2 — Sciences », « الباكالوريا الدولية IB », « الإعداد لمناظرة السنة السادسة »), classes (`grades.name_fr`), thème IB en français ; « Préparation Bac » (`flagshipLabel` retire « Préparation ») | `20261211160000_seeded_level_names_glossary` (run 48801718049)     | pgTAP 124 (plus de « 1ère/8ème », ni « grade » / « basic education », ni « البكالوريا ») ; pgTAP 39 aligné |
| #1453 | Boutique, client : `/boutique` choisit la langue (`localizeShopItem`, repli FR) pour la grille, l'inventaire et les toasts ; erreurs de la boutique traduites (`translatedError`), rafale d'achats → code `RATE_LIMITED`                                                                                                                | —                                                                  | `shop-item-locale.test.ts` : l'article en FR, EN, AR ; `error-message.test.ts`, `shop.test.ts`             |
| #1454 | Filtres du rapport parent : `_student_activity_scopes` rend `labels: {fr, en, ar}` pris du parcours de la piste ; le sélecteur choisit la langue, repli sur `label`                                                                                                                                                                     | `20261211170000_parent_report_scope_labels_i18n` (run 48804497517) | pgTAP 125 ; `scope-label.test.ts` : « 1re année de base » / « Year 1 » / « السنة الأولى أساسي »            |
| #1455 | Messages serveur du donjon et du duel : refus de cadence → `RATE_LIMITED`, refus d'entrée → `DUNGEON_LOCKED` (`t.dungeon.locked`), toasts par `translatedError`                                                                                                                                                                         | —                                                                  | `dungeon.test.ts`, `duel-server.test.ts`                                                                   |

**`translatedError`** (`error-message.ts`) : pour un appel dont la server fn ne rend qu'un
libellé générique français (`failWithClientError(…, "Impossible de …")`), le message n'apporte
rien que le libellé traduit de l'écran n'ait déjà. On garde session morte, réseau, cadence ; le
reste devient le libellé de l'écran. À ne PAS employer quand le serveur rend une phrase
porteuse d'information (examen, porte de quête) : il faut alors un code stable et une clé.

**Ce qui reste** (et pourquoi) :

- ~~**Examen**~~ — fait (S5e, #1465, §6.8). (`exam.server.ts`, `EXAM_ERRORS`) : sept phrases françaises porteuses de sens
  (« Cette copie est déjà rendue. »…) et trois refus de cadence. Il faut des codes et sept clés
  dans les trois langues ; `i18n-fr` (63,4 / 64) et `i18n-ar` (75,7 / 76) n'ont pas la place
  — à faire avec un catalogue `exam` à part ou au prochain relèvement de budget.
- ~~**Porte de quête**~~ — fait (S5e, #1463, §6.8). (`quest.server.ts`, `quest.$exerciseId.tsx`) : le client reconnaît les
  refus par leur texte français (« Parcours premium », « quiz de compréhension ») ; à passer en
  codes avec l'axe S1 (§6.4.6 pour « premium »).
- ~~**Refus de cadence de la base**~~ — fait (S5e, #1461, #1464, §6.8) : `failWithClientError` lève `RATE_LIMITED_FR` (phrase
  française) au lieu du code `RATE_LIMITED` que `userFacingError` traduit — un changement d'une
  ligne, mais il touche tous les écrans : à faire avec l'axe S1 (`safe-error.ts`).
- **Données encore monolingues** : `subjects.name_fr` seul (noms de matière dans le rapport
  parent, la vitrine des sceaux de la boutique, l'activité) — il faudrait `name_en/name_ar` sur
  `subjects`, avec le contenu (dépôt privé). `programme_.lycee.$annee.tsx` code en dur
  « 2ème année secondaire » (français ancien, FR seul) — ~~fait~~ (S5e, #1467). Noms de matière :
  qualifiés en §6.8, question au propriétaire.
- ~~**Règle de lint** `local/no-hardcoded-jsx-text` (§6.4.8)~~ — née verte (S5e, #1469, §6.8).
- Les captures connectées (`e2e-auth.yml`, entrée `captures`) n'ont pas été relancées : la
  preuve des trois langues est portée par les tests ci-dessus. À relancer au prochain passage.

### 6.8 Messages par code et libellés — livré (session S5e, 2026-12-11)

Six PR, aucune migration, toutes fusionnées. Le principe tient en une ligne : **le serveur rend un code stable,
l'écran le traduit** ; aucun client ne reconnaît plus un refus à son texte français.

| PR    | Quoi                                                                                                                                                                                                                                                                                                                                                             | Preuve (trois langues)                                                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1461 | Refus de cadence de la base : `failWithClientError` lève le code `RATE_LIMITED` (plus `RATE_LIMITED_FR`), comme le test de niveau et la correction de quête. Les écrans qui affichaient `e.message` brut (démarrage de mission, signalements, accès bêta, rattrapage de série, lien parent, vues d'administration) passent par `userFacingError` avec leur repli | `bug-report-launcher.test.tsx` : « Trop d'essais — patiente une minute. » / « Too many tries — wait a minute. » / « محاولات كثيرة — انتظر دقيقة. » ; un autre refus garde sa phrase |
| #1464 | Les treize refus de cadence écrits à la main (signalements, série, contestation, bilan, objectifs et lien parent, digest, indices, soumission) passent par `failRateLimited`                                                                                                                                                                                     | tests serveur alignés ; chaque consommateur affiche un libellé fixe ou passe par `userFacingError`                                                                                  |
| #1463 | Porte de quête : `startExerciseSession` rend `PARCOURS_LOCKED`, `PARCOURS_COMING_SOON`, `QUIZ_LOCKED`, `RECALL_LOCKED`, `RECALL_NOT_ELIGIBLE` (`start-gate-codes.ts`, sans import) ; la route choisit l'écran. Le mur de parcours dormant prend ses textes de `quest-labels`, sans « premium ». `auth-refusals.ts` non touché                                    | `start-gate-codes.test.tsx` : « Ce parcours n'est pas encore ouvert pour toi. » / « This track isn't open to you yet. » / « هذا المسار غير مفتوح لك بعد. »                          |
| #1465 | Examen : `MOCK_EXAM_*` rendus en code, cadence par `failRateLimited` ; sept phrases dans un catalogue `@/lib/i18n/exam` **chargé avec la route** `/examen/$examId` (modèle `keep/`) — aucune clé ajoutée à `i18n-fr`/`i18n-ar`, aucun budget relevé ; catalogue dans les gardes de typographie et de lexique. Un rendu refusé se dit désormais (il restait muet) | `exam-error-label.test.ts` : « Cette copie est déjà rendue. » / « This paper has already been handed in. » / « سُلِّمت هذه الورقة من قبل. »                                         |
| #1467 | Titre de `/programme/lycee/$annee` dans la langue de la requête (`t.lycee.*` + cycle, sans répéter « ثانوي ») ; description française (robot sans cookie) à la typographie du glossaire. Le chunk `index` (où vivent les `head()`) frôle son plafond : +32 octets au final, 242,95 Ko pour 243 — tout ajout à un `head()` doit se payer ailleurs                 | `catalogue-ssr.test.tsx` : « 2e année — Lycée », « 2nd year — High school », « السنة الثانية ثانوي »                                                                                |
| #1469 | Règle `local/no-hardcoded-jsx-text`, **née verte** : texte JSX et `aria-label`/`title`/`placeholder`/`alt` littéraux ; marque, « XP », URL d'exemple admises ; exemptions nommées dans `eslint.config.js` (pages légales — arbitrage n° 2, administration, `return-block.tsx`), à ne faire que décroître                                                         | `no-hardcoded-jsx-text.test.mjs` (RuleTester, 16 cas, FR et AR en dur refusés) ; `eslint src` vert                                                                                  |

**Doutes de traduction notés (non inventés)** : « mode classé » rendu « مع الترتيب » (« لقد
اجتزت هذا الامتحان مع الترتيب ») faute d'entrée au glossaire ; « copie » d'examen rendue
« ورقة » / « paper », comme `exam.resume` (« ورقتي », « my paper »). À confirmer par un
lecteur natif au prochain passage.

**Ce qui reste** (et pourquoi) :

- **Noms de matières — question au propriétaire.** Qualification : `subjects` n'a qu'une
  colonne de nom, `name_fr`, dont la valeur est écrite dans la LANGUE D'ENSEIGNEMENT de la
  matière (`src/shared/content/schema.ts` : « the value is native, not French » —
  « الرياضيات », « English », « Français »). Aucune RPC ne choisit donc la mauvaise langue
  parmi plusieurs : il n'y en a qu'une. Le rapport parent, les sceaux, l'activité, le
  classement, le hub montrent « الرياضيات » sous une interface française ou anglaise, et
  « Français » sous une interface arabe. **Question** : sous une interface d'une autre
  langue, le nom d'une matière s'affiche-t-il dans sa langue d'enseignement (état actuel,
  cohérent avec les libellés de quête dans la langue du contenu, §6.6) ou dans la langue de
  l'interface ? La seconde réponse demande `name_en`/`name_ar` (ou `name_ui_*`) sur
  `subjects`, remplis par le contenu (dépôt privé), puis une migration additive et la
  lecture côté écrans — non tranché ici.
- `RECALL_NOT_ELIGIBLE_MESSAGE` reste le repli français de `getExercise` en mode Rappel
  (`quest.recall.ts`) quand `get_recall_questions` échoue ; à passer en code avec l'écran
  de chargement de la mission.
- `auth.tsx` : repli « élève » en dur dans `toastLinked` (chaîne JS, hors règle de lint).
- La frontière d'erreur racine et la ligne de diagnostic du tableau de bord montrent
  l'identité brute de l'erreur, à dessein (canal de diagnostic) : un code `RATE_LIMITED`
  peut y paraître tel quel.
- Les descriptions `head()` françaises des pages publiques (§6.4.5) restent, par la règle
  du robot sans cookie.

### 6.5 Signalements à d'autres axes

- **S4 (mise en page)** : à 360 px en arabe, la barre de navigation publique coupe
  « اختبار المستوى » (défilement de la barre, pas de la page).
- **S1** : `auth.errorGeneric`, `auth.oauthErrorPrefix` et les réponses du bot guard — la
  formulation définitive des clés que S1 ajoute revient à l'axe langue.
- **Tests** : `src/routes/__tests__/test-de-niveau-entry.test.tsx` a échoué une fois sous
  charge (vert seul et au passage suivant).

### 6.6 Écrans

Faits (visiteur) : accueil, programme, niveau, matière, chapitre, exercice public, extras, suivi,
connexion, inscription, test de niveau, confidentialité, conditions, 404, redirection du
tableau de bord — en FR, AR, EN à 360 px ; refaits en arabe après S5b et en anglais après
S5c (§6.1, §6.3).

**Faits (connecté) — session S4c, 2026-12-11.** Spec
[`e2e/captures/connected-screens.spec.ts`](../../e2e/captures/connected-screens.spec.ts) (projet
`authed-captures`, à la demande : `e2e-auth.yml` entrée `captures`, artefact
`captures-ecrans-connectes` de 3 jours — jamais dans le dépôt, il est public). Seize écrans ×
`fr`/`ar`/`en` × 360 px/1280 px : tableau de bord, carte du parcours, matière, cours du chapitre,
porte de quiz, mission en cours, résultat, boutique, paramètres (profil + notifications), bilan,
classement, arène, donjon, duel, examens, rapport parent. Contrôles automatiques sur chaque écran :
`<html dir>`, débordement horizontal, clé i18n brute, gabarit `{n}` non rempli, vocabulaire
payant (FR/EN/AR), erreurs de page/console/HTTP. Relecture humaine : captures du run 48736591189
(parcours `ecole-1ere-base`), plus une passe locale AR/EN/FR sur TEST en 8ᵉ. Second run, après les
correctifs : 48742878985, captures vertes (deux essais repris : attente `networkidle` désormais
bornée à 5 s).

| Constat                                                                                                                                                                                                                                                            | Écran                                     | Langues                  | État                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nom de la classe en français dans une phrase arabe ou anglaise : « أنت في 8ème année de base », « مراجعة 7ème année de base » (le serveur ne rendait que `name_fr`)                                                                                                | tableau de bord                           | ar, en                   | **corrigé** (#1439) — garde `dashboard-depth.test.ts`                                                                                                                  |
| Attributs de matière bruts : « VITALITE », « Mémoire », « Stratégie », « Polyvalence », « Exploration », « Richesse », « قيم » (en FR/EN)                                                                                                                          | tableau de bord, boutique (radar), niveau | ar, en (fr pour « قيم ») | **corrigé** (#1439) — garde `attributes.test.ts`                                                                                                                       |
| Classe de héros rendue par son CODE (« candidat ») au lieu de « مترشّح » / « Candidat Civil »                                                                                                                                                                      | classement                                | toutes                   | **corrigé** (#1441) — `heroClassLabel`, garde `hero-class.test.ts`                                                                                                     |
| « ←Next quest » / « ←Quête suivante » : la flèche pointe vers l'arrière quand la matière est en arabe et l'interface en FR/EN (l'écran hérite `dir="rtl"`, C-8)                                                                                                    | résultat                                  | fr, en                   | **corrigé** (PR de la trace S4c) — garde `quest-result-actions.test.tsx`                                                                                               |
| Articles de la boutique en français dans les trois langues (« Potion XP x2 », « Bouclier de Réessai », « Protege une serie quotidienne » sans accents) : `shop_items.name/description` n'ont qu'une langue                                                         | boutique                                  | ar, en (+ accents fr)    | **corrigé** (S5d : #1447 données, #1453 client) — pgTAP 123, `shop-item-locale.test.ts`                                                                                |
| Filtres du rapport parent en français (« 1ère année de base », « Culture générale », « Améliore ton français ») : libellés calculés en SQL depuis `name_fr`                                                                                                        | rapport parent                            | ar, en                   | **corrigé** (S5d, #1454) — pgTAP 125, `scope-label.test.ts`                                                                                                            |
| Unités « min » dans le rapport parent arabe (« 6 min »)                                                                                                                                                                                                            | rapport parent                            | ar                       | **reste** — déjà listé §6.4.3                                                                                                                                          |
| Libellés de quête dans la langue du CONTENU sous une interface d'une autre langue : porte de quiz entière en arabe en interface FR/EN, encart « لم تبلغ 80٪ المطلوبة » sur un résultat anglais, consigne « تظهر نتيجتك في نهاية الاختبار » sous « Réussis ≥ 80 % » | porte, mission, résultat                  | fr, en (matière arabe)   | **question** — choix de conception (`quest-labels.ts`, « libellés de quête dans la langue du contenu ») ; l'écran mêle deux langues. À trancher : interface ou contenu |
| « 200 نقاط الخبرة » (accord du nombre)                                                                                                                                                                                                                             | carte du parcours                         | ar                       | arbitrage n° 1 (pluriels) — au propriétaire                                                                                                                            |

Aucune clé brute, aucun gabarit non rempli, aucun débordement, aucun `dir` faux, aucune erreur
de console sur les 96 captures ; le seul « Premium » vu est le nom d'affichage du compte de test
semé « Premium Student » (classement) — donnée de banc, ignorée par la spec.

**À refaire** après chaque PR de langue : `gh api -X POST …/e2e-auth.yml/dispatches -f
ref=<branche> -F 'inputs[captures]=true'`, puis relire l'artefact (une planche par écran, le texte
rendu d'abord : c'est plus sûr que l'œil à 360 px).

## 7. Routines de run — quelle garde tient la langue

| Défaut                        | Garde                                                 | État                  |
| ----------------------------- | ----------------------------------------------------- | --------------------- |
| Clé manquante dans une langue | `tsc` (contrat `TranslationKeys`)                     | en place              |
| Mot banni du lexique          | `src/lib/i18n/__tests__/lexicon.test.ts`              | en place (FR, AR, EN) |
| Typographie française         | `src/lib/i18n/__tests__/typography.test.ts`           | en place (#1401)      |
| Typographie arabe             | même fichier                                          | en place (S5b)        |
| Typographie anglaise          | même fichier                                          | en place (S5c)        |
| Chaîne écrite en dur          | `local/no-hardcoded-jsx-text`                         | à écrire (§6.4)       |
| Vocabulaire payant            | test sur les catalogues                               | à écrire (§6.4)       |
| Poids des catalogues          | `scripts/check-bundle-budget.mjs` (CI, `build:check`) | en place              |
| Terme nouveau                 | `glossaire-interface.md` : l'ajouter avant la clé     | convention            |

Toute nouvelle clé i18n suit le glossaire et passe ces gardes ; une faute signalée par un
utilisateur (`content_reports`, `bug_reports`) se corrige avec la règle qui l'aurait vue.
