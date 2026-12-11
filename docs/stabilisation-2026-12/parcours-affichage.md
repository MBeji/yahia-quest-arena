# Stabilisation 2026-12 — Axe S4 : parcours de bout en bout, affichage & accessibilité

> État : **audit partiel, premier lot de corrections livré ; erreurs de prod `quest` traitées
> (S4b, 2026-12-06, § 3 bis) ; matrice des parcours automatisée et jouée chaque nuit (S4c,
> 2026-12-11, § 8) ; écrans du visiteur relus × 3 langues, parcours sans matière et deux
> élèves successifs joués (S4d, 2026-12-11, § 9)**. Rapport tenu à jour par les sessions S4 puis S4b du chantier
> « Stabilisation & passage en mode run » (commande du 2026-12-02). Reprise : § 7.

## 1. Méthode

- **Base** : nightly `Nightly tests` vert sans interruption depuis le 2026-11-26 (e2e public,
  e2e authentifié, pgTAP, perf) — la suite e2e existante (`e2e/public`, `e2e/public-anon`,
  `e2e/authed`) passe ; elle ne joue toutefois qu'**une** langue (FR) et **un** format (bureau)
  pour l'essentiel, sans axe-core ni contrôle de débordement sur la plupart des écrans.
- **Sonde** : un harnais Playwright (Chromium préinstallé) visite chaque écran en
  **FR / AR (RTL) / EN** × **360×740 / 768×1024 / 1280×800** et relève, par écran :
  statut HTTP, `<html dir lang>`, erreurs console et `pageerror`, réponses ≥ 400 et requêtes en
  échec, axe-core (WCAG 2 A/AA, impact _serious_/_critical_), débordement horizontal avec les
  éléments fautifs, capture pleine page.
- **Cible** : serveur de dev local branché sur le projet Supabase de **TEST**
  (`pqegdnwdtbjtplcthxyp`, clé publiable). Parcours connectés : trois comptes d'audit créés sur
  TEST seulement (`s4.audit.{student,fresh,parent}@e2e.xpscholars.test`), aucun en prod. La prod
  n'a été sondée qu'en visiteur anonyme, en lecture.

## 2. Matrice jouée (au 2026-12-02)

| Parcours                      | Écrans                                                                                                                                                    | Langues × formats           | Résultat                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| Visiteur                      | accueil, niveau, matière, chapitre (cours), exercice public, test de niveau (entrée), programme, extras, suivi, conditions, confidentialité, auth, 404 ×2 | 3 × 3                       | ✓ sauf S4-04 (contraste sommaire du cours) et S4-06 (hydratation du cours, P2) ; 404 attendus |
| Élève sans parcours           | dashboard, onboarding, parcours, thèmes, boutique, classement, arène, bilan, paramétrage, matière, cours, examens, donjon, duel                           | FR/AR × mobile, FR × bureau | ✗ **S4-01** (boucle de redirection) — corrigé                                                 |
| Accueil (assistant)           | intention → classe → célébration                                                                                                                          | AR 360, FR 360              | ✓ (miroir RTL des étapes et flèches correct)                                                  |
| Élève avec parcours (8ᵉ)      | dashboard, parcours, thèmes, matière, cours, quête, arène, boutique, classement, bilan, paramétrage, examens, donjon, duel, forge, extras                 | 3 × 3 (144 écrans)          | 115/144 propres ; reste S4-02, S4-03, S4-04, S4-05 — corrigés                                 |
| Quiz de compréhension complet | porte → 5 questions → résultat                                                                                                                            | AR 360                      | ✓ fonctionnel, axe et débordement OK ; **S4-07**, **S4-08** sur l'écran de résultat           |

**Non encore jouée** (§ 7) : quête notée jusqu'aux étoiles/sceaux, types numeric/ordering/
matching/multi en RTL mobile, rappel actif, garde d'exercice (plein écran, sorties), donjon et
duel joués, examen blanc, achat boutique/inventaire, programme du jour, export/suppression de
compte, parent (lien, `/suivi`, suivi quotidien, objectifs), signalements, notifications,
consoles admin, deux élèves successifs sur le même appareil, test de niveau complet → bilan →
partage, thème sombre.

## 3. Constats

| Id    | Grav.  | Écran                                                                    | Langue | Format           | Constat (preuve)                                                                                                                                                                                                                                                                                    | Correction                                                                                                                              | État             |
| ----- | ------ | ------------------------------------------------------------------------ | ------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| S4-01 | **P1** | tout écran élève hors `/dashboard` (`/parcours`, `/boutique`, `/bilan`…) | toutes | tous             | Élève connecté **sans parcours** : `/onboarding?redirect=/parcours?redirect=…` s'imbrique jusqu'à « Maximum update depth exceeded ». La garde d'accueil lisait l'écran rendu (encore `/parcours`) et la requête de l'adresse visée (déjà `?redirect=`). Reproduit sur TEST, code identique en prod. | `_authenticated.tsx` : la garde attend que l'adresse et l'écran rendu concordent ; test `authenticated-shell` (rouge sans le correctif) | corrigé, PR S4   |
| S4-02 | P2     | `/boutique` (collection de badges)                                       | toutes | tous             | axe `color-contrast` : carte verrouillée en `opacity-80` → rareté 3,2:1, condition 4,0:1 ; rareté « légendaire » 4,4:1 en 12 px                                                                                                                                                                     | opacité sur la seule médaille ; `--rarity-legendary` clair 0.58 → 0.54                                                                  | corrigé          |
| S4-03 | P2     | `/dashboard` (« plus longue série »)                                     | EN     | tablette, bureau | axe `color-contrast` 4,07:1 sur le dégradé de la carte héros                                                                                                                                                                                                                                        | `text-foreground/80`                                                                                                                    | corrigé          |
| S4-04 | P2     | cours (`/chapitre`, `/lesson`) — sommaire                                | toutes | tous             | axe `color-contrast` 2,56:1 : numéros `opacity-60`                                                                                                                                                                                                                                                  | opacité retirée                                                                                                                         | corrigé          |
| S4-05 | P2     | `/forge` (refusée)                                                       | toutes | tous             | React « Cannot update a component while rendering » : `navigate()` appelé pendant le rendu                                                                                                                                                                                                          | redirection dans un effet ; test `forge-refused` (rouge sans le correctif)                                                              | corrigé          |
| S4-06 | P2     | cours (`/chapitre`, `/lesson`)                                           | toutes | tous             | Hydratation : le HTML du cours rendu au serveur n'a pas les figures SVG (`sanitizeSvg` échoue fermé sans DOM) ; le client les ajoute. En prod : pas d'erreur visible, la figure apparaît à l'hydratation (saut de mise en page).                                                                    | — (sécurité : l'échec fermé est voulu)                                                                                                  | listé → S2 (CLS) |
| S4-07 | **P1** | résultat de quête/quiz ; en-tête `/parcours`                             | AR, EN | tous             | Classe (« CANDIDAT »), nom de badge (« Première Quête ») et rareté (« COMMON ») affichés **bruts** depuis la base alors que les libellés existent dans les catalogues                                                                                                                               | `quest-result-screen.tsx`, `journey-header.tsx` ; test `quest-result-localized` (rouge sans le correctif)                               | corrigé          |
| S4-08 | **P1** | résultat de quête/quiz (« aucune XP »)                                   | AR, EN | tous             | `noXpReason()` (`features/quest/no-xp-reason.ts`) renvoie 5 phrases **codées en dur en français** (« ⏱️ Trop rapide — aucune XP… »)                                                                                                                                                                 | nécessite 5 clés de catalogue                                                                                                           | **→ S5**         |
| S4-09 | P2     | lecteur d'exercice (en-tête du quiz)                                     | AR     | tous             | « ≥ 80٪ »                                                                                                                                                                                                                                                                                           | déjà relevé par S5                                                                                                                      | → S5             |

Défauts de prod remontés par l'orchestratrice (journal Vercel) : traités par S4b, § 3 bis.

## 3 bis. Erreurs de production `quest` (S4b, 2026-12-06)

| Id     | Grav. | Défaut (journal Vercel)                                                                                           | Cause prouvée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Ce que voyait l'utilisateur                                                                                                                                                                                                                                  | Correction (garde)                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ----- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S4b-01 | P2    | `quest.getSubject` « Cannot coerce the result to a single JSON object » — 24 occ., 23 utilisateurs, 11-12 → 12-02 | **Une adresse `/matiere/<id inconnu>`.** `getSubject` lisait la matière par `.single()`, qui transforme « zéro ligne » en erreur PGRST116, journalisée en `error` par `failWithClientError`. Reproduit en prod le 2026-12-06 en visiteur : `GET /matiere/n-existe-pas` et `/matiere/math-9eme` → 404, et le journal Vercel porte à la seconde près `{"level":"error","message":"quest.getSubject","error":"Cannot coerce the result to a single JSON object"}`. **Pas** le sitemap (136 `/matiere/*`, exactement les 136 matières en base), **pas** la RLS (`subjects` lisible par tous), **pas** une matière en double (aucun id dupliqué), **pas** un lien mort de l'app (les 14 liens `/matiere/$subjectId` lisent un id en base ; aucun id orphelin dans les 13 colonnes `subject*` de la prod ; aucune matière retirée dans `content_releases`). Reste : des adresses venues de l'extérieur — robots, index ou liens anciens, saisie — d'où 23 « utilisateurs » pour 24 occurrences. | Au rendu serveur : déjà une vraie page 404 (`seedMatiere` → `checkSubjectExists` → `notFound()`), mais une erreur journalisée à chaque fois. En **navigation client** : « Impossible de charger cette matière » + « Réessayer », qui ne pouvait pas aboutir. | `getSubject` : `.maybeSingle()`, puis `notFound()` si la matière n'existe pas (la règle de `getChapterLesson`) ; la page affiche `CatalogueNotFound` (« Page introuvable », traduit FR/AR/EN) sans nouvel essai ; `checkSubjectExists`, devenu inutile, est retiré. Gardes : `quest-get-subject` (PGRST116 simulé), `catalogue-404`, `waiting-for-network` (navigation client) — rouges sans le correctif. |
| S4b-02 | P2    | `quest.startExerciseSession` erreur `null` — 12 occ., 5 utilisateurs, depuis le 2026-09-03                        | **Des portes fermées journalisées comme des pannes.** Chaque jeton levé par la RPC `start_exercise_session` (`QUIZ_LOCKED`, `RECALL_LOCKED`, `RECALL_NOT_ELIGIBLE`, `PARCOURS_*`) passait par `failWithClientError(…, null, message)`, qui écrit `error` avec `errorMessage(null)` = `"null"`. La branche « aucune ligne » faisait de même, mais la RPC rend toujours une ligne (`RETURN QUERY`). En prod : **0 parcours premium** (les portes `PARCOURS_*` ne peuvent pas lever) et **1 seul** élève a joué en Rappel depuis le 2026-09-03 (8 sessions) — les 12 refus sont donc, pour l'essentiel, la porte du **quiz de compréhension** : une mission d'un chapitre dont le quiz n'est pas réussi (typiquement « mission suivante » qui franchit la fin d'un chapitre, ou un lien direct). Le parcours connecté n'apprend cette porte que par ce refus serveur : c'est le chemin prévu.                                                                                                | L'écran de verrou prévu (« Réussis d'abord le quiz de compréhension… », bouton vers le quiz, retour à la matière) — ou celui du Rappel. Pas de panne visible.                                                                                                | Un refus de porte se journalise en `info` (`quest.startExerciseSession: refused`, `{ signal, exerciseId, variant }`) ; une porte parcours, dormante en phase gratuite, en `warn` pour qu'on la voie si elle se rouvre ; une vraie erreur de la RPC garde `error` et son motif réel ; « aucune ligne » porte un motif explicite. Garde : `quest.test.ts` (4 cas, rouges sans le correctif).                 |
| S4b-03 | P3    | `parentReport.linkStudentByCode` / `getStudentReportByCode` en `error` sur un code invalide                       | `logCodeFailure` n'épargnait que le refus de cadence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Le message de saisie (inchangé).                                                                                                                                                                                                                             | Code reconnu (faux, inconnu, le sien, compte non parent, non élève) → `info` ; cadence → `warn` (inchangé) ; raison non reconnue → `error` avec son motif. Garde : `parent-report.test.ts`.                                                                                                                                                                                                                |

Hors périmètre, à noter : `/chapitre`, `/exercice` et `/niveau` suivaient déjà la règle
« absent = `notFound()` », sauf `submitAttempt` qui lit encore `exercises.mode` par `.single()`
(il dégrade en `null`, sans journaliser : pas de défaut observé).

Hors périmètre / à d'autres axes : mémoires d'appareil après changement de compte → S1.

## 4. Critères de sortie

| Critère                                                                     | État                                                                          |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 100 % des parcours de la matrice, 3 langues × 3 formats                     | **partiel** — 32/32 parcours disponibles joués, dont 15 de bout en bout (§ 8) |
| Zéro erreur console / 4xx-5xx inattendue / lien mort sur les écrans visités | tenu sur les écrans visités après correctifs, sauf S4-06 (dev seulement)      |
| axe-core zéro _serious/critical_                                            | tenu sur les écrans visités après correctifs                                  |
| Zéro débordement à 360 px, LTR et RTL                                       | tenu sur les écrans visités (0 débordement relevé)                            |
| Matrice automatisée et verte                                                | **tenu** — `e2e/matrix/`, nightly + dispatch (§ 8)                            |

## 5. Harnais

**Sonde** : [`scripts/e2e/sonde-matrice.mjs`](../../scripts/e2e/sonde-matrice.mjs) — outil d'audit
(pas un test, hors suite). Sortie : `results.json`, `links.json` (liens internes vus) et, avec
`SHOTS=1`, une capture pleine page par écran ; une ligne `✓`/`✗` par écran sur la sortie standard.

1. **Serveur local branché sur TEST** (jamais `.env`, qui peut pointer la prod) :
   ```bash
   export SUPABASE_URL=https://pqegdnwdtbjtplcthxyp.supabase.co VITE_SUPABASE_URL=$SUPABASE_URL
   export SUPABASE_PUBLISHABLE_KEY=<clé publiable TEST> VITE_SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE_KEY
   npx vite dev --host 127.0.0.1 --port 8080   # --host : l'écoute IPv6 par défaut échoue en session cloud
   ```
   La clé publiable s'obtient par le connecteur Supabase (`get_publishable_keys`, projet TEST) ou
   le tableau de bord. Le garde-fou anti-robot refuse un User-Agent `curl/` : la sonde envoie un UA
   de navigateur.
2. **Écrans visiteurs** :
   `OUT=/tmp/sonde ROUTES="/,/niveau/ecole-8eme-base,/matiere/math-8eme" CHROMIUM=/opt/pw-browsers/chromium node scripts/e2e/sonde-matrice.mjs`
   (`CHROMIUM` : en session cloud, la version de Playwright épinglée par le dépôt ne trouve pas
   son navigateur ; on lui donne le Chromium préinstallé). La langue passe par le cookie
   `xp-scholars-locale`.
3. **Écrans connectés** : il faut un compte sur **TEST**. Les secrets de TEST
   (`SUPABASE_SERVICE_ROLE_KEY`, `E2E_USER_PASSWORD`) ne vivent que dans GitHub Actions. Deux voies :
   demander à l'orchestratrice (ou au propriétaire) de créer un compte confirmé sur TEST, ou —
   connecteur Supabase sur TEST seulement — l'insérer dans `auth.users` + `auth.identities` avec
   `crypt(<mot de passe>, gen_salt('bf'))` et `email_confirmed_at = now()` (c'est ce qu'a fait S4
   pour `s4.audit.{student,fresh,parent}@e2e.xpscholars.test` ; `fresh` n'a pas de parcours,
   `student` est en 8ᵉ). L'inscription par l'API publique refuse le domaine `.test`. Se connecter
   une fois par l'écran `/auth` dans Playwright, sauver `context.storageState()` dans un fichier,
   puis `STATE=<fichier>` pour la sonde.
4. **Identifiants de catalogue sur TEST** (requête utilisée) : `select p.id, s.id, (select c.id from
chapters c where c.subject_id = s.id limit 1), … from parcours p join subjects s on s.theme_id =
p.theme_id and s.grade_id is not distinct from p.grade_id` — p. ex. `ecole-8eme-base`,
   `math-8eme`, chapitre `9d3bf956-8c48-58da-be03-a90180c87d33`, exercice
   `7945f775-aa19-5d28-91ed-554e190bd5b2`.
5. **Automatiser** : la voie prévue est une spec e2e (`e2e/public-anon/`, `e2e/authed/`) qui
   réutilise `expectNoSeriousA11yViolations` (`e2e/helpers/a11y.ts`) et
   `expectNoHorizontalOverflow` (`e2e/helpers/viewports.ts`), poussée sur une branche puis jouée
   par `gh api -X POST repos/MBeji/yahia-quest-arena/actions/workflows/e2e-auth.yml/dispatches -f
ref=<branche>` (résultats et captures dans l'artefact du rapport Playwright).

## 6. Routines de run proposées

- Nightly : la matrice des parcours (`authed-matrix`, § 8) — fait (S4c) ; deux élèves
  successifs (`deux-eleves-meme-appareil`, tier authentifié) — fait (S4d).
- À la demande : les captures des écrans connectés (§ 8) et des écrans du visiteur (§ 9) ×
  3 langues × 360 px/bureau (`authed-captures`, entrée `captures`).
- CI de PR : les gardes unitaires ajoutées (`authenticated-shell`, `forge-refused`,
  `quest-result-localized`) tournent dans `verify` ; aucun tier e2e ne garde une PR.

## 7. Reprise (pour une session neuve)

Dans cet ordre. Chaque correction voyage avec sa garde (test co-localisé ou e2e).

1. ~~Prod — `quest.getSubject`, `quest.startExerciseSession` erreur `null`, P3
   `parentReport.*ByCode`~~ : **traités par S4b** (§ 3 bis). À la reprise, contrôler le journal
   Vercel de prod (une heure de rétention) : plus aucun `quest.getSubject` en `error` sur
   `/matiere/<inconnu>` ; les refus de porte apparaissent en `info`
   `quest.startExerciseSession: refused` avec leur `signal` — un `PARCOURS_*` en `warn` voudrait
   dire que le paywall dormant s'est rouvert.
2. **Symboles miroirs en RTL** : chercher dans `src/components/**` et `src/features/**` les
   `≥ ≤ < > → ←`, parenthèses et pourcentages codés en dur dans une phrase arabe (S5 a corrigé
   « ≥ 80٪ » du lecteur d'exercice) ; isoler les suites LTR (`src/shared/lib/bidi.ts`) ou passer
   par `rtl:` / icônes miroir. Vérifier en capture AR 360.
3. ~~**Barre de navigation publique en arabe à 360 px**~~ : **fait (S4d, § 9)** — coupé dans les
   trois langues, pas seulement en arabe.
4. ~~**Deux élèves successifs sur le même appareil**~~ : **joué (S4d, § 9)**, aucune fuite ; garde
   e2e `deux-eleves-meme-appareil.spec.ts`.
5. **S4-08 → S5** : `noXpReason()` en français codé en dur — câbler le composant quand les clés
   existent si S5 ne prend pas tout le fichier.
6. ~~**Spec e2e de matrice**~~ (faite, S4c, § 8), puis les parcours non joués du § 2 : quête notée
   complète (étoiles, sceaux), types numeric/ordering/matching/multi en AR mobile, garde
   d'exercice, parent (lien, `/suivi`, suivi quotidien, objectifs), test de niveau complet →
   bilan → partage, signalements, notifications, admin en fumée, thème sombre.

## 8. Matrice des parcours connectés — S4c (2026-12-11)

**Ce qui tourne.** [`e2e/matrix/parcours-matrix.spec.ts`](../../e2e/matrix/parcours-matrix.spec.ts),
projet Playwright `authed-matrix`. Au chargement, la spec lit le catalogue du projet **TEST**
(`loadParcoursMatrix`, `e2e/helpers/parcours-matrix.ts`) : chaque parcours `status = 'available'`
devient un test — aucune liste écrite à la main. Pour chacun, un élève **neuf** (compte jetable
`matrix.<parcours>@e2e.xpscholars.test`, recréé sans parcours à chaque run, service-role, TEST
seulement) :

1. se connecte et atterrit sur l'accueil (`/onboarding`, élève sans parcours) ;
2. s'inscrit depuis `/niveau/<parcours>` (« Choisir ce parcours », `data-testid="niveau-choose"`) —
   la base doit porter `current_parcours_id` ;
3. ouvre, **depuis son tableau de bord**, la première matière jouable, puis le cours du chapitre ;
4. lance la mission la plus courte du chapitre ; si la porte scolaire répond « quiz d'abord », il
   réussit le quiz de compréhension puis revient à la mission ;
5. la joue juste (≥ 4,5 s par question, plancher anti-farm) et voit son **résultat** (100 %), la
   **grille des gains** (`data-testid="quest-rewards"`) et son XP monter en base.

Tout le long, `watchPageHealth` (`e2e/helpers/page-health.ts`) refuse toute erreur de page, de
console, réponse HTTP ≥ 400 ou requête en échec. Deux tolérances nommées : S4-06 (hydratation du
cours, dev seulement) et les messages du pilote GL de Chromium headless. Bornée : un chapitre et une
mission par parcours ; ≈ 11 min à deux workers.

**Où, et pourquoi pas sur les PR.** Même job que la suite authentifiée (`e2e-auth.yml`, entrée
`parcours_matrix`, vraie au **nightly**, fausse par défaut au dispatch et pour `upgrade-guard`) :
même file unique sur la base de TEST, même reset de départ, et un rapport à part
(`playwright-report-matrix`, en échec). Pas sur les PR : aucun tier e2e n'y tourne, et la matrice
ne dépend pas du diff — elle coûterait onze minutes de navigateur par PR pour un signal que la nuit
donne aussi bien. Elle tourne même si la suite au-dessus rougit (`!cancelled()`).

**Ce qu'elle couvre réellement — 32 parcours disponibles en TEST, autant qu'en prod :**

- **15 joués de bout en bout** : `anglais`, `concours-6eme`, `concours-9eme`, `concours-bac-math`,
  `culture-generale`, `ecole-1ere-base`, `ecole-1ere-sec`, `ecole-2eme-base`, `ecole-3eme-base`,
  `ecole-4eme-base`, `ecole-5eme-base`, `ecole-7eme-base`, `ecole-8eme-base`, `francais`,
  `muscle-cerveau`.
- **17 sans aucun contenu en TEST**, couverts au niveau de leur page seulement (la page se lit,
  l'encart « bientôt » s'affiche, aucune inscription n'est offerte puisqu'il n'y a pas de matière) :
  `arabe`, `education-islamique`, `concours-bac-eco-gestion`, `concours-bac-info`,
  `concours-bac-lettres`, `concours-bac-sciences-exp`, `concours-bac-techniques`,
  `ecole-2eme-sec-eco-services`, `ecole-2eme-sec-info`, `ecole-2eme-sec-lettres`,
  `ecole-2eme-sec-sciences`, `ecole-3eme-sec-eco-gestion`, `ecole-3eme-sec-info`,
  `ecole-3eme-sec-lettres`, `ecole-3eme-sec-math`, `ecole-3eme-sec-sciences-exp`,
  `ecole-3eme-sec-techniques`. Aucun corpus n'a été chargé en TEST pour les combler (consigne).
  Leur contenu en **prod** n'a pas été vérifié : la lecture SQL de la prod a été refusée par le
  garde-fou de la session ; si ces parcours ont du contenu en prod, leur parcours élève n'est
  prouvé nulle part.

**Preuve.** Premier run (48736591189) : 32 verts, 1 rouge — `muscle-cerveau`, dont la mission
choisie n'offrait que des options-figures SVG (le robot répond par le texte) : limite du banc, pas
défaut produit ; le plan écarte désormais ces missions (`playableKey`). Run de preuve :
**run 48742878985 (dispatch sur `claude/stab-parcours-connecte`), étape « Run parcours matrix (S4c) » verte — 33 tests : le test de couverture, 15 parcours de bout en bout, 17 pages de niveau**.

**Défauts trouvés.** Aucun défaut de parcours (inscription, matière, cours, mission, résultat) sur
les 15 parcours garnis : aucune erreur de console ni réponse ≥ 400 inattendue. Les défauts relevés
l'ont été sur les **écrans connectés rendus** — langue, voir `langue-interface.md` § 6.6 (quatre
corrigés). Observation d'affichage, pas un défaut : la bulle IA verrouillée (`ai-launcher.tsx`, flottante par conception) recouvre un coin de contenu à 360 px.

**Captures** (même livraison) : [`e2e/captures/connected-screens.spec.ts`](../../e2e/captures/connected-screens.spec.ts),
projet `authed-captures`, entrée `captures` du dispatch — détail dans `langue-interface.md` § 6.6.

### Reprise S4c

1. Lire chaque nuit le verdict de l'étape « Run parcours matrix (S4c) » du nightly, pas seulement
   celui du job (`gh run view <id> --json jobs`). Un rouge : télécharger `playwright-report-matrix`.
2. Quand le catalogue de TEST gagne un parcours, la matrice le prend seule. Si un parcours en prod
   gagne du contenu qui n'existe pas en TEST, il reste en « page seulement » : le dire.
3. Restes : ~~traductions de la boutique et des filtres du rapport parent~~ (S5d, #1447, #1453, #1454),
   libellés de quête dans la langue du contenu (question au propriétaire), écrans visiteurs × 3 langues en `public-anon`, parcours non joués du § 2.

## 9. Écrans du visiteur, parcours sans matière, deux élèves — S4d (2026-12-11)

**Méthode.** Serveur local branché sur le projet de **TEST** (clé publiable seule), aucune
lecture ni compte en production. Deux passes : la sonde (`sonde-matrice.mjs`, 14 écrans ×
`fr`/`ar`/`en` × 360 px et 1 280 px = 84 écrans : console, HTTP, axe, débordement), puis une
spec de captures versionnée, relue planche par planche (FR | EN | AR à 360 px, puis bureau AR).

**Captures — ce qui tourne.** [`e2e/captures/visitor-screens.spec.ts`](../../e2e/captures/visitor-screens.spec.ts),
même contrat que les écrans connectés (projet `authed-captures`, `e2e-auth.yml` entrée
`captures`, artefact `captures-ecrans-connectes` sous `visiteur/`, jamais dans le dépôt) :
accueil, programme, niveau garni, niveau **publié sans matière**, matière, test de niveau,
connexion, inscription, mot de passe oublié, conditions, confidentialité, extras, suivi parent,
404 — identifiants lus en anonyme dans le catalogue de TEST. Les contrôles automatiques sont
partagés avec S4c dans [`e2e/helpers/screen-inspect.ts`](../../e2e/helpers/screen-inspect.ts),
qui gagne un contrôle optionnel, activé ici : **texte coupé** (un élément `overflow: hidden|clip` ou en ellipse dont le
texte dépasse — c'est lui qui a trouvé S4d-02). Une tolérance nommée : le vocabulaire payant des
pages légales (« ni abonnement, ni paiement, ni option payante » ; « nous recommandons une offre
payante » chez le fournisseur d'IA de la famille) — texte juridique, arbitrage n° 2 du propriétaire.

| Id     | Grav.  | Écran                                                | Langues    | Constat (preuve)                                                                                                                                                                                                                                                     | Correction (garde)                                                                                                                                                                                                                                                                                                                          | État                                 |
| ------ | ------ | ---------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| S4d-01 | P2     | barre publique, sous `xl` (tous les écrans visiteur) | fr, en, ar | À 360 px, le lien coupé par le bord de la rangée qui défile était « Test de niveau » — « Test de n… », « Placement te… », « اختبار المستو » —, la porte d'entrée partageable. Pas un débordement de page : une coupe voulue, tombée sur le mauvais lien.             | `public-header.tsx` : le test de niveau passe avant « Extras » dans la rangée du téléphone ; la coupe tombe sur « Extras ». Garde `e2e/public/public-nav-phone.spec.ts` (3 langues, texte du lien hors du fondu, rouge sans le correctif).                                                                                                  | corrigé                              |
| S4d-02 | P2     | matière (liste des missions), visiteur et connecté   | toutes     | À 360 px, chaque titre de mission finissait en ellipse : « 👑 تحدّي النخبة ⭐⭐⭐⭐: مسا… » — le visiteur ne savait plus ce que le chapitre travaille.                                                                                                               | `subject-hub.tsx` : `line-clamp-2` au lieu de `truncate` (la règle du titre de chapitre). Garde `subject-hub.test.tsx` (rouge sans le correctif) + contrôle « texte coupé » des captures.                                                                                                                                                   | corrigé                              |
| S4d-03 | **P1** | inscription (assistant d'accueil, « J'explore »)     | toutes     | `arabe` (publié, **zéro matière**) était proposé comme les autres thèmes ; l'élève qui le prenait lisait « C'est parti ! Ton tableau de bord t'attend » et la règle d'or des chapitres. Rejoué sur TEST avec un compte d'audit.                                      | Règle unique `isParcoursOpen` (`program-families.ts`) : `available` ET au moins une matière. Un thème libre ne se propose qu'ouvert ; la célébration d'un parcours non ouvert est « Ta classe arrive » (Q-6). Gardes `onboarding-event.test.tsx`, `onboarding-celebration.test.tsx`, `program-families.test.ts` (rouges sans le correctif). | corrigé                              |
| S4d-04 | **P1** | tableau de bord d'un élève déjà inscrit dans `arabe` | toutes     | « Voies à conquérir » sur une grille vide, sans un mot, et « Continuer » répondait « Termine d'abord une quête de matière » — une quête qui n'existe pas. Même écran, préexistant, pour l'élève qui a pris une classe `coming_soon` (« Choisir cette classe », Q-6). | Encart « Contenu bientôt disponible → extras » écrit et vu sur TEST, puis **retiré** : le chunk `dashboard-` est à 37 743 o pour un budget de 37 888 (CI : ≈ 90 o de marge) ; l'encart coûte 143 o chargé à la demande, 262 o en ligne. Le budget ne se relève pas pour passer.                                                             | **reste** — décision du propriétaire |
| S4d-05 | P2     | niveau publié sans matière (`/niveau/arabe`)         | toutes     | « Choisis une matière pour lire le cours… » juste au-dessus de « Contenu bientôt disponible ». (L'inscription, elle, n'y était déjà pas offerte.)                                                                                                                    | `parcours-subjects.tsx` : la consigne ne s'affiche qu'avec des matières. Garde `parcours-subjects.test.tsx`.                                                                                                                                                                                                                                | corrigé                              |
| S4d-06 | P2     | programme, extras, page d'une année de lycée         | toutes     | Une classe ou un extra publié sans matière restait un lien vers une page vide ; sur la page d'une année de lycée, une section publiée vide aurait offert un vote que le serveur refuse (`toggle_parcours_interest` : `coming_soon` seulement).                       | Même règle : carte « Bientôt disponible », non cliquable, sans vote si le parcours n'est pas `coming_soon` ; le compte « N sections disponibles » ne compte que les ouvertes. Garde `parcours-catalogue.test.tsx` (3 cas, rouges sans le correctif).                                                                                        | corrigé                              |

**Vu, propre** (captures relues, aucun contrôle en défaut) : accueil, programme, niveau garni,
matière, test de niveau, connexion, inscription, mot de passe oublié, extras, suivi parent, 404 —
`<html dir>` juste, flèches miroir correctes en arabe (« ← مناظرة السنة 6 », retour « البرنامج → »),
aucune clé brute, aucun gabarit non rempli, aucun débordement, aucune erreur de console hors les 404
attendus, aucun contraste grave (axe). Pages légales en français dans les trois langues :
arbitrage n° 2 du propriétaire, inchangé.

**Le parcours `arabe`, surface par surface (après correctifs).** Accueil : n'en parle pas (la
section langues ne cite que français et anglais). Programme : absent (thème libre). Extras : exclu
à dessein (`ExtrasCatalogue`, inchangé). Page `/niveau/arabe` : « Contenu bientôt disponible »,
sans consigne ni inscription. Inscription : non proposé. Changement de parcours : il passe par
`/niveau` (« Choisir ce parcours » exige une matière) — impossible. Tableau de bord d'un élève
déjà inscrit : grille vide (S4d-04, reste). Le statut en base n'est pas touché.

**Deux élèves successifs sur le même appareil.** Joué sur TEST avec deux comptes d'audit aux
marques distinctes : (1) en rechargeant chaque écran ; (2) **sans rechargement** — déconnexion
depuis le paramétrage, connexion du second depuis l'accueil dans le même onglet, puis Parcours,
Programme, Arène, Hall, l'écran relu toutes les 100 ms. **Aucune donnée du premier** : la
déconnexion voulue vide le cache de requêtes (`resetQueries`) et oublie brouillons et tests de
niveau (S1, `account-memory.ts`) ; il ne reste en mémoire que `na9ra.visit` (dates de visite, rien
de personnel). Garde : [`e2e/authed/deux-eleves-meme-appareil.spec.ts`](../../e2e/authed/deux-eleves-meme-appareil.spec.ts)
(deux élèves jetables ; entre les deux connexions le serveur renomme le premier, si bien que son
ancien nom ne peut revenir que d'un cache).

**Reste.**

- **Question au propriétaire — le parcours `arabe`** : il est publié (`available`) sans aucune
  matière, en production comme au corpus privé. L'affichage ne le propose plus nulle part et dit
  « bientôt » à qui y est déjà inscrit. **Le repasser en « bientôt » (`coming_soon`) en base ?** Ce
  serait la vérité au statut ; c'est ta décision (une migration de données).
- **Question au propriétaire — S4d-04, le tableau de bord vide** : l'encart qui dit « contenu
  bientôt disponible » à un élève déjà inscrit dans `arabe` (ou dans une classe `coming_soon`) ne
  tient pas dans le budget du chunk `dashboard-` (marge ≈ 90 o en CI, coût 143 o). Relever ce budget
  à 38 Ko, ou repasser `arabe` en « bientôt » et accepter l'écran actuel des classes `coming_soon` ?
  Le correctif est prêt à reprendre (rapport ci-dessus) ; aucune nouvelle inscription ne peut plus
  mener à cet écran.
- **Texte coupé sur les écrans connectés** (le contrôle neuf, essayé sur les captures S4c, run 48811519392) : description de la carte Duels au tableau de bord à 360 px (« Défie un adversaire
  de ton parco… », fr/en) ; titre du chapitre voisin dans le cours (« الخطوط المفتوحة والمغلقة »,
  toutes langues) ; noms d'articles de la boutique (« Masque du Pharaon », « جرعة الخبرة الكبرى ×3 »).
  Non corrigés ici (écrans connectés, boutique chez S5d, chunk `dashboard-` à son budget) ; le
  contrôle n'est donc activé que pour les écrans du visiteur (`inspectScreen(…, { clipped: true })`)
  — l'activer sur les écrans connectés quand ces trois-là seront tranchés.
- `education-islamique` et les sections de lycée sont vides en **TEST** (pleines en prod) : en
  TEST la règle les affiche « bientôt ».
- Bulle IA flottante qui couvre un coin de l'encart à 360 px (déjà noté par S4c, par conception).
- La spec de captures du visiteur tourne au dispatch `captures` ; la garde des deux élèves dans le
  tier authentifié (nightly) ; la garde de la barre dans le tier public.
