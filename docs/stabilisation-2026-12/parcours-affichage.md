# Stabilisation 2026-12 — Axe S4 : parcours de bout en bout, affichage & accessibilité

> État : **audit partiel, premier lot de corrections livré**. Rapport tenu à jour par la session
> S4 du chantier « Stabilisation & passage en mode run » (commande du 2026-12-02).
> Reprise : § 7.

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

Défauts de prod remontés par l'orchestratrice (journal Vercel), **à traiter en priorité au
redémarrage** : `quest.getSubject` « Cannot coerce the result to a single JSON object »
(24 occ., 23 utilisateurs) ; `quest.startExerciseSession` erreur `null` (12 occ.) ; P3
`parentReport.*ByCode` journalisé en `error` sur un code invalide.

Hors périmètre / à d'autres axes : mémoires d'appareil après changement de compte → S1.

## 4. Critères de sortie

| Critère                                                                     | État                                                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 100 % des parcours de la matrice, 3 langues × 3 formats                     | **non tenu** — matrice partielle (§ 2)                                          |
| Zéro erreur console / 4xx-5xx inattendue / lien mort sur les écrans visités | tenu sur les écrans visités après correctifs, sauf S4-06 (dev seulement)        |
| axe-core zéro _serious/critical_                                            | tenu sur les écrans visités après correctifs                                    |
| Zéro débordement à 360 px, LTR et RTL                                       | tenu sur les écrans visités (0 débordement relevé)                              |
| Matrice automatisée et verte                                                | **non tenu** — harnais de sonde en dehors de la suite ; spec e2e à écrire (§ 7) |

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

- Nightly : la spec de matrice (à écrire) en `public-anon` (écrans visiteurs × 3 langues ×
  3 formats, axe + débordement + console) et en `authed` (écrans élève).
- CI de PR : les gardes unitaires ajoutées (`authenticated-shell`, `forge-refused`,
  `quest-result-localized`) tournent dans `verify` ; aucun tier e2e ne garde une PR.

## 7. Reprise (pour une session neuve)

Dans cet ordre. Chaque correction voyage avec sa garde (test co-localisé ou e2e).

1. **Prod — `quest.getSubject` « Cannot coerce the result to a single JSON object »** (journal
   Vercel du projet de prod `prj_wxeRqEsB2l8tZdcb3WkTlG0p9nYV` : 24 occurrences, 23 utilisateurs,
   du 2026-11-12 au 2026-12-02). Un `.single()` reçoit 0 ou plusieurs lignes. Chercher le
   `.single()` dans `getSubject` (`src/features/quest/`), établir quel identifiant le déclenche
   (lien mort dans l'app ? URL de sitemap ? matière compilée en plusieurs sections ? robot ?) via
   les journaux (l'orchestratrice a l'accès lecture), dire ce que l'élève voit, corriger la cause ;
   une matière introuvable doit rendre la page « introuvable » (`notFound()`), jamais une erreur.
2. **Prod — `quest.startExerciseSession` erreur `null`** (12 occurrences, 5 utilisateurs, depuis
   le 2026-09-03). L'élève qui ouvre une mission n'obtient pas de session : reproduire, dire ce
   qu'il voit, corriger, et faire porter au journal le vrai motif (aujourd'hui `null`).
3. **P3 — journal** : `parentReport.linkStudentByCode` et `getStudentReportByCode` journalisent en
   `error` un code d'alliance invalide, erreur de saisie attendue → `warn`/`info`.
4. **Symboles miroirs en RTL** : chercher dans `src/components/**` et `src/features/**` les
   `≥ ≤ < > → ←`, parenthèses et pourcentages codés en dur dans une phrase arabe (S5 a corrigé
   « ≥ 80٪ » du lecteur d'exercice) ; isoler les suites LTR (`src/shared/lib/bidi.ts`) ou passer
   par `rtl:` / icônes miroir. Vérifier en capture AR 360.
5. **Barre de navigation publique en arabe à 360 px** : l'onglet « اختبار المستوى » est coupé
   (constat de l'orchestratrice). Reproduire avec la sonde (`LOCALES=ar VPS=m SHOTS=1`), corriger
   sans débordement, garde e2e `public` (360 px, `ar`).
6. **Deux élèves successifs sur le même appareil** : aucun écran ne doit montrer à l'un une donnée
   de l'autre. Les mémoires d'appareil (`na9ra.placement.v1`, `xp-scholars-suivi-code`,
   brouillons de quête) sont corrigées par S1 : ne pas y toucher, mais jouer le cas et signaler
   tout autre reste.
7. **S4-08 → S5** : `noXpReason()` en français codé en dur — câbler le composant quand les clés
   existent si S5 ne prend pas tout le fichier.
8. **Spec e2e de matrice** (§ 5, point 5), puis les parcours non joués du § 2 : quête notée
   complète (étoiles, sceaux), types numeric/ordering/matching/multi en AR mobile, garde
   d'exercice, parent (lien, `/suivi`, suivi quotidien, objectifs), test de niveau complet →
   bilan → partage, signalements, notifications, admin en fumée, thème sombre.
