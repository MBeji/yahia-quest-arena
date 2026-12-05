# Stabilisation 2026-12 — Axe S4 : parcours de bout en bout, affichage & accessibilité

> État : **audit partiel, premier lot de corrections livré**. Rapport tenu à jour par la session
> S4 du chantier « Stabilisation & passage en mode run » (commande du 2026-12-02).
> Point de reprise : § 6.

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

**Non encore jouée** (§ 6) : quête notée jusqu'aux étoiles/sceaux, types numeric/ordering/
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
| Matrice automatisée et verte                                                | **non tenu** — harnais de sonde en dehors de la suite ; spec e2e à écrire (§ 6) |

## 5. Routines de run proposées

- Nightly : la spec de matrice (à écrire) en `public-anon` (écrans visiteurs × 3 langues ×
  3 formats, axe + débordement + console) et en `authed` (écrans élève).
- CI de PR : rien de plus (aucun tier e2e ne garde une PR aujourd'hui) ; les gardes unitaires
  ajoutées (`authenticated-shell`, `forge-refused`, `quest-result-localized`) tournent dans
  `verify`.

## 6. Point de reprise

1. Défauts de prod `quest.getSubject` et `quest.startExerciseSession` (prioritaires).
2. Spec e2e de matrice (`e2e/public-anon/matrice-affichage.spec.ts`, puis l'équivalent `authed`)
   réutilisant `expectNoSeriousA11yViolations` et `expectNoHorizontalOverflow`, dispatchée sur la
   branche via `e2e-auth.yml`.
3. Parcours non joués du § 2, dans l'ordre : quête notée complète (étoiles, sceaux), types de
   questions en AR mobile, garde d'exercice, parent, deux élèves sur un appareil, test de niveau
   complet, signalements, admin en fumée, thème sombre.
