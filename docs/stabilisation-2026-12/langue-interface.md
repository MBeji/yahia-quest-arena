# Stabilisation 2026-12 — axe S5 : langue et légitimité de l'interface

> Rapport d'axe du chantier « Stabilisation & passage en mode run » (commande du propriétaire,
> 2026-12-02). Session S5, close le 2026-12-05 sur consigne (« une session qui a fini sa mission
> se clôture ») : **la relecture est faite dans les trois langues, le français est corrigé et
> gardé (#1401) ; l'arabe l'est aussi (session S5b, 2026-12-06 — [§6.1](#61-arabe--livré-session-s5b-2026-12-06)) ;
> l'anglais et le hors-catalogue sont à appliquer** depuis les listes versionnées ici. La section [Reprise](#6-reprise--ce-quune-session-neuve-fait-sans-relire) dit
> comment, sans refaire la relecture.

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

| Langue         | Lignes relues | Passes | Constats bruts | Retenus après arbitrage  | État                         |
| -------------- | ------------- | ------ | -------------- | ------------------------ | ---------------------------- |
| Français       | 2 035 clés    | 2      | 168 + 237      | 196 + 292 typographiques | **appliqué** (#1401)         |
| Arabe          | 2 035 clés    | 2      | 405 + 313      | 281 + 160 = **441**      | **appliqué** (S5b, §6.1)     |
| Anglais        | 2 035 clés    | 1      | 165 + 87       | ≈ 200 (hors P3)          | constats bruts, à consolider |
| Hors catalogue | 9 surfaces    | 1      | 274            | à trier (voir §6.4)      | constats bruts               |

Les deux passes se recoupent largement : 118 clés communes en français, dont 80 avec la même
correction au mot près — c'est ce recoupement qui donne confiance dans les constats.

**Ce qui était déjà propre, vérifié** : 0 clé manquante (contrat typé), 0 interpolation
divergente entre langues, 0 chiffre arabo-indien, 0 ponctuation latine collée à de l'arabe, 0
débordement horizontal de page à 360 px sur les 15 écrans publics, lexique « donjon /
classement / code alliance » tenu par `lexicon.test.ts`.

## 3. Constats par classe

### 3.1 P0 — écran d'entrée ou texte qui trompe

| Classe                 | Langue     | Où                                                                                 | Avant                                                                     | Après                                       | État        |
| ---------------------- | ---------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- | ----------- |
| Symbole inversé en RTL | AR         | `quest.quizContract`, `public.subject.quizContract`                                | « انجح بـ ≥ {pct}٪ » — s'affiche « ≤ 80٪ » : l'élève lit « au plus 80 % » | « … {pct}٪ على الأقل »                      | fait        |
| Parent tutoyé          | FR         | `auth.allianceCodeHint`                                                            | « Entre le code de ton enfant… »                                          | « Entrez le code de votre enfant… »         | fait        |
| Parent tutoyé          | FR         | `parentDaily.scopeExcluded`                                                        | « Bascule sur « Tout » »                                                  | « Passez sur « Tout » »                     | fait        |
| Parent au singulier    | AR         | ≈ 45 clés (rapport parent, bloc famille de l'accueil, test de niveau)              | « طفلك », « تابع »                                                        | pluriel de politesse, « ابنكم »             | fait        |
| Faux ami               | AR         | `auth.heroNameLabel`                                                               | « الاسم أو الكنية » (kunya)                                               | « الاسم أو اسم مستعار »                     | fait        |
| Nom compté faux        | FR, AR, EN | `parentDaily.q1Yes`, `placement.summary.correctOf`, `dashboard.weeklyRecapStars`   | « {exercises} exercices » → « 1 exercices »                               | « Exercices : {exercises} »                 | FR, AR fait |
| Calque                 | EN         | accueil : `public.landing.heroSubtitle`, `proofExercisesTitle`, `familleFeatPrint` | « corrected exercises », « school bulletin »                              | « exercises with answers », « report card » | à appliquer |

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

| Critère                                                                                        | État                                                                                                    | Preuve                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 100 % des chaînes visibles relues dans les trois langues, double passe en arabe et en français | **tenu** pour les catalogues ; hors catalogue : une passe                                               | fichiers de constats, 2 035 clés par passe |
| Zéro faute connue restante                                                                     | **non tenu** — tenu en français et en arabe ; ≈ 200 corrections anglaises restent à appliquer           | §6                                         |
| Zéro clé manquante, zéro repli de langue                                                       | tenu pour les catalogues ; **non tenu** hors catalogue (messages serveur, pages légales)                | §3.5                                       |
| Zéro chaîne visible écrite en dur                                                              | **non tenu** — 264 relevées, dont 123 dans les pages légales et ≈ 110 dans les consoles admin           | §3.5                                       |
| Glossaire versionné et respecté                                                                | versionné ; respecté en français et en arabe (gardé par test)                                           | `glossaire-interface.md`                   |
| Vingt écrans relus en capture dans les trois langues                                           | **non tenu** — 15 écrans publics faits, aucun écran connecté                                            | §6.6                                       |
| Gardes automatiques dans le gate et vertes                                                     | français et arabe : tenu (`typography.test.ts`, `lexicon.test.ts`) ; anglais, chaînes en dur : à écrire | §6.5                                       |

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
- Captures des écrans connectés en arabe — §6.6.

### 6.3 PR anglaise — à consolider puis appliquer

1. Source : `en-app.json` (165) et `en-rest.json` (87), une seule passe. Politique déjà
   écrite : `politique-consolidation-en.md` (variante britannique, lexique, pluriels, octets).
2. Produire `en-final.json` (une entrée par clé, P3 et `sure:false` écartés sauf confirmation),
   le vérifier comme les listes arabes, l'appliquer avec `appliquer.cjs`.
3. Contrainte d'octets : les clés `parent:*` doivent **perdre** au moins 150 octets au total.
4. Garde : bloc « anglais » dans `typography.test.ts` (` %`, `’`, `«`, `program\b`, `\bmath\b`,
   `Log in`).

### 6.4 PR hors catalogue — par ordre de gravité (`surfaces.json`, `surfaces.md`)

1. **Messages serveur affichés bruts** : le modèle existe (`RATE_LIMITED_CODE`,
   `parentCodeErrorLabel`, `userFacingError` dans `src/shared/lib/error-message.ts`) — passer
   les ≈ 137 messages par un code stable traduit côté client, ou au minimum faire appeler
   `userFacingError` par les composants qui rendent `error.message` (liste en §2 de
   `surfaces.md`). Coordonner avec l'axe S1, qui touche les mêmes chemins.
2. ~~`src/features/quest/no-xp-reason.ts`~~ — fait (S5b, `progress.noXp.*`).
3. Rapport parent : `report-content.tsx:126` (libellé de classe de héros via
   `t.dashboard.heroClasses`), `:139`, `:411`, `:735` et `insights/kpis.ts:95,105` (unités).
4. `push-copy.ts:77,110,128,194` (accords arabes, parent au pluriel) — le fichier a déjà
   `arCount`.
5. `quest.$exerciseId.tsx:60` → `pageTitle(…)` ; titres de `/niveau`, `/matiere` (nom de
   parcours localisé par `parcoursName()`, marque par `BRAND`) ; titre propre pour la 404.
6. « Premium » en dur : `subject-path-card.tsx:90`, `quest.server.ts:47,50`.
7. Pages légales : 34 insécables ; traduction selon l'arbitrage n° 2.
8. **Règle de lint** `local/no-hardcoded-jsx-text` (modèle : `scripts/lint/eslint-rules/`,
   testée par `RuleTester`) : texte JSX et attributs `aria-label`, `title`, `placeholder`,
   `alt` littéraux contenant deux lettres ; liste blanche : la marque, « XP », les fichiers
   `admin.*`, `*-admin.tsx`, `return-block.tsx`, et les pages légales tant qu'elles ne sont pas
   traduites. La faire naître verte.
9. Garde du vocabulaire payant sur tous les catalogues (liste blanche :
   `subscription.purchase`, `ai.consentProvider`, `ai.sectionDesc`).

### 6.5 Signalements à d'autres axes

- **S4 (mise en page)** : à 360 px en arabe, la barre de navigation publique coupe
  « اختبار المستوى » (défilement de la barre, pas de la page).
- **S1** : `auth.errorGeneric`, `auth.oauthErrorPrefix` et les réponses du bot guard — la
  formulation définitive des clés que S1 ajoute revient à l'axe langue.
- **Tests** : `src/routes/__tests__/test-de-niveau-entry.test.tsx` a échoué une fois sous
  charge (vert seul et au passage suivant).

### 6.6 Écrans

Faits : accueil, programme, niveau, matière, chapitre, exercice public, extras, suivi,
connexion, inscription, test de niveau, confidentialité, conditions, 404, redirection du
tableau de bord — en FR, AR, EN à 360 px. À faire : tableau de bord, parcours, quête, donjon,
duel, classement, boutique, paramètres, rapport parent, examens — les secrets du projet de TEST
n'existent que dans GitHub Actions : écrire une spec de capture et lancer `e2e-auth.yml` sur
la branche, puis relire les captures de l'artefact. Refaire les quinze publics après les PR
arabe et anglaise.

## 7. Routines de run — quelle garde tient la langue

| Défaut                        | Garde                                                 | État              |
| ----------------------------- | ----------------------------------------------------- | ----------------- |
| Clé manquante dans une langue | `tsc` (contrat `TranslationKeys`)                     | en place          |
| Mot banni du lexique          | `src/lib/i18n/__tests__/lexicon.test.ts`              | en place (FR, AR) |
| Typographie française         | `src/lib/i18n/__tests__/typography.test.ts`           | en place (#1401)  |
| Typographie arabe             | même fichier                                          | en place (S5b)    |
| Typographie anglaise          | même fichier                                          | à écrire (§6.3)   |
| Chaîne écrite en dur          | `local/no-hardcoded-jsx-text`                         | à écrire (§6.4)   |
| Vocabulaire payant            | test sur les catalogues                               | à écrire (§6.4)   |
| Poids des catalogues          | `scripts/check-bundle-budget.mjs` (CI, `build:check`) | en place          |
| Terme nouveau                 | `glossaire-interface.md` : l'ajouter avant la clé     | convention        |

Toute nouvelle clé i18n suit le glossaire et passe ces gardes ; une faute signalée par un
utilisateur (`content_reports`, `bug_reports`) se corrige avec la règle qui l'aurait vue.
