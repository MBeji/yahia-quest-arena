# Stabilisation 2026-12 — axe S2 : Performance

> **Commande** (propriétaire, 2026-12-02) : qu'aucune page ni action ne soit lente pour un
> élève sur un téléphone moyen en 4G, aujourd'hui et à dix fois le volume. Zéro
> fonctionnalité : un changement corrige un défaut **mesuré** ou pose la garde qui
> l'empêche de revenir.
>
> **Session** `claude/stab-performance` (fille de l'orchestratrice du chantier). Mesures du
> 2026-12-02. Ce document complète [`docs/performance-audit.md`](../performance-audit.md)
> (§0 à §0-quater) : ce qui y est déjà traité est cité, pas refait.
>
> **Reprise S2b** `claude/stab-s2b-perf-mesures`, 2026-12-11 : les trois mesures jamais
> faites — valider un exercice (§4.5), l'INP du lecteur (§4.6), le CLS de l'accueil arabe
> (§4.7) — et le conseiller relu (§6).

## 1. Méthode

| Quoi                           | Comment                                                                                                                                                                                                                                                                   | Où                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Web Vitals de laboratoire      | `perf/runtime/measure-pages.mjs`, **étendue dans cette passe** : CLS, TBT, `--locale ar` (cookie de langue lu par le rendu serveur). Profil Lighthouse « slow 4G » : 150 ms de RTT, 1,6 Mbit/s, CPU ÷ 4, 360×740. Médiane de 3 chargements à cache froid, headless shell. | production, lecture seule (GET) |
| Temps des RPC                  | `pg_stat_statements` (cumul depuis le 2026-10-21), puis appels unitaires **dans une transaction `READ ONLY`**, l'élève le plus actif (357 tentatives), chronométrés par `clock_timestamp()` ; séries de 10 appels pour p50/p95                                            | production, lecture seule       |
| Plans, A/B, 10×                | chaîne de migrations rejouée sur PG 16 jetable (`PGTAP_KEEP=1 npm run db:test:local`), corpus synthétique aux proportions de la prod (**nouveau** [`scripts/perf/synthetic-corpus.sql`](../../scripts/perf/synthetic-corpus.sql), `-v scale=1` ou `10`)                   | local                           |
| Validation d'un exercice (S2b) | **nouveau** [`scripts/perf/submit-bench.sql`](../../scripts/perf/submit-bench.sql) : sessions ouvertes par la vraie porte, un appel par transaction, `\timing` ; `track_functions` pour la décomposition                                                                  | local                           |
| INP du lecteur (S2b)           | **nouveau** [`perf/runtime/measure-inp.mjs`](../../perf/runtime/measure-inp.mjs) : bundle de prod servi en local (`serve-dist.mjs`, extrait de `perf:budget`), faux Supabase à fixtures, Event Timing, CPU ÷ 4 et ÷ 6                                                     | local                           |
| Qui bouge (S2b)                | `--shifts` sur `measure-pages.mjs` et `perf:budget` : chaque décalage et ses sources                                                                                                                                                                                      | local et production (GET)       |
| Équivalence d'une réécriture   | **nouveau** [`scripts/perf/rpc-snapshot.sql`](../../scripts/perf/rpc-snapshot.sql) : sorties de 7 fonctions pour chaque élève × matière jouée et non jouée, avant et après, comparées à l'octet                                                                           | local                           |

Vérifié avant de comparer : les définitions des fonctions touchées sont **identiques** en
production et dans la chaîne rejouée (md5 de `prosrc`, 10 fonctions).

**Lire les millisecondes avec leur trajet.** Les pages sont mesurées depuis un conteneur
qui sort par un PoP américain (`iad1`) vers la fonction `arn1` : les poids, requêtes, CLS et
éléments LCP sont exacts, les temps sont un **majorant** de ce que voit un élève tunisien
servi par un PoP européen (§0-quater). Les temps de base locaux sont ceux d'une machine
≈ 5 à 10 × plus rapide que l'instance de production (voir S2-04) : ils ne se comparent
qu'entre eux.

## 2. Mesures « avant » (production, 2026-12-02)

### 2.1 Pages publiques — FR / AR

| Page                                 | TTFB FR / AR (ms) |  LCP FR / AR (ms) | CLS FR / AR | TBT FR / AR (ms) | Élément LCP     |
| ------------------------------------ | ----------------: | ----------------: | ----------: | ---------------: | --------------- |
| accueil `/`                          |         178 / 244 |       996 / 1 272 |       0 / 0 |        118 / 108 | `H1`            |
| choix de classe `/programme`         |         166 / 173 |       924 / 1 072 |       0 / 0 |          20 / 33 | `P`             |
| niveau `/niveau/ecole-7eme-base`     |         171 / 196 |       976 / 1 116 |       0 / 0 |          42 / 51 | `P`             |
| **matière** `/matiere/math`          |   **853 / 1 523** | 1 988 / **2 536** |       0 / 0 |          13 / 16 | chapeau `P`     |
| cours (math)                         |         461 / 507 |     1 764 / 1 824 |       0 / 0 |          22 / 38 | `H1`            |
| exercice (math)                      |         359 / 298 |     1 100 / 1 108 |       0 / 0 |          15 / 12 | pied de page ⚠️ |
| test de niveau                       |         218 / 202 |       972 / 1 100 |   0 / 0,068 |          85 / 52 | `P` / `H1`      |
| connexion `/login`                   |         446 / 450 |     1 260 / 1 296 |       0 / 0 |         170 / 61 | `SPAN`          |
| matière arabe `/matiere/arabic-7eme` |         576 / 533 |     1 632 / 1 572 |       0 / 0 |          80 / 25 | `P`             |
| cours arabe                          |         330 / 373 |     1 400 / 1 460 |       0 / 0 |          45 / 39 | `H1`            |
| exercice arabe                       |         300 / 324 |     1 064 / 1 104 |       0 / 0 |          18 / 55 | pied de page ⚠️ |

Tout tient le critère (LCP ≤ 2,5 s, CLS ≤ 0,1, TBT ≤ 300 ms, TTFB ≤ 800 ms) **sauf la page
matière** : TTFB 853 / 1 523 ms, LCP 2,5 s en arabe. ⚠️ Sur l'exercice, l'élément LCP est le
pied de page : l'énoncé arrive par un appel client après l'hydratation (rt-03, connu,
axe SEO) — le LCP mesuré y est donc optimiste.

### 2.2 RPC — appels unitaires, élève le plus actif

| RPC (ou sa partie lente)                          | Production (ms) | Ce qui coûte                                                                                                                                                  |
| ------------------------------------------------- | --------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_recall_availability('math')`                 |     433 – 1 472 | `is_question_recall_eligible(q)`, plpgsql à une douzaine de regex, sur chaque question des 371 missions — à chaque visite de la page matière, anonyme compris |
| `_daily_report_with_scopes` (7 j / 30 j, « all ») |   3 279 / 3 295 | ↓ ses parties                                                                                                                                                 |
| · `student_chapter_gaps(élève, NULL, 3)`          |           2 276 | sous-requête corrélée chapitres × missions + `mission_is_counted` par mission du catalogue                                                                    |
| · `student_subject_stars(élève, NULL)`            |     974 – 1 042 | `chapter_star_rungs` (donc `mission_is_counted`) par chapitre du catalogue                                                                                    |
| · `_student_daily_report_json`                    |             471 | couverture par matière (même chaîne)                                                                                                                          |
| `_student_report_json` (rapport par code)         |     992 – 1 095 | couverture calculée sur **les 136 matières** (1 073 ms) alors que seules les matières travaillées s'affichent (148 ms)                                        |
| `get_subject_progress('math')`                    |       125 – 503 | `chapter_star_live`, `chapter_star_rungs` ×2, `mission_is_counted` par mission, même non jouée                                                                |
| `get_user_subject_stars(NULL)`                    |   1 033 – 1 042 | = `student_subject_stars`                                                                                                                                     |

En série (10 appels, même backend, au chaud), p50 / p95 en ms : `get_daily_plan` 3 / 9,
`get_my_weaknesses` 2 / 3, `get_learning_frontier` 62 / 66, `get_study_report` 75 / 84,
`list_placement_subjects` 53 / 56, `get_placement_subject` 30 / 31,
`get_my_competency_map` 0 / 15, `get_remediation_path` 0 / 3. Mais le **premier** appel
d'un backend coûte jusqu'à 15 × plus (frontier 992 ms, liste du test de niveau 1 955 ms) :
voir S2-04 et S2-05. Les moyennes de `pg_stat_statements` (frontier 672 ms, placement
919 ms…) mélangent ces premiers appels, d'anciennes définitions (cumul depuis le 21/10) et
la variance du processeur.

## 3. Constats

Gravité selon la commande : P0 l'élève ne peut pas entrer/jouer ou perd une donnée ·
P1 défaut visible qui entame la confiance (page > 4 s sur mobile) · P2 mineur · P3 cosmétique.

| Id        | Grav.                 | Constat (preuve)                                                                                                                                                                                                                                                                                                                                            | Correction                                                                                                                                                                                                                                                         | État                                    |
| --------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| **S2-01** | P1                    | Page matière : TTFB 853 / 1 523 ms, LCP 2,5 s (AR) — `get_recall_availability` 0,43-1,47 s par visite (§2.2). Déjà vu le 2026-11-13 (rt-08), jamais traité                                                                                                                                                                                                  | migration `20261202140000` §1 : éligibilité calculée **à l'écriture** (`question_recall_eligibility`, trigger sur `questions`) ; la fonction d'éligibilité reste la seule définition. Local : 34-40 → 0,8-3 ms                                                     | ✅ #1404, en prod le 2026-12-05         |
| **S2-02** | P1                    | Rapports parent : quotidien 3,3 s, par code 1,0-1,1 s (§2.2) — au-delà du critère « aucune RPC > 1 s, rapports parent compris »                                                                                                                                                                                                                             | même migration §2-§6 : appels par mission/chapitre gardés par « l'élève a-t-il une tentative ici ? » ; jointure agrégée au lieu de la sous-requête corrélée ; couverture sur les matières travaillées                                                              | ✅ #1404, en prod le 2026-12-05         |
| **S2-03** | P2                    | Hub matière `get_subject_progress` 125-503 ms, `get_user_subject_stars` : même cause                                                                                                                                                                                                                                                                        | même migration §3, §5 (et la somme des barreaux lue dans `rungs` au lieu d'un 2ᵉ appel — reliquat db-01)                                                                                                                                                           | ✅ #1404, en prod le 2026-12-05         |
| **S2-04** | P2                    | Instance de base : Postgres 17, `shared_buffers` 224 Mo, `max_connections` 60 — taille Micro/Nano, processeur partagé. Même requête, même backend : 1 106 puis 433 ms ; `list_placement_subjects` 16 ms seul, 333 ms dans une série                                                                                                                         | aucune côté code (décision de coût) ; le remède durable est de ne plus dépendre du processeur — ce que fait la migration                                                                                                                                           | 📋 au propriétaire (via orchestratrice) |
| **S2-05** | P2                    | Premier appel d'une connexion PostgREST neuve : compilation plpgsql + caches de catalogue, ≈ 1 s sur les RPC profondes (frontier 992 ms vs 62 ms ensuite). PostgREST garde 10 connexions, la plus jeune avait 55 s                                                                                                                                          | réglage de plateforme (durée de vie des connexions inactives de PostgREST) ; chaque RPC allégée réduit aussi ce surcoût                                                                                                                                            | 📋 axe Exploitation (R1)                |
| **S2-06** | P2                    | 18 clés étrangères vers le **contenu** sans index : chaque question/mission/chapitre supprimé par l'application du contenu balaie `question_attempts`, `attempts`… en entier, sous verrou (prod : `DELETE FROM questions …` 1,6 s) — le coût d'une publication grandit avec le nombre d'élèves                                                              | migration `20261202150000` : 18 index                                                                                                                                                                                                                              | ✅ #1404, en prod le 2026-12-05         |
| **S2-07** | P2                    | Rapport parent : périmètre par défaut « all » = **tout le catalogue**, toutes classes (`parent-report.server.ts`, `default("all")`) : son coût suit la taille du catalogue, pas l'enfant. Après correction : 145 ms (×1) → 467 ms (×10) en local                                                                                                            | c'est un choix de produit (que montrer par défaut au parent) — hors périmètre, routé                                                                                                                                                                               | 📋 S4 / propriétaire                    |
| S2-08     | P2                    | Exercice : l'énoncé n'est pas dans le HTML (rt-03), le LCP réel est après l'appel client                                                                                                                                                                                                                                                                    | axe SEO (rt-03)                                                                                                                                                                                                                                                    | 📋 connu, déjà routé                    |
| S2-09     | P3                    | Conseiller Supabase : 25 index jamais utilisés, 30 autres FK sans index, 33 politiques RLS permissives multiples                                                                                                                                                                                                                                            | expliqués §6                                                                                                                                                                                                                                                       | ✅ expliqué                             |
| S2-10     | P3                    | Accueil en arabe, bundle de prod en local : CLS **0,091** stable (FR : 0,032), à 0,009 du critère — un décalage propre à l'arabe (police ou mise en page RTL), invisible depuis la prod le 2026-12-02 (0,000)                                                                                                                                               | **cause nommée le 2026-12-11 (§4.7)** : un artefact du banc hermétique — sans base, l'appel des chiffres du catalogue échoue et la bande de preuve se retire, la porte du test de niveau remonte dans l'écran. En prod : 0,000 (re-mesuré). Aucune police en cause | ✅ expliqué (S2b)                       |
| **S2-11** | P1 (hors axe, confié) | Cron des rappels push en échec à chaque passe depuis le 2026-11-13 : `web-push` 4.0 est ESM sans export par défaut, `push-sender` lisait `mod.default` ; le chunk serveur n'exportait que `WebPushError`. Les tests simulaient l'ancienne forme                                                                                                             | exports nommés + test contre le vrai paquet (rouge sur l'ancien code avec l'erreur de prod)                                                                                                                                                                        | ✅ PR #1400                             |
| **S2-12** | P2                    | Valider un exercice (`submit_exercise_attempt`) coûte l'**historique de l'élève** : le trigger `record_competency_belief` cherche « cette session a-t-elle déjà évalué la compétence ? » sur `question_attempts` filtré par `user_id` + `session_id`, seul `user_id` est indexé. Historique ×10 : p95 local 17 → 86 ms, ≈ 430-860 ms estimés en prod (§4.5) | migration `20261211150000` : index `question_attempts (session_id)` ; aucune fonction réécrite. Même banc : p95 12 ms, plat                                                                                                                                        | ✅ #1448, en prod le 2026-12-11         |

## 4. Corrections et preuves

### 4.1 La migration `20261202140000_perf_rpc_cost_follows_activity.sql`

Une cause, trois formes (en-tête de la migration) : une valeur dérivée du contenu
recalculée à chaque visite ; une fonction par mission ou par chapitre appelée sur tout le
périmètre, y compris là où l'élève n'a jamais joué ; une sous-requête corrélée sur une CTE.

- **Aucun prédicat recopié.** Là où l'élève a joué, c'est toujours `mission_is_counted`,
  `chapter_star_live`, `chapter_quiz_cleared` qui répondent. Les gardes sont des `CASE`
  (ordre d'évaluation garanti) dont la branche « non touché » rend ce que la fonction aurait
  rendu par construction (une mission sans tentative ne compte pas ; un chapitre sans
  tentative a une étoile vivante nulle ; son quiz n'est franchi que s'il ne gate pas).
- **Aucun `ALTER TABLE questions`** : pas de verrou ACCESS EXCLUSIVE ni de rechargement de
  schéma PostgREST bloqué derrière (panne du 2026-12-02,
  [`pieges-du-code.md`](../agents/pieges-du-code.md)). La table de cache, son index et le
  trigger prennent SHARE ROW EXCLUSIVE : les lectures passent pendant le remplissage
  (45 054 questions : 8 s en local, quelques dizaines de secondes estimées en prod).
- **Coût pour le pipeline de contenu** : l'insertion d'une question évalue son éligibilité
  une fois (≈ 0,2 ms local, ≈ 0,5 ms prod) ; une mise à jour ne la réévalue que si l'une des
  cinq colonnes lues a changé (trigger `WHEN`) — l'`ON CONFLICT DO UPDATE` du contenu
  ré-écrit tout, sans rien recalculer pour une question inchangée.

**Équivalence** (corpus ×1, 104 élèves, 403 couples élève × matière dont 208 jamais
ouverts, 2 281 tentatives couvrant quiz réussis et ratés, missions familiales, tentatives
précipitées, 3 sorties de fenêtre, Rappel) : **1 625 sorties, toutes identiques à l'octet**
avant et après, sauf `weekComparison` de `_student_report_json` sur 39 élèves — fenêtres
glissantes de 7 et 14 jours sur `clock_timestamp()`, instantanés pris à 15 min d'écart ;
ancienne et nouvelle version appelées **au même instant** : 0 écart sur 104.

### 4.2 Avant / après — base locale, mêmes requêtes

| Lecture                                           | ×1 avant | ×1 après |  ×10 avant | ×10 après |
| ------------------------------------------------- | -------: | -------: | ---------: | --------: |
| `get_recall_availability` (matière la plus jouée) |  34 – 40 |  0,8 – 3 |    54 – 60 |     1 – 4 |
| `get_subject_progress`                            |  46 – 47 |  23 – 37 |    37 – 48 |   33 – 39 |
| `student_subject_stars(élève, NULL)`              |      589 |  22 – 26 |      4 844 |        86 |
| `student_chapter_gaps(élève, NULL, 3)`            |  > 851 ¹ |       78 | **88 955** |       272 |
| `_student_report_json`                            |      — ² |  23 – 25 |      4 764 |        19 |
| `_daily_report_with_scopes` (7 j, « all »)        |  > 852 ¹ |      145 | **92 994** |       467 |
| instantané complet (1 625 sorties)                | 8 min 32 | 3 min 03 |          — |         — |

¹ mesuré sur la première version de la migration (gardes posées, sous-requête corrélée
encore là) : borne basse de l'avant. ² non isolé à ×1 ; en production 992 – 1 095 ms (§2.2).

À 10× (1 360 matières, 13 016 chapitres, 75 315 missions, 451 604 questions, 1 040 élèves,
19 367 tentatives), l'ancienne version rendait le rapport quotidien parent en **1 min 33 s**
sur une machine locale — plusieurs minutes, donc une erreur de délai, sur l'instance de
production. La tenue à 10× était le vrai enjeu de S2-02.

### 4.3 La migration `20261202150000_perf_content_fk_indexes.sql`

18 index sur les clés étrangères qui pointent vers `subjects`, `chapters`, `exercises`,
`questions` (liste et raison dans l'en-tête). Tables de quelques centaines à 2 000 lignes
aujourd'hui : création instantanée.

### 4.4 Après — production, 2026-12-05 (#1404 en ligne, `897a44a`)

Mêmes appels, même élève, même transaction `READ ONLY`. Cache : 47 036 / 47 036 questions,
18 index posés.

| Lecture                                     | Avant (2026-12-02) | Après — 1ᵉʳ appel | Après — série de 10 au chaud : moyenne / p95 / max |
| ------------------------------------------- | -----------------: | ----------------: | -------------------------------------------------: |
| `get_recall_availability('math')`           |        433 – 1 472 |                84 |                                        6 / 20 / 33 |
| `get_subject_progress('math')`              |          125 – 503 |             580 ³ |                                    103 / 109 / 114 |
| `get_user_subject_stars(NULL)`              |      1 033 – 1 042 |               190 |                                       60 / 61 / 62 |
| `student_chapter_gaps(élève, NULL, 3)`      |              2 276 |               117 |                                                  — |
| `_student_report_json` (rapport par code)   |        992 – 1 095 |               324 |                                       59 / 73 / 83 |
| `_daily_report_with_scopes` (7 j, « all »)  |              3 279 |               312 |                                    268 / 523 / 760 |
| `_daily_report_with_scopes` (30 j, « all ») |              3 295 |               240 |                                                  — |

³ premier appel d'une connexion neuve (S2-05) ; les dix suivants : 102 – 114 ms.

Pages matière (sonde du §1, 3 chargements, profil téléphone) :

| Page                   | TTFB FR / AR avant → après (ms) | LCP FR / AR avant → après (ms)    |
| ---------------------- | ------------------------------- | --------------------------------- |
| `/matiere/math`        | 853 / 1 523 → **569 / 379**     | 1 988 / 2 536 → **1 552 / 1 400** |
| `/matiere/arabic-7eme` | 576 / 533 → 467 / 349           | 1 632 / 1 572 → 1 528 / 1 456     |

### 4.5 Valider un exercice — `submit_exercise_attempt` (S2b, 2026-12-11)

**Méthode** (jamais en production : la fonction écrit). Chaîne rejouée
(`PGTAP_KEEP=1 npm run db:test:local`), corpus ×1 (`synthetic-corpus.sql`), puis
**nouveau** [`scripts/perf/submit-bench.sql`](../../scripts/perf/submit-bench.sql) : il
ajoute ce que le corpus n'avait pas et que la fonction écrit ou lit — 6 réponses
`question_attempts` par tentative (11 500 lignes ; prod 2 161), 200 compétences reliées à
**toutes** les questions des matières de l'élève du banc (pire cas : en prod 9 % des
questions sont reliées) — puis ouvre N sessions par `start_exercise_session` (la vraie
porte), reculées de 3 min pour emprunter le chemin complet des récompenses. Chaque appel
est une transaction, sous l'identité de l'élève le plus actif (≈ 360 tentatives en prod),
réponses justes à 70 %. Volumes prod relevés en lecture seule le 2026-12-11 : 578
tentatives, 2 161 réponses, 6 073 liens question-compétence.

```bash
psql -v n=300 -f scripts/perf/submit-bench.sql      # base jetable, corpus chargé
# 250 appels, un par transaction, chronométrés par psql (\timing)
( echo '\timing on'; for i in $(seq 250); do echo 'SELECT 1 FROM perf_bench_submit_next();'; done ) | psql -At | grep '^Time'
```

| Validation (6-7 questions, élève le plus actif)  | Réponses passées de l'élève | p50 |  p95 | max ¹ |
| ------------------------------------------------ | --------------------------: | --: | ---: | ----: |
| ×1, avant                                        |                       5 700 |  12 | 16,6 |    34 |
| historique ×10, avant                            |                      57 000 |  53 |   86 |   100 |
| historique ×10, **après** l'index `(session_id)` |                      57 000 | 9,8 | 12,2 |    44 |

ms, base locale (5 à 10 × plus rapide que l'instance de prod, S2-04). ¹ le premier appel
d'une connexion (compilation plpgsql, S2-05).

- **Où va le temps** (`track_functions`, 50 validations, ×1) : 13,7 ms par validation, dont
  **8,1 ms dans `record_competency_belief`** (trigger AFTER INSERT par réponse, 6,7 ms en
  propre), 1,6 ms d'étoiles (`record_progress_stars`), 1,1 ms de maîtrise EWMA ; le reste
  (barème, XP, badges, missions, file de révision) sous 2 ms.
- **La cause** (S2-12) : pour chaque compétence déjà connue de l'élève, le trigger cherche si
  la même session l'a déjà évaluée (`qa.user_id = … AND qa.session_id = …`). Seul
  `(user_id, created_at)` est indexé : chaque réponse relit toutes les réponses passées de
  l'élève. Linéaire en historique — ×10 de réponses, ×4,5 de p50.
- **Contre le critère** (p95 ≤ 500 ms) : à ×1, ≈ 85-170 ms estimés en prod — tenu ; à
  l'historique ×10, ≈ 430-860 ms — **dépassé**. Corrigé à la source (migration
  `20261211150000`, un index, aucune fonction réécrite), garde pgTAP 123 (§5).
- **Verrous** (pris dans une transaction de validation, relevés dans `pg_locks`) : aucun
  verrou de table qui bloque un autre élève — `AccessShare`, `RowShare`, `RowExclusive`
  seulement ; verrous de ligne sur la session (`FOR UPDATE`), le profil (XP), l'inventaire de
  l'élève, et `FOR KEY SHARE` sur les lignes de catalogue référencées (compatible avec la mise
  à jour du contenu, incompatible seulement avec sa suppression — le temps d'une validation).

### 4.6 INP du lecteur d'exercice (S2b, 2026-12-11)

**Méthode** : **nouveau** [`perf/runtime/measure-inp.mjs`](../../perf/runtime/measure-inp.mjs).
Le bundle de production est servi en local (`serve-dist.mjs`, le serveur de `perf:budget`
extrait pour être partagé) avec un faux Supabase qui répond des fixtures : six QCM à quatre
options aux longueurs de la prod, en français et en arabe. La page est `/exercice/<id>` : elle
monte le **même** `<ExercisePlayer/>` que la quête connectée, seule la stratégie d'appels
diffère, et un aller-retour réseau n'entre pas dans l'INP (qui s'arrête à la première
peinture après le geste). Chromium, 360×740, CPU bridé **après** le chargement (÷ 4 : profil
Lighthouse mobile ; ÷ 6 : téléphone d'entrée de gamme). Event Timing, seuil 16 ms ; par
geste, l'interaction la plus longue ; 3 parties de 6 questions par langue, une réponse sur
trois fausse (le verdict « raté » et son explication se rendent aussi). Aucune requête ne
sort de la machine.

```bash
npm run perf:budget        # construit dist/ avec l'env factice (ou npm run build)
node perf/runtime/measure-inp.mjs --runs 3 --cpu 4    # puis --cpu 6
```

| Geste (n = 18 / 18 / 15 / 3 par langue) | ÷ 4 FR : médiane / max |       ÷ 4 AR |        ÷ 6 FR |       ÷ 6 AR |
| --------------------------------------- | ---------------------: | -----------: | ------------: | -----------: |
| choisir une option                      |                48 / 96 |      48 / 88 |      72 / 128 | 80 / **136** |
| valider (verdict montré)                |                48 / 72 | 48 / **120** |       64 / 96 |     72 / 104 |
| question suivante                       |                40 / 72 |      40 / 72 |       56 / 88 |      72 / 88 |
| terminer (écran de résultat)            |                64 / 72 |      72 / 88 |       72 / 80 |    112 / 128 |
| **INP** (pire interaction)              |          **120** (÷ 4) |              | **136** (÷ 6) |              |

ms. **Tenu** : 120 ms au profil du projet, 136 ms au téléphone d'entrée de gamme, critère
200 ms. Dans chaque pire cas, l'attente avant le gestionnaire (5-25 ms) et le gestionnaire
`pointerdown` (2-16 ms) sont courts : l'essentiel est le rendu et la peinture qui suivent —
le travail React par tap déjà allégé par rendu-01/02 (§0-ter). L'arabe coûte ≈ 10 ms de
plus en médiane à ÷ 6 (mise en forme du texte arabe). Rien à corriger.

Ce que la page publique ne couvre pas : l'indicateur de sauvegarde et l'écran de récompenses
de la quête connectée (§9).

### 4.7 CLS de l'accueil en arabe — la cause (S2b, 2026-12-11)

**Méthode** : la sonde sait désormais dire **qui** bouge — `measure-pages.mjs --shifts` et
`npm run perf:budget -- --no-build --shifts` listent chaque décalage, son instant et ses
sources (élément, rectangle avant → après).

| Où                                 | CLS FR / AR   | Le décalage                                                                                                                                                                               |
| ---------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bundle de prod, local (hermétique) | 0,032 / 0,091 | un seul, à ≈ 3,1-3,7 s (après l'hydratation) : `section` de la **porte du test de niveau**, `0,0 0×0 → 0,535 360×205` en AR (`0,668 360×72` en FR) — hors écran avant, dans l'écran après |
| production, 2026-12-11             | — / **0,000** | aucun (2 chargements, `--shifts`)                                                                                                                                                         |

Un rectangle « avant » vide veut dire que l'élément était **hors de l'écran**, pas absent :
la porte est remontée. Ce qui la remonte : la **bande de preuve** (chiffres du catalogue)
réserve sa place pendant le chargement, mais se **retire quand l'appel des chiffres échoue** —
ce qu'il fait toujours dans le banc hermétique, sans base. En arabe, le titre et le chapeau
tiennent sur moins de lignes : la porte entre plus haut dans l'écran (205 px visibles
contre 72), d'où 0,091 au lieu de 0,032. **Ni police ni image** : les polices du premier
écran sont préchargées et l'UI arabe est en police système (`__root.tsx`).

**Ce qu'il coûte** : en production, rien tant que l'appel des chiffres répond (0,000
mesuré) ; s'il échoue, l'élève voit ce décalage, 0,09 sur un téléphone de 360 px en arabe —
sous le critère. Pas de correction (rien ne dépasse) ; le budget `/@ar` à 91 % de son
plafond mesure ce cas d'échec, pas la page servie : une PR qui le fait rougir doit d'abord
lire `--shifts`.

## 5. Les gardes — une régression fait rougir un gate

| Budget                                                                 | Garde                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Où elle tourne                                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Coût des lectures d'étoiles et du Rappel indépendant du catalogue      | **nouveau** `supabase/tests/118_rpc_cost_follows_activity.test.sql` : cohérence du cache (insertion, mise à jour, suppression), interdiction structurelle de réévaluer l'éligibilité par question, croissance ×10 de chapitres non ouverts → coût < ×10, et — si le rôle peut activer `track_functions` — **zéro** appel de `mission_is_counted` / `chapter_quiz_cleared` sur un catalogue non touché. **Rouge sur chacune des anciennes versions** (RC-5, RC-6, RC-8, RC-9), vert 5 passes sur 5 sur la nouvelle | `db-tests.yml` (pgTAP, chaque PR touchant `supabase/`), `npm run db:test:local` |
| Web Vitals de laboratoire                                              | `perf:budget` étendu : **CLS** et **TBT** budgétés, page d'accueil **en arabe** ajoutée                                                                                                                                                                                                                                                                                                                                                                                                                           | `ci.yml` (chaque PR)                                                            |
| Validation d'un exercice indépendante de l'historique de l'élève (S2b) | **nouveau** `supabase/tests/123_submit_cost_follows_session.test.sql` : un index de `question_attempts` commence par `session_id` ; le trigger `record_competency_belief` cherche toujours par session ; sur un élève à 3 000 réponses, la recherche lit sa session (≤ 50 lignes), pas tout l'historique. **Rouge sans l'index** (3 000 lignes lues), vert avec                                                                                                                                                   | `db-tests.yml` (pgTAP), `npm run db:test:local`                                 |
| Poids des chunks                                                       | `build:check` (16 budgets, inchangé)                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `ci.yml`                                                                        |

## 6. Conseiller de performance Supabase — chaque avertissement corrigé ou expliqué

> **Relu le 2026-12-11** (S2b, lecture seule) : **30** FK sans index — exactement les 30
> expliquées ci-dessous (les 18 du contenu sont indexées) ; **33** politiques permissives
> multiples — les mêmes ; **37** index jamais utilisés (25 le 2026-12-02) : 13 entrants,
> tous des index de clés étrangères posés le 2026-12-05 (S2-06 : `idx_*_fk` de `theory_scrolls`, `spaced_repetition_schedule`,
> `weekly_quests`, `user_subject_seals`, `ai_forged_quizzes`, `tutor_threads`,
> `content_reports`, `mock_exam_papers`, `ai_open_answer_verdicts`) : ils servent les
> vérifications de clé quand le contenu **supprime** une ligne référencée, ce qui n'est pas
> encore arrivé à ces lignes-là — attendu, gardés ; et un des 25 précédents a servi depuis.
> Aucun avertissement nouveau à corriger.
> Le nouvel index `idx_question_attempts_session` (S2-12) sert à chaque validation dont une
> question est reliée à une compétence.

- **48 clés étrangères sans index (INFO).** 18 pointent vers le contenu : indexées (S2-06).
  Les 30 autres pointent vers des comptes (`user_id`, `resolved_by`, `granted_by`,
  `reviewed_by`, `owner_user_id`…) ou des référentiels de quelques lignes (`badges`,
  `shop_items`, `parcours`, `grades`, `competencies`) : ces lignes ne se suppriment pas en
  régime normal, et un index coûte à chaque écriture de tables qui, elles, s'écrivent
  (journaux IA, signalements). Non indexées, délibérément.
- **25 index jamais utilisés (INFO).** À 104 élèves, « jamais utilisé » ne prouve pas
  « inutile » (duel, examen, objectifs parent ont peu servi). Les supprimer serait une
  migration destructive (merge séparé, DoD §7) pour un gain d'écriture non mesurable
  aujourd'hui ; la seule redondance prouvée reste db-08 (`attempts`, 2 index sur 9), déjà
  au backlog avec sa procédure. À relire quand `pg_stat_user_indexes` aura vu un trimestre
  d'usage.
- **33 politiques RLS permissives multiples (WARN)** — 7 tables, chaque fois la paire
  « admin voit tout » + « chacun voit le sien » (ou parent / élève). Les deux arms sont
  déjà en InitPlan (C1 clos le 2026-08-10, `(SELECT auth.uid())`), donc évaluées une fois par
  requête, pas par ligne ; les fondre en une politique est une réécriture de sécurité pour
  un gain non mesurable ici — à l'axe Sécurité s'il le juge utile, pas à la perf.

## 7. Critères de sortie

| Critère                                                                                      | État                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Preuve                                                                                               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 10 pages les plus vues, FR et AR : LCP ≤ 2,5 s, CLS ≤ 0,1, TBT ≤ 300 ms, TTFB ≤ 800 ms       | ✅ **tenu** — la page matière, seule hors critère, est passée de TTFB 853 / 1 523 ms à 569 / 379 ms et de LCP 1 988 / 2 536 ms à 1 552 / 1 400 ms (FR / AR)                                                                                                                                                                                                                                                                                                                                  | §2.1 (avant), §4.4 (après) ; exercice : LCP réel après l'appel client (S2-08, axe SEO)               |
| INP ≤ 200 ms sur le lecteur d'exercice                                                       | ✅ **tenu** (S2b, 2026-12-11) — **120 ms** au profil téléphone (CPU ÷ 4), **136 ms** à CPU ÷ 6, FR et AR : choisir, valider, suivante, terminer                                                                                                                                                                                                                                                                                                                                              | §4.6 ; `measure-inp.mjs` sur le bundle de prod servi en local, même composant que la quête connectée |
| RPC du chemin élève : moyenne ≤ 200 ms, p95 ≤ 500 ms ; aucune > 1 s, rapports parent compris | ✅ **tenu pour le chemin élève** (Rappel 6 ms, hub 103 ms, étoiles 60 ms de moyenne ; p95 ≤ 109 ms) ; rapports parent : aucun > 1 s (par code 59 ms, quotidien « all » 268 ms de moyenne, p95 523 ms, max 760 ms — au-dessus du p95 élève, voir S2-07). **Validation d'un exercice** (`submit_exercise_attempt`, S2b) : p50 12 ms / p95 17 ms en local à ×1 (≈ 85-170 ms estimés en prod) ; dépassait à l'historique ×10 (p95 86 ms local, ≈ 430-860 ms prod), corrigé : 12 ms, plat (S2-12) | §2.2, §4.4, §4.5                                                                                     |
| Tenue à 10× mesurée et écrite                                                                | ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | §4.2, §8                                                                                             |
| Budgets gardés par un contrôle automatique                                                   | ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | §5                                                                                                   |
| Conseiller de performance : corrigé ou expliqué                                              | ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | §6                                                                                                   |

## 8. Capacité — à quel volume chaque limite cède

| Limite                                              | Aujourd'hui                                               | Cède vers                                                                                 | Ce qu'il faut alors                                                                |
| --------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Rapport parent, périmètre « all » (S2-07)           | 145 ms local après correction                             | ≈ 10 × le catalogue : 467 ms local, soit plusieurs secondes sur l'instance actuelle       | **premier à céder** : périmètre par défaut = classe de l'enfant (décision produit) |
| Liste du test de niveau `list_placement_subjects`   | 53 ms prod au chaud                                       | linéaire en questions du parcours : 256 ms local quand une classe porte 10 × ses matières | précalcul des comptes par matière (même patron que le Rappel)                      |
| Tirage du donjon `ORDER BY random()` (H2)           | ≈ 13 ms / lot                                             | linéaire : ≈ 140 ms à 200 k questions, ≈ 330 ms à 470 k                                   | décision de gameplay déjà documentée (§0)                                          |
| Instance de base Micro/Nano (S2-04)                 | variance ×2-3                                             | dès que la charge concurrente occupe le processeur partagé                                | taille de calcul supérieure (décision de coût)                                     |
| Lectures par élève (étoiles, hub, rapport par code) | O(tentatives de l'élève)                                  | un élève à plusieurs milliers de tentatives                                               | rien avant ce volume                                                               |
| Validation d'un exercice (S2b)                      | p95 12 ms local, indépendant de l'historique depuis S2-12 | O(questions de la mission × compétences reliées)                                          | rien avant qu'une mission porte des dizaines de questions toutes reliées           |
| Publication de contenu                              | +≈ 0,5 ms par question insérée ou modifiée                | —                                                                                         | rien (index FK posés)                                                              |

## 9. Ce qui reste, et à qui

- **Après S2b (2026-12-11)** : les trois mesures manquantes sont faites (§4.5-§4.7), le
  conseiller relu (§6). Une seule correction, S2-12 (index), en production au merge par
  `db-migrate-prod.yml`. Reste : re-mesurer `/@ar` si le budget `perf:budget` y rougit
  (lire `--shifts` d'abord, §4.7) ; l'INP de la quête **connectée** (indicateur de
  sauvegarde, écran de récompenses) n'est pas couvert par la page publique — à mesurer par
  l'axe qui tient le projet de TEST (`e2e/README.md`) s'il le juge utile, le travail par tap
  étant le même composant.
- **Re-mesure en production après merge** (feu vert de l'orchestratrice) : les 11 pages
  FR/AR (`measure-pages.mjs`, commande ci-dessous) et les appels unitaires du §2.2.
- S2-04 (taille de l'instance) → propriétaire ; S2-05 (connexions PostgREST) → axe
  Exploitation ; S2-07 (périmètre par défaut du rapport parent) → S4/propriétaire ;
  S2-08 (énoncé de l'exercice hors HTML) → axe SEO (rt-03).
- **Backlog de `performance-audit.md` §0-ter**, constaté le 2026-12-02 (une commande par
  ligne, pas recopié) :
  - **soldé par cette passe** : le reliquat db-01 (« `chapter_star_rungs` trois fois par
    chapitre » → une fois, la somme lue dans `rungs`) ; rt-08 (= S2-01) ;
  - **soldé avant** : bundle-01 (rt-05, `vendor-react`) ;
  - **toujours vrai, non traité** (aucun ne fait dépasser un critère de sortie mesuré) :
    db-04 (purge `random() < 0.01` toujours dans `check_rate_limit`, 20261112100000),
    db-07 (aucun `refresh_subject_leaderboard_if_dirty`), bundle-08
    (`defaultPreloadStaleTime` sans `defaultPreload`), data-04 (`otherSubjects` toujours
    calculé, `dashboard.server.ts:343`), rendu-07 (aucun `AuthProvider`), db-08 (index
    redondants d'`attempts`, destructif) ; data-05/06/07, bundle-06/07, rendu-03/06,
    db-05/06, data-08, ssr-05 : non re-mesurés dans cette passe, gardés au backlog tels
    quels ;
  - **décisions toujours ouvertes** : H2, M2, bundle-05, rendu-04, rendu-05, rt-06, rt-07.

```bash
node perf/runtime/measure-pages.mjs --base https://www.na9ranal3ab.tn \
  --page accueil=/ --page programme=/programme --page niveau=/niveau/ecole-7eme-base \
  --page matiere=/matiere/math --page cours=/chapitre/e602ea95-36fe-5fdd-b6bc-3c71484ff81c \
  --page exercice=/exercice/ae7a2363-ead6-5c16-a86a-ba66339ec27d \
  --page test-niveau=/test-de-niveau --page connexion=/login \
  --page matiere-ar=/matiere/arabic-7eme --page cours-ar=/chapitre/8317ee18-c9fe-5091-aaa3-7b1ecd515f18 \
  --page exercice-ar=/exercice/9a5a5bf1-d8f2-5016-851d-97a0375d7a69 --runs 3 [--locale ar]
```

## 10. Reprise — pour la session qui continue l'axe

> État à la clôture de la session S2 (2026-12-05) : les deux migrations sont en production
> (#1404, `897a44a`, appliquées par `db-migrate-prod.yml` le 2026-12-05 à 21:09 UTC), le
> correctif du cron push aussi (#1400). Chaque tâche ci-dessous dit quoi lancer et quand
> elle est finie.
>
> **Reprise S2b (2026-12-11)** : R-2, R-4, R-6, R-7 faits (ci-dessous) ; une correction,
> S2-12 (index `question_attempts (session_id)`, migration `20261211150000`, garde pgTAP 123).
> Outillage ajouté : `scripts/perf/submit-bench.sql`, `perf/runtime/measure-inp.mjs`,
> `perf/runtime/serve-dist.mjs`, `--shifts`. Restent ouverts : R-3, R-8 à R-10.

**Outillage commun.** Base locale : `PGTAP_KEEP=1 npm run db:test:local` (cluster sur
`127.0.0.1:55432`, utilisateur `postgres`), puis
`psql -v scale=1 -f scripts/perf/synthetic-corpus.sql` (×10 : `-v scale=10`, ≈ 2 min ;
vider avant avec `TRUNCATE public.themes, public.subjects, auth.users CASCADE`). Production :
connecteur Supabase en **lecture seule**, projet `fasrenmmrkqjoobrztbp`, chaque appel dans
`begin read only; select set_config('request.jwt.claims', '{"sub":"<uuid élève>","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '<uuid élève>', true); … ;`.
Pour une série qui ne soit pas mise en cache par le planificateur, rendre l'argument
dépendant de la ligne (`get_daily_plan(10 + 0*i)` sur `generate_series(1,10) i`) — sans
cela un argument constant est évalué une fois (piège rencontré ici).

| #    | Tâche                                                                                                                   | Comment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Fini quand                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| R-1  | ✅ **fait le 2026-12-05** (§4.4) — re-mesure prod après merge de la migration de clôture                                | §2.2 : `get_recall_availability('math')`, `_daily_report_with_scopes(élève, current_date-6, current_date, NULL)`, `_student_report_json(élève)`, `get_subject_progress('math')` (élève `10e49c7d-4718-4ff6-b332-f7c702022e01`) ; pages : la commande du §9, FR puis `--locale ar`                                                                                                                                                                                                                                                                                                               | les chiffres « après » remplacent les ⏸ du §7 ; page matière TTFB ≤ 800 ms |
| R-2  | ✅ **fait le 2026-12-11 (S2b)** — §4.5 : p95 16,6 ms local à ×1 ; l'historique ×10 dépassait, corrigé (S2-12)           | daily_plan, weaknesses, frontier : p50 / p95 déjà relevés au chaud (§2.2) ; reste `submit_exercise_attempt`, qui ÉCRIT : jamais en prod — sur la base locale à ×1 (`exercise_sessions` à créer par `start_exercise_session`) ou sur le projet de TEST (`e2e/README.md`)                                                                                                                                                                                                                                                                                                                         | p95 de submit écrit, ≤ 500 ms au volume ×1                                 |
| R-3  | **Premier appel d'une connexion** (S2-05)                                                                               | relever dans la prod le temps du 1ᵉʳ appel vs suivants (§2.2) et la durée de vie des connexions `authenticator` (`pg_stat_activity.backend_start`) ; proposer à l'axe Exploitation le réglage de la plateforme                                                                                                                                                                                                                                                                                                                                                                                  | décision écrite (réglage ou rien)                                          |
| R-4  | ✅ **fait le 2026-12-11 (S2b)** — §6 : rien de nouveau à corriger, l'écart des index inutilisés expliqué                | 18 FK indexées par la migration de clôture ; vérifier à J+7 `get_advisors(performance)` : il doit rester 30 FK, expliquées §6 ; les 33 politiques multiples restent expliquées §6 sauf avis contraire de l'axe Sécurité                                                                                                                                                                                                                                                                                                                                                                         | §6 à jour avec la date                                                     |
| R-5  | **Purge de `cron.job_run_details`**                                                                                     | 155 000 lignes, 32 Mo, +5 Mo/mois sur une base plafonnée à 500 Mo (relevé de l'orchestratrice). Migration additive : `SELECT cron.schedule('purge-cron-history', '23 3 * * *', $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days'$$);` — vérifier d'abord qu'aucun job du même nom n'existe et que la migration passe `db:check-chain` (le cluster local a-t-il `pg_cron` ? sinon garder le `cron.schedule` sous `IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron')`, comme les migrations existantes — `grep -l "cron.schedule" supabase/migrations`) | la table sous 15 jours d'historique en prod                                |
| R-6  | ✅ **fait le 2026-12-11 (S2b)** — §4.7 : artefact du banc hermétique (bande de preuve retirée sur échec), 0,000 en prod | `node perf/runtime/check-budget.mjs --no-build` après un build ; puis isoler l'élément qui bouge (`PerformanceObserver` `layout-shift`, `entry.sources`) dans `measure-pages.mjs`                                                                                                                                                                                                                                                                                                                                                                                                               | cause nommée ; corrigée si c'est une dimension de police/réservation       |
| R-7  | ✅ **fait le 2026-12-11 (S2b)** — §4.6 : sur le bundle de prod servi en local, même composant que la quête connectée    | impossible en prod sans écrire ; sur le projet de TEST avec un compte e2e, taper 4 options sous CPU ÷ 4, Event Timing (`durationThreshold: 16`)                                                                                                                                                                                                                                                                                                                                                                                                                                                 | INP écrit, ≤ 200 ms                                                        |
| R-8  | **Taille de l'instance** (S2-04) — à chiffrer pour le propriétaire                                                      | constater la taille actuelle (Settings → Compute, ou `max_connections`/`shared_buffers`), relever le tarif de la taille au-dessus, et mettre en regard la variance mesurée (§2.2, S2-04)                                                                                                                                                                                                                                                                                                                                                                                                        | une ligne de décision pour le propriétaire : coût mensuel vs gain          |
| R-9  | **Budgets en CI**                                                                                                       | `perf:budget` (poids, LCP, TBT, CLS, FR + AR) tourne déjà dans `ci.yml` ; pgTAP 118 dans `db-tests.yml`. Rien à ajouter au workflow ; si un budget de temps de RPC en prod est voulu, c'est une sonde nightly à proposer à l'axe Exploitation (les workflows lui sont réservés)                                                                                                                                                                                                                                                                                                                 | décision écrite                                                            |
| R-10 | **Rapport parent « all »** (S2-07, premier à céder à 10×)                                                               | décision produit (S4/propriétaire) : périmètre par défaut = classe de l'enfant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | décision journalisée                                                       |

## 11. Routines de run proposées

| Quoi surveiller                                                                | Cadence                                                                               | Garde                                                          |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Budgets runtime (poids, requêtes, LCP, CLS, TBT, FR + AR)                      | chaque PR                                                                             | `perf:budget` (CI)                                             |
| Chunks                                                                         | chaque PR                                                                             | `build:check` (CI)                                             |
| Coût des RPC d'étoiles / Rappel indépendant du catalogue                       | chaque PR touchant `supabase/`                                                        | pgTAP 118                                                      |
| Top RPC par temps total et par moyenne (`pg_stat_statements`, requête du §2.2) | hebdomadaire, puis `pg_stat_statements_reset()` pour que la moyenne dise la semaine   | revue d'exploitation (orchestratrice → R1)                     |
| Les 11 pages FR/AR en production                                               | après chaque merge qui touche une route publique ou une RPC de page, et mensuellement | `measure-pages.mjs` (§9)                                       |
| Conseiller de performance Supabase                                             | mensuel                                                                               | revue : tout nouvel avertissement corrigé ou ajouté au §6      |
| Capacité (§8)                                                                  | à chaque palier ×2 de catalogue ou d'élèves                                           | rejouer `synthetic-corpus.sql -v scale=N` + `rpc-snapshot.sql` |
