# Sécurité de la base — delta depuis l'audit du 2026-11-12 (stabilisation 2026-12, S3)

Mission bornée, défensive : fermer ce que le conseiller de sécurité de Supabase signalait encore
sur la production le 2026-12-02 (0 ERROR). Suite de
[`audit-securite-2026-11-12.md`](../audit-securite-2026-11-12.md), dont la méthode est reprise :
la chaîne de migrations rejouée en local **avec les privilèges par défaut de Supabase**
(`scripts/db/local/supabase-shim.sql`), lecture des droits réels dans `pg_proc`/`pg_class`,
chaque constat prouvé par un test pgTAP qui échoue avant la correction. Le rejeu local donne
exactement les chiffres du conseiller (21 fonctions `SECURITY DEFINER` exécutables par `anon`,
163 par `authenticated`, 18 `search_path` mutables) : la chaîne reflète la prod.

## 1. Décision par signal

| Signal du conseiller                                                                                | Décision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Preuve                              |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `check_answers`, `score_quiz` exécutables par `anon`                                                | **Corrigé.** La correction sans compte reste (voulue) ; elle passe désormais par notre serveur seul : pour un visiteur sans compte, `checkAnswersPublic` / `scoreQuizPublic` appellent la RPC avec la clé service et l'IP du visiteur (`x-nn-visitor-ip`), et `enforce_rpc_rate_limit` compte alors **par visiteur réel** (`anon_visitor_max`, 60/min par adresse : une adresse peut être partagée, CGNAT ou box familiale), puis au plafond global ; un refus rend le code `RATE_LIMITED`, traduit, réponses gardées. Le rôle `anon` n'exécute plus ces deux RPC. Un compte connecté reste sur son palier compte (120/min). | pgTAP 120, 121 ; 11, 12, 16–18, 108 |
| `bump_daily_completion_bonus`, `credit_goal_reward`, `record_progress_stars` exécutables par `anon` | **Corrigé (sans effet antérieur).** Ce sont des fonctions `TRIGGER` : un appel direct échoue (« trigger functions can only be called as triggers ») et PostgREST ne les expose pas ; un appel anonyme n'obtenait rien. EXECUTE retiré à `PUBLIC`, `anon`, `authenticated` ; un trigger qui se déclenche ne vérifie pas ce droit. Cliquet : plus aucune fonction trigger `SECURITY DEFINER` exécutable par un client.                                                                                                                                                                                                         | pgTAP 121                           |
| Les 16 autres SD exécutables par `anon`                                                             | **Voulu.** Rapports par code alliance (bornés, `report_by_code`), test de niveau (jeton de session + bornés), catalogue public de placement, prédicats de RLS, `is_admin`, `get_active_event`, `get_recall_availability` : déjà classés par les cliquets de pgTAP 108 et 111.                                                                                                                                                                                                                                                                                                                                                | pgTAP 108, 111                      |
| 163 SD exécutables par `authenticated`                                                              | **Classées** (§ 2). Aucune à révoquer hors des trois triggers ci-dessus. Les 16 `admin_*` et `get_ai_admin_overview`, `get_tutor_cache_stats`, `set_ai_mode_enabled`, `set_ai_owner_suspension` ouvrent toutes par `IF NOT public.is_admin() THEN RAISE EXCEPTION 'Unauthorized'`.                                                                                                                                                                                                                                                                                                                                           | pgTAP 111 (cliquet)                 |
| 18 fonctions au `search_path` mutable                                                               | **Corrigé.** Toutes `SECURITY INVOKER`, `LANGUAGE sql`, calculs purs ou presque : `SET search_path = public`, comme le reste du schéma. Coût assumé : plus d'inlining pour elles (aucune n'est appelée sur un grand volume de lignes). Cliquet : toute fonction de `public` fixe son `search_path`.                                                                                                                                                                                                                                                                                                                          | pgTAP 119                           |
| 13 tables à RLS activée sans politique                                                              | **Voulu** (serveur seul). Le rejeu en trouve 14 : `ai_credentials`, `ai_forged_quizzes`, `ai_open_answer_verdicts`, `tutor_explanations`, `tutor_explanation_servings`, `client_errors`, `rate_limit_events`, `rpc_rate_limit_policies`, `push_subscriptions`, `push_consent_events`, `dungeon_runs`, `dungeon_run_questions`, `content_releases`, `question_recall_eligibility`. Toutes sont lues/écrites par la clé service ou des fonctions `SECURITY DEFINER` ; RLS sans politique = aucun client ne les atteint. Cliquet nommé.                                                                                         | pgTAP 119                           |
| Extension `btree_gist` dans `public`                                                                | **Corrigé.** Déplacée dans `extensions` ; la contrainte d'exclusion `app_events_no_overlap` la suit (classe d'opérateurs désignée par OID). Le déplacement est dans un bloc qui n'arrête pas la chaîne si le rôle de migration n'en a pas le droit.                                                                                                                                                                                                                                                                                                                                                                          | pgTAP 119                           |
| Protection contre les mots de passe compromis désactivée                                            | **Revient au propriétaire** (réglage Auth, pas une migration) : § 4.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | —                                   |

**État en production après les corrections** (lecture de l'orchestratrice, 2026-12-06 18:41 UTC) :
16 fonctions `SECURITY DEFINER` exécutables par `anon` (21 avant), 160 par `authenticated` (163
avant), 0 `search_path` mutable (18 avant), `btree_gist` dans `extensions`, dernière migration
`20261206170000`. Un appel PostgREST anonyme direct à `check_answers` ou `score_quiz` rend HTTP
401 `42501 permission denied` ; la correction d'une mission et la note d'un quiz, jouées en
visiteur par l'application, rendent HTTP 200.

## 2. Les 160 `SECURITY DEFINER` exécutables par `authenticated`, classées

Classement par lecture du corps (`pg_proc.prosrc`) sur la chaîne rejouée (163 avant, dont les 3
fonctions trigger révoquées depuis) :

- **118 contrôlent leur appelant** (`auth.uid()`, `auth.role()` ou `assert_can_read_student_activity`) : l'API voulue de l'élève, du parent, du tuteur, des duels, du donjon, de la boutique.
- **24 portent `is_admin`** : 20 le posent en garde d'entrée (les `admin_*` et les quatre ci-dessus) ; `get_study_report` l'accepte en alternative au lien parent ; `reveal_session_answer` et `start_exercise_session` s'en servent pour le compte de test (rejeu illimité) en plus du contrôle de l'appelant ; `get_tutor_parent_counters` ne le mentionne qu'en commentaire et exige le lien parent.
- **5 sont bornées par `enforce_rpc_rate_limit`** sans compte requis : les rapports par code alliance (décision produit du 2026-07-08 : le code est l'uuid de l'élève).
- **13 ne contrôlent pas l'appelant, voulu** : catalogue ou agrégat public, prédicats de RLS, réponses booléennes sur l'uuid d'un autre (accepté le 2026-11-12) — la liste exacte, avec sa raison, est le cliquet de pgTAP 111.

## 3. Tests pgTAP ajoutés ou réécrits

- `119_schema_hygiene` — cliquet `search_path`, `btree_gist` hors de `public`, cliquet des tables RLS sans politique.
- `120_rpc_visitor_tier` — palier par visiteur, indépendance entre visiteurs, plafond global, clé service sans en-tête non bornée, en-tête forgé par un anonyme sans effet.
- `121_public_correction_server_only` — `anon` refusé sur `check_answers` / `score_quiz`, connecté et clé service autorisés, cliquet des fonctions trigger.
- `122_purge_cron_history` — purge de l'historique de pg_cron (R-5, confiée en cours de mission) : seules les exécutions terminées depuis plus de 7 jours partent, idempotence, lots, plafond par appel.
- `11`, `12`, `16`, `17`, `18`, `108` — exercent désormais le chemin réel du visiteur (clé service + IP) ; le palier « source » reste couvert pour les autres RPC anonymes.

Livraison, dans l'ordre :

| PR           | Nature      | Contenu                                                                                                                         |
| ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| #1416        | additive    | `search_path` des 18 fonctions, `btree_gist` → `extensions`, palier par visiteur et son code serveur                            |
| #1418        | additive    | `GRANT` explicite à `service_role` (la base de CI récente ne l'accorde pas par défaut)                                          |
| #1419        | additive    | plafond de verrou des migrations honoré par le pooler (§ 4) ; 60/min par adresse ; refus traduit et journalisé en `warn`        |
| #1422        | additive    | purge quotidienne de `cron.job_run_details` (R-5) ; son merge a déclenché le run qui a tout appliqué                            |
| #1424, #1426 | test        | pgTAP 122 là où la base de CI refuse au rôle de test le schéma puis la séquence de pg_cron                                      |
| #1427        | destructive | REVOKE `check_answers` / `score_quiz` pour `anon`, et les trois triggers ; seule dans son merge, après les autres en production |

Leçon de livraison : `pgTAP suite` n'est pas un check requis, et l'auto-merge est parti trois
fois avec ce check encore rouge (#1416, #1422, #1424). Les correctifs ont suivi en PR, mais
`main` a porté un pgTAP rouge entre deux.

## 4. Le plafond de verrou des migrations — repris en cours de mission

Le premier vrai run du pré-vol ajouté par #1409 (2026-12-06, run 47620039618, au merge de #1416)
a lu `lock_timeout = 0` : le pooler de Supabase ne transmet pas le paramètre de démarrage que
`push-prod.mjs` ajoutait à l'URL. La garde a échoué fermée, et plus aucune migration ne
s'appliquait. Corrigé par #1419 : le plafond devient le défaut du rôle de connexion dans la
base. Le réglage persistant est décrit dans [`mode-run.md`](../mode-run.md) § 4.6.

| Ceinture                                                                     | Ce qu'elle couvre                                                                                                                                             | Ce qu'elle ne couvre pas                                                                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Défaut du rôle `postgres` (`lock_timeout = 10s`), posé par `db-migrate-prod` | toute session sous ce rôle, quel que soit le chemin : migrations, application du contenu, pg_cron, console SQL ; vérifié par le pré-vol bloquant à chaque run | une session servie par une connexion du pooler ouverte avant le réglage (voir ci-dessous) ; une session qui le change elle-même |
| `SET LOCAL lock_timeout` exigé par `db:check-locks` (dans `verify`)          | toute migration horodatée après le 2026-12-05 qui pose un DDL bloquant sur une table chaude, quel que soit le réglage de session                              | les tables hors de la liste chaude ; les migrations antérieures                                                                 |
| `lock_timeout` de l'application du contenu (dépôt privé, privé#975)          | le SQL de contenu, appliqué hors migrations                                                                                                                   | ce qui ne passe pas par ce script                                                                                               |

**La « réconciliation horaire » ne l'est pas.** Le cron `7 * * * *` de `db-migrate-prod` ne
passe en réalité que deux à trois fois par jour : le planificateur de GitHub saute la plupart
des créneaux (runs planifiés réels du 2026-12-05 à 07:31, 17:06 et 23:12, puis le 2026-12-06 à
07:19). Une migration mergée peut donc rester des heures sans être appliquée. Aucune garde ne
le signale tant qu'un run n'a pas échoué : l'issue de suivi ne s'ouvre qu'à l'échec. C'est ce
qui a laissé le code de #1416 en avance sur la base de 06:52 jusqu'au merge suivant d'une
migration (#1422).

**Risque connu.** Postgres applique un défaut de rôle quand une connexion serveur démarre. Si le
pooler resservait une connexion ouverte avant le réglage, la session verrait encore `0`. Le
pré-vol l'attrape (il lit la valeur sur une nouvelle session) : rien n'est appliqué, et le
run suivant réessaie. C'est arrivé une fois, au tout premier run (47623039281, au merge de
#1419) : l'étape qui pose le défaut avait elle-même ouvert la connexion que le pré-vol a
réutilisée. Le run suivant (47631375455, au merge de #1422) a lu `10s` et tout appliqué.

## 5. Pour le propriétaire

**Mots de passe compromis** — tableau de bord Supabase → _Authentication_ → _Sign In / Providers_
→ _Email_ → cocher **« Prevent use of leaked passwords »** → _Save_. Disponible à partir de
l'offre Pro. Effet : un mot de passe présent dans la base HaveIBeenPwned est refusé à
l'inscription et au changement de mot de passe ; les comptes existants ne sont pas touchés.

## 6. Reprise

- **La garde qui manque : une migration mergée et non appliquée.** Comparer, depuis une sonde
  qui tourne vraiment (`uptime-watch`, ou `/api/health` qui lit `schema_migrations` par la clé
  service), la dernière migration de `main` à la dernière appliquée. Ouvrir une issue au-delà
  de 2 h d'écart. Aujourd'hui, seul l'échec d'un run le dit.

- **Risque accepté (arbitrage de l'orchestratrice, 2026-12-06)** : un compte jetable garde 120
  corrections par minute (palier compte de `check_answers`) ; c'est borné, pas fermé. Le
  resserrer toucherait aussi `reveal_session_answer`, qui partage ce seau, donc les élèves réels.
- **Le palier par visiteur est inerte hors de la correction et du score publics.** Les trois
  autres périmètres (`report_by_code`, `placement_start`, `placement_finish`) portent
  `anon_visitor_max = 30` (défaut de colonne), mais leurs server fns appellent encore la RPC
  avec la clé publique (`placement.server.ts`, rapports par code) : ce palier ne s'applique
  donc pas à eux. Ils restent sous les paliers « source » (pris sur un en-tête que la
  passerelle transmet, non observé) et global, comme en novembre. Les faire passer par le
  serveur reprend la recette de `visitor-ip.ts`. Mais avant d'activer ce palier pour le rapport
  parent, peser 30/min par adresse : une page `/suivi` fait 2 à 3 appels, et plusieurs parents
  derrière une même adresse (CGNAT) la partagent ; 60 serait le minimum.
- **Une attaque distribuée** (beaucoup d'IP) reste bornée par le seul plafond global de
  `check_answers`, et l'épuiser suspend la correction publique de tous les visiteurs pendant
  la fenêtre : dégradation, pas fuite de données personnelles.
