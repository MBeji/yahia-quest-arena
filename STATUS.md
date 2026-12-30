# STATUS — état du projet et feuille de route

<!-- roadmap-sync: since-pr=1327 -->

> **Instantané daté du 2026-12-28** (`main` à **#<!--status-sync:main-pr-->1519<!--/status-sync-->** ; stabilisation : vague 5 livrée (2026-12-11) et close (2026-12-12), sondage de justesse clos et publié ; **mode run déclaré par le propriétaire le 2026-12-25** ; porte d'entrée : [`docs/base-de-connaissances.md`](./docs/base-de-connaissances.md)). **Document unique** pour savoir où en est le projet ET ce qui reste à faire : phase, décisions qui gouvernent, état réel des features et des études, **feuille de route (§6)**. Depuis le 2026-09-23 il n'y a plus de ROADMAP privée : elle a été fusionnée ici. Il ne duplique pas les documents normatifs — [AGENTS.md](./AGENTS.md) gagne en cas de conflit. Les études (`ETUDE.md`, leur index) et le programme go-live restent au **dépôt privé** `MBeji/yahia-quest-content` (`FableEtudes/`).
>
> **Règles de maintenance.** (1) Toute session qui livre un jalon structurant met à jour la section concernée, **et sa date**. (2) En cas de doute, le **code et les migrations font foi**, pas ce fichier — un statut se **constate**, il ne se déduit pas. (3) Les décisions se journalisent dans [`docs/journal-decisions.md`](./docs/journal-decisions.md) (append-only) ; §2 ne garde que celles qui gouvernent encore. (4) **Ne rien recopier qui a déjà un fichier** (détail d'un lot → le §4/§8 de son `ETUDE.md`, dette → `docs/dette-technique.md`, pièges → [`docs/agents/pieges-du-code.md`](./docs/agents/pieges-du-code.md), détail d'un incident → son issue ou sa PR). (5) Un compteur affirmé porte un marqueur `count:` que `harness:check` recalcule. (6) Le « `main` à #N » de l'en-tête porte le **seul** marqueur `status-sync` du fichier ; `status-freshness-watch.yml` le confronte chaque jour au tip de `main` et ouvre une issue `status-perime` au-delà de 25 PR d'écart. (7) Le marqueur `roadmap-sync` : tout lot d'étude livré au moteur après cette PR doit être **cité** ici (numéro de PR), sinon `check-roadmap-sync.mjs` (cron du dépôt privé) ouvre une issue `roadmap-drift`. Une ligne livrée **sort** de la §6 dans la PR qui la livre, avec une ligne au journal (§9).
>
> **Fusion du 2026-09-23** : la ROADMAP privée (531 lignes, refondue le matin même) et ce topo ne font plus qu'un. L'ancienne roadmap se lit par `git show cc8c123:FableEtudes/ROADMAP.md` dans le dépôt privé ; l'ancien récit de ce fichier par `git show 855d018:STATUS.md`.

---

## 1. Identité & phase actuelle

|  |  |
| --- | --- |
| **Produit / marque** | **Na9ra Nal3ab** — académie d'apprentissage gamifiée, programme scolaire tunisien (13 niveaux + lycée en ouverture) + pistes libres (culture G, muscle-cerveau, langues) |
| **Repos** | `yahia-quest-arena` — le **moteur**, public · `MBeji/yahia-quest-content` — corpus, études, go-live (privé) · `MBeji/ScribeKit` — moteur de transcription. Les manuels se lisent chez le CNP par code (`npm run content:manuel:fetch`), les documents collectés vivent sur Google Drive |
| **Prod** | **`https://www.na9ranal3ab.tn`** — seul hôte qui répond 200 (l'apex redirige en 308, `*.vercel.app` en 301). Push sur `main` = déploiement + auto-application des migrations. `SITE_URL` et `rel="canonical"` déclarent `www` (#706). ⚠️ Pour sonder : `-L` obligatoire, et un User-Agent non bloqué sur les pages HTML (le bot guard refuse `curl/` ; `/api/health` passe) |
| **Phase** | **Mode run** depuis le **2026-12-25** (décision du propriétaire) : on garde vrai ce qui existe. Ce qui se fait sans arbitrage et ce qui exige une décision du propriétaire : [`mode-run.md`](./docs/mode-run.md) § 1. Déclaré avec les **trois réserves** de la [revue de passage](./docs/stabilisation-2026-12/revue-de-passage-en-run.md) (§ 4), toujours ouvertes : l'e-mail de test d'UptimeRobot (détection d'une panne en dix minutes), les suites de l'incident de sauvegardes (mots de passe, INPDP), la couverture incomplète du corpus et des parcours. Le chantier de stabilisation (2026-12-02 → 2026-12-12) est clos : bilan, liste unique de ce qui attend le propriétaire et ordre de reprise dans [`base-de-connaissances.md`](./docs/base-de-connaissances.md) (§ 4, § 7, § 8). Fond inchangé : **bêta publique 100 % gratuite**, contenu praticable **sans compte**, infrastructure premium **dormante et réversible** (étude 01, gelée) |
| **Jalon** | Rentrée du 1ᵉʳ septembre **passée**. La « Porte 1 » du go-live n'attend plus que **GAP-003 / INPDP** (humain) |

---

## 1bis. Position de référence & scorecard (étude 28)

**Position** — _« la plateforme où l'élève tunisien s'entraîne et mesure sa maîtrise »_ : chez les autres on regarde, ici on s'entraîne. Renoncement acté : pas de concurrence au cours vidéo, canal ministériel hors cible. Soutenabilité : **B2B établissement**, l'élève reste gratuit (suspendu au dégel de é01).

| KPI | cible | état (date du relevé) |
| --- | --- | --- |
| **1 — un canal d'acquisition actif** | ≥ 1 ouvert et mesuré dans PostHog | 🟠 **armé, à lire** — le **test de niveau** (é39, 2026-11-01) est le premier canal organique mesuré (`placement_started` · `placement_shared` · `placement_claimed`) ; 🟢 quand sa conversion test → compte (KPI-3 de l'étude) est lue sur un mois. D2/D3 restent ouverts depuis le 2026-06-13 (2026-11-01) ; D1 : la Page Facebook existe, 155 abonnés (constat du 2026-11-14) Depuis le 2026-11-11 le catalogue public est lisible par les moteurs de recherche et les aperçus de partage (chantier « être trouvé », §9) : son effet se lit dans la Search Console, au nombre de pages indexées (2026-11-11) Relevé du 2026-11-14, en lecture seule : Search Console — **1 page indexée**, le rapport ne reflète pas encore le sitemap du 12 (3 346 pages découvertes), à relire fin novembre ; GA4 sur 28 jours — 851 utilisateurs, 973 sessions dont 493 venues de Facebook, 570 arrivées sur l'accueil et **9 sur le test de niveau**. Le plan qui en découle est au privé (go-live C5, S4 : privé#864) |
| **2 — la rétention est publiée** | retour S(N)→S(N+1) calculé et affiché | 🟢 la métrique existe et se lit (`/admin/engagement`, relevé hebdo automatique par `engagement-report.yml`, issue `engagement-releve`). ⚠️ `n` va de 1 à 5 : c'est du bruit tant que la ligne 1 n'amène personne. Source des « chapitres maîtrisés » : le grand livre `user_chapter_stars` depuis é34 (2026-09-14) Relevé du 2026-11-09 : 3 actifs la semaine du 26/10, aucun revenu ; 46 tentatives en 30 jours (#962). Depuis le 2026-12-29, les comptes internes sont écartés de tous ces chiffres |
| **3 — zéro différenciateur éteint** | `user_misconceptions` non vide en prod | 🟠 armé, pas prouvé — tagging de `math` 9ᵉ publié (662/818 questions, 81 % ; les 156 autres sont des muettes décidées). La table reste vide tant qu'aucun élève ne rate une question taguée (2026-08-24) |
| **4 — classes de concours entières** | 6ᵉ 4/4 matières · 9ᵉ tenue à la barre é18 | 🟢 6ᵉ à 4/4 — le **français 6ᵉ** est écrit au patron, audité et publié le 2026-10-19 (privé#730) · 9ᵉ : les 6 matières armées et leur gisement d'examens publié (2026-10-26) |
| **5 — verrous légaux levés** | GAP-024 livré · GAP-003 tranché | 🟠 GAP-024 complet côté code (pages légales #701, suppression de compte #791, `export_user_data` #948). **GAP-003 (INPDP) reste, humain** — la part Claude du dossier est livrée (`docs/inventaire-traitements-inpdp.md`) (2026-09-03) |

---

## 2. Décisions structurantes

Seulement ce qui gouverne encore le travail ; l'historique complet est au [journal](./docs/journal-decisions.md). Une nouvelle décision va au journal **et**, si elle change l'état courant, ici.

| Décision | Depuis | Ce qu'elle impose |
| --- | --- | --- |
| **Mode run** | 2026-12-25 (gel : 2026-12-02) | Décision du propriétaire ; elle remplace le gel de la stabilisation. Toute session lit ceci avant d'agir : un correctif d'un défaut **mesuré**, la qualité du contenu, la sécurité, les montées patch/mineures et les gardes se font sans arbitrage ; une fonctionnalité, une refonte, une majeure ou un lot de la §6.3 exige sa décision (`docs/mode-run.md` § 1). Le contenu neuf du programme officiel continue, sur les couples qu'il choisit |
| **Gratuité de phase** | 2026-06-21 | `is_premium = false` partout, aucune mission gatée, aucune surface ne dit « premium / abonnement / payant ». Machinerie dormante ; dégel par é01 |
| **Doctrine verticale — profondeur avant largeur** | 2026-07-20 (é26) | V1 « Apprendre & maîtriser » avant l'expansion ; é06, é10 **gelées** (réversible) ; é12 ne l'est plus que pour son canal in-app (son volet ingestion est fusionné dans é36, 2026-09-28) |
| **Le corpus n'est plus ici** | 2026-07-20 (é24) | `content/`, les <!--count:corpus-skills-->43<!--/count--> skills pédagogiques et `FableEtudes/` sont au privé ; `leak:check` échoue si du corpus revient. Le contenu se compile en `sql/content/*.sql`, plus en migrations |
| **`AGENTS.md` canonique, harness déclaratif** | 2026-07-19 (é25) | Les fichiers par outil sont des pointeurs ; `harness/policy.json` est la source des vues générées, `harness:check` échoue sur dérive |
| **La chaîne est automatique** | 2026-07-27 | Push sur `main` = déploiement + migrations. Personne ne merge à la main : la session qui pousse reste de garde jusqu'au merge réel. Jamais de `supabase db push` sur la prod |
| **Tout est autorisé aux sessions (option C)** | 2026-09-05 | Famille `cloud-autonomy` ; les dénis gagnent toujours ; démarrage en « Accept edits » (`zero-intervention.md` § 2026-09-05) |
| **Le français du lycée est natif** | 2026-07-13 | Écrit directement en français, dans le jargon des manuels — aucun pont fr↔ar |
| **R-5 se lit au chapitre** | 2026-07-29 | Une fiche `partielle` ne bloque pas la matière : on génère sur les sections réellement transcrites |
| **Sonder, pas déduire** | 2026-07-27 | Un état hors dépôt (DNS, secret, console tierce) se vérifie de l'extérieur avant d'être écrit |
| **Une lecture DÉCLARÉE n'est pas une lecture** | 2026-09-19 | 24 fiches semées `complete` n'avaient été lues qu'en partie (9 % à 91 %) : repassées `partielle` / `pagesLues: inconnu`. `statut` et `profondeur` se **constatent**, jamais recopiés d'un seed |
| **Une question OUVERTE n'est servie qu'avec un juge** | 2026-09-13 (é33) | `short_answer` servie au seul élève dont la surface IA `open_answer` est active (`can_play_open_questions`, service ET dénominateur) ; l'IA ne peut que renverser un refus. Duel, donjon et bac blanc l'excluent |
| **Les examens nationaux sont du corpus officiel** | 2026-09-28 (é27 Q-6) ; corrigés 2026-11-09 | Les sujets que publie le Ministère (concours de 6ᵉ et de 9ᵉ, bac), toutes sessions, **et leurs corrigés officiels** (`bacweb.tn`, fichiers `_c` de `6web`/`9web`) sont source officielle du programme, au régime des manuels CNP (méthode R-2) ; le corrigé officiel sert de référence aux explications, toujours re-résolu. Corrigés de tiers, devoirs d'établissement et séries restent des sources web : rien n'en est repris |
| **Le gisement : examens et devoirs → exercices** | 2026-09-28 (é36) | Arbitrage du propriétaire : é12 dégelée pour son volet ingestion et **fusionnée avec é27** en un pipeline (`content-ingest`, mode gisement) exécuté sur toutes les classes, **la 9ᵉ puis la 6ᵉ**. Sujet d'examen repris et cité ; devoir en ligne réécrit en salle blanche ; registre versionné par couple ; `content:gisement:*` au moteur |
| ~~Le Bac d'abord, matières principales de chaque section en tête~~ | 2026-11-03 | **Remplacée le 2026-12-12** (ligne suivante). Priorité de contenu fixée par le propriétaire. Elle ordonne ce que présente `/campagne` ; le choix du couple reste à l'humain, à chaque fois. Tableau par section et par matière : `FableEtudes/PILOTAGE.md` §0 (dépôt privé) |
| **Aucune priorité de contenu** | 2026-12-12 | Commande du propriétaire : toute priorisation du contenu est supprimée (« le Bac d'abord », « la 9ᵉ puis la 6ᵉ »). Le suivi tient en un fichier, `FableEtudes/PILOTAGE.md` (dépôt privé) : les 13 niveaux, niveau × matière × anciens examens, et ce qui reste à faire ; le choix du couple reste à l'humain, à chaque fois. **Révisée le 2026-12-25** : le programme officiel des 13 niveaux passe d'abord, rien sur les parcours publics pour le moment ; aucun ordre entre les niveaux ni entre les matières. Synthèse : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6.1 |
| **Une seule procédure de contenu : le skill `campagne`** | 2026-11-03 | Choisir le couple (l'humain tranche), lire les sources une fois (Drive `cnp-officiel`, texte d'abord, vision en dernier), écrire chapitre par chapitre en un passage (cours au patron, exercices, missions des examens nationaux), un audit, livrer, publier. La méthode de génération et `content-ingest` n'en sont plus que les annexes |

---

## 3. État réel des features (relu contre le code le 2026-08-24 ; colonne M le 2026-09-04 ; push le 2026-12-06 ; artefacts nommés re-constatés le 2026-12-12)

**État** : 🟢 LIVE · 🟠 PARTIEL · 💤 DORMANT (code intact, inerte) · ⬜ ABSENT. **M** (é26, [`doctrine-verticale.md`](./docs/doctrine-verticale.md) §3) : M0 absente · M1 squelette · M2 fonctionnelle sans excellence · **M3 = plancher de tout ce qui est LIVE** · M4 référence. Une ligne sur trente-trois est à M3 (compté le 2026-12-12) : c'est la dette que la doctrine rend visible. ⚠️ Une capacité dont la charge utile vit au corpus se re-constate **depuis le dépôt privé**.

| Feature | État | M | Note |
| --- | --- | --- | --- |
| Boucle quête (QCM, XP, badges, streaks, boutique) | 🟢 | M3 | `submit_exercise_attempt` ; soumissions mises en file locale avant envoi (`outbox.ts`) |
| Types de questions natifs (numeric, ordering, matching, multi) | 🟢 | M2 | é03. Minces : ~1,2 % du corpus |
| Donjon | 🟢 | M2 | verrous = progression (PREREQ/LEVEL/DAILY_LIMIT), plus un avantage premium |
| Duels temps réel & ligues hebdo | 🟢 | M2 | é05 ; pg_cron `expire-duels` + `award-duel-league-week` |
| Arène (Donjon·Duels·Classement) + coquille parent | 🟢 | M2 | é15, `/arene` |
| Paramétrage unique (`/parametrage`) + pôle `/console` | 🟢 | M2 | #787 ; pseudo modifiable |
| Suppression de compte + export des données (GAP-024) | 🟢 | M2 | effacement dur (#791), `export_user_data` dérivé du catalogue (#948, pgTAP 85) |
| Plateforme publique sans login | 🟢 | M2 | catalogue → cours → pratique corrigée, trilingue |
| Manuel élève officiel (lien public) | 🟢 | M2 | `src/shared/content/manuel-cnp.ts`, ni bucket ni upload |
| Suivi parent (lien famille + rapport public par code) | 🟢 | M2 | #335 ; depuis le 2026-12-29, un parent sans enfant relié envoie un message à son enfant et range le lien reçu en un clic (à relire : parents reliés, 0 depuis novembre au relevé) |
| Suivi parental jour par jour | 🟢 | M2 | `learning_pulses`, couverture du programme, « ce qui manque » par chapitre — [spec](./docs/suivi-parental-quotidien.md) |
| Signalement d'erreur de contenu / de bug | 🟢 | M2 | `content_reports`, `bug_reports`, consoles admin, `report-apply.yml` applique les recommandations mûries |
| Notifications push | 🟢 | M2 | **envoi réel constaté le 2026-12-06** : le cron du soir répondait 500 depuis 19 jours (API de web-push 4.x, corrigé par #1400) ; journal Vercel du 2026-12-06 18:31:28 UTC, `Push cron complete`, élèves : audience 36, 1 envoi (rappels `streak-at-risk` 30, `first-quest` 6 dans l'audience), digest parent : audience 2, 0 envoi. Garde sur la réponse réelle du cron, plus sur les variables : `push-cron-watch.yml` (six créneaux nocturnes, appelée par le nightly) → issue `push-en-panne` (#1409, #1413) ; depuis le 2026-12-11 le cron laisse une preuve durable à chaque passe (`cron_heartbeats`, #1449) et la garde la lit à toute heure (#1458) — lue en production le 2026-12-12 : passe du 2026-12-11 18:31 UTC, réponse 200, audience 32, 1 envoi. `/api/health` rend toujours `push: configured \| unconfigured` et le build de `www` refuse de partir sans les cinq variables (#1314) |
| SEO (sitemap, robots, meta, canonique) | 🟢 | M2 | Search Console vérifiée ; canonique `www` (#706). Depuis 2026-11-11 (#1246, #1247) : cours, matières et niveaux rendus côté serveur avec leur titre, leur description et leur JSON-LD ; titre propre des pages d'entraînement ; sitemap complet (6 815 URL, lu par pages) ; image d'aperçu de partage (`og:image`) |
| Moteur adaptatif (é04) | 🟢 | M2 | A0 → A2 clos ; armé par le tagging `math` 9ᵉ, `user_misconceptions` encore vide. `difficulty_adaptation` supprimée (#910/#911) |
| Tuteur déterministe (é30, lots 0bis→4) | 🟢 | M2 | croyance BKT, inférence dans le graphe, frontière ZPD, décision — sans clé d'IA. Aucune surface n'affiche `p_known`. Lots 5-9 différés |
| Knowledge graph / compétences (é07) | 🟢 | M2 | 5/5 lots ; 62 compétences / 80 arêtes ; tagging hors `math` = fil CONTENU |
| Parcours élève & progression (é22) | 🟢 | M2 | carte honnête, « Ma classe », prochaine action unifiée. Porte du quiz définie une fois (`chapter_quiz_gated`/`_cleared`, #1005) |
| Guide intégré (aide par écran, missions fermées expliquées) | 🟢 | M2 | bouton « Aide », bulles « ? », cartes de première visite, règle « cours → quiz → missions » (2026-10-19) |
| Test de niveau (é39) — public, partageable, rattaché au compte | 🟢 | M2 | `/test-de-niveau` : dix questions d'une matière, note /20 figée, bilan par chapitre, partage, rattachement à la connexion, carte du Hall ; M3 à la mesure (KPI-1…4 de l'étude) (2026-11-01) |
| Étoiles de chapitre & sceaux de matière (é34) | 🟢 | — | grand livre insert-only (lot 1, M non évaluée), la progression ne recule plus — [spec](./docs/etoiles-et-sceaux.md) |
| Réponses acceptées / `short_answer` (é20) | 🟢 | M2 | Tier A au build ; 119 `short_answer` en `math` 9ᵉ, **servies à personne** tant qu'aucune famille n'active `open_answer` (é33) |
| Rappel actif (é17) | 🟢 | M2 | saisie libre normalisée côté serveur, XP ×1,5 |
| Garde d'exercice (copie, sorties de fenêtre) | 🟢 | — | tout écran de question : copie neutralisée, question masquée hors de la fenêtre, sortie dite au retour ; plein écran imposé au premier geste (en sortir = une sortie ; sans effet sur iPhone) ; lecteur d'exercice : sorties comptées au serveur, 3 sorties = ni XP, ni pièces, ni étoile, ni quiz franchi ; le parent lit les sorties de chaque partie dans le suivi quotidien ; donjon, examen blanc, duel, test de niveau : garde sans sanction — [spec](./docs/garde-exercice.md) |
| Examen blanc (é02) | 🟢 | M2 | `/examens`, coefficients réels ; détail par épreuve, pas par chapitre ; depuis le 2026-11-22 le corpus déclare ses épreuves **par matière** (`content/mock-exams.json`), rangées par matière à l'écran |
| Bilan et programme du jour | 🟢 | M2 | commande du 2026-11-22 : niveau par matière, chapitres **vus en classe** (cochés par l'élève ou son parent, sinon estimés au calendrier), programme quotidien de 30 min mesurées (objectif réglable, deux matières prioritaires au plus) borné à ces chapitres — carte au tableau de bord, `/bilan`, et le même composant au suivi parental (`docs/bilan-et-programme.md`) |
| Tuteur IA « El Ostedh » (é11, 8/8 lots) | 🟢 | M2 | bulle permanente (grisée sans clé), chat cadré par chapitre, bilans hebdo, éviction du cache sur deux 👎 distincts. Garde anti-triche sur les épreuves **vivantes** (`81_tutor_gate_live_trials`) |
| Mode IA « à la clé de la famille » (é29, BYOK) | 🟢 | M2 | clé famille ou plateforme (DeepSeek, depuis 2026-09-01) ; plafonds 2 $/j, 20 $/mois ; `AI_LIVE_FEATURES` ouvre toutes les surfaces à l'activation. Pilote suivi dans #1087 |
| Consoles admin | 🟢 | M2 | 8 routes `/admin/*` gardées `is_admin` |
| Domaines de programme sous une matière | 🟠 | M1 | code livré (`chapters.domain`, #766/#767), **inerte** tant que le corpus ne déclare aucun domaine |
| PWA / offline | 🟠 | M1 | manifest + SW seulement ; lecture offline = é06, gelée |
| Gate premium · paywall · beta-access | 💤 | M1 | inerte (`is_premium=false`) ; réactivation = `UPDATE` inverse (é01) |
| Paiement en ligne | ⬜ | M0 | é01 gelée |

---

## 4. Études (FableEtudes) — instantané

> L'**état**, pas le « comment » : la source est `FableEtudes/README.md`, l'en-tête de chaque `ETUDE.md` (privé) ; le reste-à-faire est en §6. `etudes:check` (Content CI privée) échoue sur toute contradiction entre ce tableau, l'index et les en-têtes. Ne pas y recopier le détail des lots.
>
> **Re-sondé le 2026-12-12** contre le dépôt privé (à privé#1050) : `etudes:check` vert — 39 études, index, en-têtes, rangement et ce tableau s'accordent. Il reste le juge de ce tableau.

| État | Études |
| --- | --- |
| **Livrées** — dossier dans `EtudeRealisé/` | **11** tuteur IA « El Ostedh » · **02** examen blanc · **03** types de questions natifs · **04** moteur adaptatif · **05** duels & ligues · **07** knowledge graph & maîtrise · **13** moteur de transcription (ScribeKit) · **14** refonte UX/design · **15** contenu & composition des écrans · **17** rappel actif · **18** cours vivants · **22** parcours élève & progression · **28** stratégie de référence · **29** mode IA « à la clé de la famille » · **30** tuteur déterministe (lots 5-9 différés) · **31** l'envie de revenir · **32** harness : optimiser, simplifier · **26** doctrine verticale · **21** valorisation des manuels (lot 3 abandonné) · **35** comprendre la théorie (lot 7 différé au premier trafic) · **34** étoiles & sceaux (lot 5 différé) · **20** réponses acceptées (mesure différée au volume, lot 4 → campagne) · **38** sans compte et connecté (six lots, close le 2026-11-12) · **40** revenir après la première visite (lots 0 à 5, close le 2026-11-13 ; lot 6 gelé sur Q-3) |
| **Scission faite** | **24** protection IP — lots 1-4 livrés, gate anti-fuite en place ; lot 5 (purge de l'historique public) reporté, lot 6 partiel |
| **En exécution** | **09** économie du jeu (lots 1-2) · **16** ouverture lycée (reste la campagne) · **23** vidéos explicatives (reste le lot 5) · **25** harness AI-native (reste L7) · **27** sources web tierces (lot 3 : pilote maths 9ᵉ en cours, réseau ouvert le 2026-09-28) · **36** le gisement (examens et devoirs → exercices ; 9ᵉ en cours) · **39** test de niveau (ouverte et arbitrée par le propriétaire le 2026-11-01 ; lots 1-3 en session, lots 4-5 datés) |
| **Validées** | **19** questions illustrées |
| **Brouillons** | **08** analytics familles\* (les trois lots parent sont livrés le 2026-11-12 ; reste le canal enseignant) · **37** le harness en boucles (fondation harness, rédigée le 2026-10-11 ; L3 livré et L4 sauf la routine le 2026-12-28, le reste à valider) |
| **Gelées** | **01** paiement en ligne (véhicule de dégel du premium) · **06** PWA offline, **10** anti-fraude, **12** studio d'ingestion (son canal in-app seul ; le volet ingestion est dans é36) |

\* é08 porte le **canal enseignant** (é28 Q-3), derrière la précondition D-5 (GAP-024 + GAP-003) ; sa justification « premium » est à re-scoper à sa validation. Illustrations : é18 = cours, é19 = questions — leurs campagnes suivent la §6.1.

---

## 5. Programme go-live

Au privé, `FableEtudes/go-live/` (entrée : son `README.md`). Chantiers C1, C2, C3, C4, C5, C7 **clos** ; C6 supersédé par la gratuité (archive de dégel pour é01) ; C8 (plateforme publique) **live** depuis le 2026-06-22. **C5 a une suite depuis le 2026-11-14** (S4, privé#864) : la stratégie d'acquisition refaite sur les relevés du jour, un calendrier éditorial de quatre semaines, un kit et 18 visuels — livrée, pas encore exécutée (première publication prévue le 23 novembre). **La Porte 1 n'attend plus qu'une chose, et ce n'est pas du code :** **GAP-003** (conformité mineurs / INPDP) — décisions humaines ; é29 §3.8 y ajoute un registre de traitement pour le mode IA. GAP-024 ne garde qu'un reste non codable : l'identité de l'éditeur pour des mentions légales complètes. Le kill-switch `rollback-prod.yml` est testé (dispatchable par une session, famille `ops-dispatch`).

---

## 6. Feuille de route — le reste-à-faire, trié (2026-09-23)

### 6.0 Les quatre règles

1. **Finir avant d'ouvrir.** Au plus **deux** campagnes de contenu et **deux** chantiers de code ouverts en même temps. On n'ouvre pas de nouveau couple niveau × matière tant qu'une campagne de la §6.1 reste ouverte, et on ne commence aucun lot de la §6.3.
2. **Une ligne = une session = une PR**, suivie jusqu'au merge réel (et, pour du contenu, jusqu'à la prod).
3. **Un statut se vérifie en lançant la commande ou en lisant l'issue** ; on ne se fie jamais à la ligne qui en parle (§8, L-1 et L-7). Pour le contenu : `npm run programme:etat` (ce qui manque), l'issue `content-drift` du dépôt privé (mergé mais pas en prod), `/campagne`.
4. **Une ligne livrée sort de cette section** dans la PR qui la livre, avec une ligne au journal (§9) qui cite la PR. On ne garde jamais une ligne cochée : c'est elle qui périme.

**Reprise pour une session vierge** : les contrats d'exécution (`ETUDE.md`, go-live) sont au dépôt privé — pour une ligne de code, démarrer ici et lire l'étude là-bas ; pour du contenu, démarrer au privé. pgTAP tourne sur les PR de migration mais **n'est pas requis** : un rouge n'arrête pas l'auto-merge, il faut aller le lire.

**Chemin critique vers l'acquisition** : GAP-003 (humain) → é28 D-5 levée → é08 volet enseignant (§6.3) → premier canal actif (KPI-1, à zéro depuis le 2026-06-13). Il ne reste **rien de codable** sur ce chemin avant GAP-003 ; l'étude 38 (§6.1) ne fait que préparer l'arrivée du premier trafic. Le canal organique (Page Facebook, groupes, test de niveau) ne passe pas par ce chemin : son plan est au go-live C5, S4 (privé#864), et il n'attend GAP-003 que pour la publicité payante et les écoles.

### 6.1 Priorité 1 — un contenu juste, compris, et qui sert vraiment l'élève

> **Arbitrage du propriétaire, 2026-09-23** : les mesures qui demandent un volume d'usage (pilote IA, `short_answer`, « cours → quiz ») sont dépriorisées — le volume n'existe pas encore. **L'effort va au contenu.** Sa qualité se prouve **sans élèves**, par cinq contrôles qui existent déjà ; un chapitre n'est « fini » que s'il les passe tous.

**La barre d'un chapitre qui a de la valeur** (chaque niveau a son outil, aucun n'est déclaratif) :

| # | Le chapitre est… | Prouvé par |
| --- | --- | --- |
| 1 | **Au programme** — les bonnes notions, à la bonne année, depuis la source CNP | fiche R-5 lue en entier, `programme:check` |
| 1 | **Compris** — chaque notion part du concret, se montre, se vérifie sur place | patron de notion (é35) : `coursePattern` posé, contrôles C-1…C-7 en `error` |
| 2 | **Diagnostique** — chaque mauvaise réponse nomme l'erreur de l'élève | distracteurs tagués au registre des erreurs (é30), C-5 |
| 3 | **Juste** — aucune clé fausse, aucune explication fausse | audit indépendant qui **re-résout** chaque question (`content-audit`), `content:qa:strict` |
| 4 | **En production** — l'élève le voit | `apply-content.yml` joué, issue `content-drift` close |

**Par où commencer : les classes de concours** (6ᵉ et 9ᵉ), là où l'enjeu pour l'élève est le plus fort. État mesuré le 2026-09-23, re-lu contre `FableEtudes/PILOTAGE.md` le 2026-10-26 (11 matières servies) :

| Matière (id) | Niveau 2 (patron) | Niveau 3 (tags) |
| --- | --- | --- |
| maths 9ᵉ (`math`) | ✅ armé (`error`) — 01 et 02 recentrés sur leur chapitre officiel, audités et publiés le 2026-10-12 (privé#660) | ✅ |
| SVT 9ᵉ (`sciences-vie-terre`) | ✅ armé (`error`) le 2026-10-01 — 14 chapitres du programme + 7 optionnels (15–21) | ✅ 668 tags |
| arabe 9ᵉ (`arabic`) | ✅ armé (`error`) le 2026-10-12 — réaligné sur les manuels révisés 101908 et 101909 (19 chapitres, 5 neufs), audits A1–A4, publié (privé#663) | ✅ 1 445 tags |
| français 9ᵉ (`french`) | ✅ armé (`error`) le 2026-10-01 — manuel 121905 lu en entier, 10 chapitres réalignés + 5 neufs | ✅ 102 ids `fr.*` |
| anglais 6ᵉ (`english-6eme`) | ✅ armé (`error`) le 2026-10-18 — 7 chapitres, 21 missions du gisement, publié (privé#720) | ✅ 19 ids `english.*` neufs |
| **maths 6ᵉ** (`math-6eme`) | ✅ armé (`error`) — campagne finie le 2026-09-23 | ✅ 1 347 tags |
| physique-chimie 9ᵉ (`svt`) | ✅ armé (`error`) le 2026-09-28 — réalignée le 2026-09-25 | ✅ 454 tags |
| anglais 9ᵉ (`english`) | ✅ armé (`error`) le 2026-09-28 — réalignée le 2026-09-25 | ✅ 576 tags |
| arabe 6ᵉ (`arabic-6eme`) | ✅ armé (`error`) le 2026-09-28 — 19 chapitres dont lecture et production (14–19) | ✅ 847 tags |
| éveil scientifique 6ᵉ (`eveil-scientifique-6eme`) | ✅ armé (`error`) le 2026-09-28 — réaligné le 2026-09-28 | ✅ 425 tags |
| **français 6ᵉ** | ✅ armé (`error`) le 2026-10-19 — 8 chapitres écrits de zéro au patron, 33 missions, publié (privé#730) | ✅ 44 ids `fr.*` neufs |

**Les deux campagnes ouvertes** (règle 1 : pas plus de deux) — 🧭 **depuis le 2026-10-12, la campagne 1 est pilotée depuis un seul fichier, `FableEtudes/PILOTAGE.md` (dépôt privé)** : le patron et le gisement sont fusionnés, une seule session, un seul passage par couple (lecture du manuel, des sujets et des devoirs → cours, exercices et missions par chapitre → une passe d'étiquettes → un audit → armement → publication) ; tableau de bord, file d'attente et règles anti-doublon y sont tenus à jour à chaque PR :

1. **Concours au patron, puis le gisement** — depuis le 2026-09-28, sur arbitrage du propriétaire, la campagne passe par le pipeline de l'étude 36 (examens nationaux repris et cités, devoirs en ligne réécrits en salle blanche), **toutes les matières de la 9ᵉ, puis de la 6ᵉ** ; son état se lit dans le registre de chaque couple (`sources-externes/web-<classe>-<matière>/gisement.json`, dépôt privé). Avant lui, une matière par campagne, dans l'ordre : ~~`math-6eme`~~ (✅ finie le 2026-09-23 : 24/24 chapitres, manuel élève lu à 73 %, privé#535 → privé#542), ~~physique-chimie 9ᵉ (`svt`)~~ (✅ patron écrit le 2026-09-25, privé#546 : AUCUNE fiche n'existait — le contenu servi enseignait la loi d'Ohm et les lentilles, hors programme, et ignorait la moitié du programme ; manuel 103902 lu en entier, 13 chapitres dont 4 neufs, armement en attente de ses tags), ~~anglais 9ᵉ (`english`)~~ (✅ patron écrit le 2026-09-25, privé#548 : Student's Book 141906 et Workbook 141907 lus en entier — le passif, le discours indirect, le 2ᵉ/3ᵉ conditionnel, _unless_ et _whose/where_ n'y sont pas enseignés ; 06 et 07 réalignés en place sur les _Communicative Functions_ et le _Word Building_, les extras gardés en « Going further » sans item ; armement en attente de ses tags), ~~arabe 6ᵉ (`arabic-6eme`)~~ (✅ patron écrit le 2026-09-26, privé#553 : manuel élève 101612 p.3–124 lu à l'image, 31 leçons ; arbitrage du propriétaire « la grammaire seule » — lecture et production écrite restent non servies ; 13 chapitres réalignés, la leçon 26 (الواو والياء في ج.م.س المضاف) enfin enseignée ; armement en attente de ses tags), ~~éveil 6ᵉ (`eveil-scientifique-6eme`)~~ (✅ patron écrit le 2026-09-28, privé#561 : manuel élève 103604 lu en entier ; arbitrage du propriétaire — deux blocs du programme sans chapitre (microbes/défense, effets du courant) deviennent deux chapitres neufs et l'œil est séparé de la lumière : 12 chapitres, 36/36 دروس ; l'ancien contenu inversait la flèche des chaînes alimentaires et donnait 78/21 % hors manuel ; armement en attente de ses tags) — **les cinq matières de la campagne sont écrites** ; ~~puis les tags (niveau 3) des matières au patron non armé~~ (✅ 2026-09-28, privé#567 : `svt`, `english`, `arabic-6eme`, `eveil-scientifique-6eme` étiquetées et armées ; l'arabe 6ᵉ gagne six chapitres de lecture et de production écrite, 14–19, sur arbitrage du propriétaire) ; puis **la 9ᵉ finie avant tout le reste** (arbitrage du 2026-09-28 : SVT 9ᵉ → français 9ᵉ → arabe 9ᵉ → recentrage maths 9ᵉ, chacune manuel lu, étiquetée, armée) ; puis `french-6eme`. Chaque matière finit par un audit indépendant (niveau 4) et sa publication (niveau 5). **Chaque tranche commence par lire le manuel élève à l'image** : sur `math-6eme`, cette lecture a trouvé une trentaine de notions pratiquées par le manuel et absentes de la fiche (division par un décimal, échelle, multiplication d'une durée, médiatrice, bissectrice, aire du losange…). Reste à la matière un lot « exercices » : items sur ces notions neuves, paires d'items quasi identiques.
2. **Arabe de base 1ʳᵉ→8ᵉ** — arbitrages rendus le 2026-09-23 (synthèse §4bis au dépôt privé) : (a) réaligner les ~10 notions servies hors année sur le programme post-2006, **sans renommer ni supprimer de slug** (sinon étoiles et sceaux orphelins) ; (b) ouvrir le canal `نصوص`, 8ᵉ d'abord ; (c) les 11 مدوّنات القسم comptent comme sources — les 7 de maths et de français sont lues par les campagnes de ces matières.

**Où en est la campagne 1 (constaté le 2026-10-26 dans `PILOTAGE.md`)** : la **9ᵉ est finie** — les six matières armées, auditées, et leur gisement d'examens et de devoirs publié (maths, SVT, arabe, français, anglais ; la physique-chimie n'a pas d'épreuve, é36 D-10). En **6ᵉ**, anglais (privé#720), français (privé#730), maths (privé#738) et éveil (privé#745) sont passés en un seul passage et publiés. **Reste l'arabe 6ᵉ** : sa fiche n'est pas à la profondeur R-5 — la génération y est interdite tant qu'elle ne l'est pas —, puis son gisement.

**Depuis le 2026-11-03, la priorité de contenu est le Bac** (§2), matières principales de chaque section d'abord. Constaté le 2026-11-11 dans `PILOTAGE.md` §0 (dépôt privé, à `main` privé#828) : huit matières principales y sont données complètes — technologie (génie mécanique) et mathématiques en Sciences techniques, mathématiques et physique en section Mathématiques, mathématiques et physique en Sciences expérimentales, mathématiques en Sciences de l'informatique, philosophie en Lettres. L'informatique de la section informatique est écrite en entier (privé#826) ; ses derniers chapitres n'étaient pas en production ce jour-là (issue `content-drift` privé#824, refermée le 2026-11-18). L'arabe 6ᵉ attend toujours la profondeur R-5 de sa fiche.

**Depuis le 2026-12-12, il n'y a plus de priorité entre les niveaux ni entre les matières** (§2 ; depuis le 2026-12-25, le programme officiel passe avant les parcours publics) : le suivi des 13 niveaux et ce qui reste à faire sont dans `PILOTAGE.md` (dépôt privé), synthèse dans [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6.1.

**Constaté le 2026-12-12 au dépôt privé (à privé#1050)** : les campagnes de contenu continuent pendant le gel, sous la priorité du Bac — six PR de contenu sont ouvertes (chimie du Bac informatique privé#1049, mathématiques de 5ᵉ privé#1044, français de 7ᵉ privé#1045, anglais de 1ʳᵉ secondaire privé#1036, français de 2ᵉ secondaire privé#1032, missions d'examen de gestion privé#1030), l'anglais du Bac en est à 21 chapitres sur 42, et une issue `content-drift` (privé#1040) liste sept sujets mergés pas encore publiés. C'est plus que les deux campagnes de la règle 1 (§6.0), et du contenu neuf alors que la décision du gel (§2) ne prévoit que de la qualité de contenu. **Tranché le 2026-12-25** : le propriétaire déclare le mode run et choisit le même jour huit couples de contenu neuf. Les campagnes continuent donc en mode run, sur les couples qu'il choisit, avec priorité au programme officiel des 13 niveaux (§2).

Leur avancement se lit avec `programme:etat` et `/campagne`, jamais ici.

**Code, seulement ce qui sert ces campagnes.** Reste à clore é09, après A16 (§6.2). **Chantier court arbitré le 2026-10-30, livré le 2026-10-31 : é38 lots 0, 1 et 3** — la mesure du tunnel sans compte → compte (#1209), le retour au point de départ et la cohérence du compte à l'écran (#1210, #1211, puis la revue de sécurité #1212), la session expirée qui revient à la page quittée (#1214), bilan consigné ici (#1215). Zéro SQL ; le contrat est l'étude 38 au dépôt privé, dont le journal d'exécution porte les écarts acceptés. **Le lot 2 est livré le 2026-11-12 (#1257) ; le lot 5 est en cours, le lot 4 reste en file (§6.3).** Leur prérequis d'alors est levé : `i18n-` est découpé par langue depuis #1229 (`i18n-fr` à 61 Ko pour 64). Le chunk serré est désormais `index-` (#1250, §6.4). **Chantier ouvert et livré le 2026-11-01 sur commande du propriétaire : é39, le test de niveau (lots 1 à 3)** — socle SQL (`placement_sessions`, pgTAP 106), surface publique `/test-de-niveau` (entrée, passation, bilan, partage, catalogue `i18n-placement`), pont vers le compte (rattachement à la connexion, carte du Hall, invitation en fin d'accueil). Contrat : étude 39 au dépôt privé. Du lot 5, le bilan au rapport parent est livré le 2026-11-20 ; ses lots 4 (le modèle apprend du bilan, avec é30 lots 5-9) et 5 (adaptatif par compétence, « tester mon enfant », page de résultat OG, e2e) sont en §6.3. **Chantier commandé et livré le 2026-11-11 : « être trouvé »** (#1246, #1247, #1251) — le catalogue public rendu côté serveur avec le `<head>` de chaque page, le sitemap complet, l'image d'aperçu des liens partagés ; détail au journal (§9). Dans la foulée, quatre des cinq constats majeurs de l'audit d'affichage du 2026-10-31 (#1228) sont corrigés : ancres sous l'en-tête collant, modales de niveau et de sceau au clavier, valeurs annoncées par `ExplainHint`, interrupteur en RTL. Reste le cinquième — le corps rendu en français avant la bascule de langue — et les 29 constats mineurs.

### 6.2 Ce qui attend le propriétaire

Rien ici n'est codable — seulement ce qui cite un mur de [`zero-intervention.md`](./docs/agents/zero-intervention.md). Ce tableau garde l'ordre des priorités produit ; la **liste complète**, toutes familles confondues (sécurité, exploitation, arbitrages de contenu et de langue sortis du chantier de stabilisation), est tenue dans [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 7. Dans l'ordre :

| # | Geste / décision | Débloque |
| --- | --- | --- |
| 1 | **Déclaration INPDP (GAP-003)** — tout ce qui se décide est isolé au §7 de [`inventaire-traitements-inpdp.md`](./docs/inventaire-traitements-inpdp.md) | é28 D-5 → é08 enseignant → canal d'acquisition |
| 2 | **A16** : le rachat de série couvre **53 %** des jours manqués (G-4 ≤ 20 %, garde-fou corrigé par #947). Desserrer le seuil ou renchérir le shield | `economy:check` vert, clôture de é09 |
| 3 | **é25 L7** : drill de portabilité, une session avec le propriétaire | clôture de é25 |
| 4 | Console : vérifier qu'un `web_vitals` arrive dans PostHog (les e-mails restent en anglais : décision du 2026-08-24) | perf mesurée |
| 5 | Démarches externes : é23 Q-3 (app child-directed auprès de Google), é24 Q-4 (OTDAV/INNORPI) | — |

### 6.3 Gelé, bloqué ou différé — rien ne se lance avant sa condition

| Quoi | Condition d'entrée |
| --- | --- |
| **é08 volet enseignant** (classes + code, liste + taux par chapitre, devoir) | é28 D-5 levée (GAP-003) ; Q-4 de l'étude tranchée avant le lot 4 |
| é34 lot 5 : l'échelle nommée des 50 niveaux | la liste des 50 savants, livrée et relue (contenu) |
| Pilote IA Q-9 — **clos le 2026-09-23** « armé, sans volume » ; le relevé hebdomadaire (#1087) continue seul | un volume d'usage minimal (KPI-1 > 0) |
| é20 : mesure du pilote `short_answer` (119 questions libres, maths 9ᵉ) | un volume d'usage minimal |
| é20 lot 4 : campagne `acceptedAnswers` Tier B | une place libre en §6.1 (après les concours) |
| é23 lot 5 : vidéos `math` 9ᵉ | une place libre en §6.1 |
| é16 vague A : les quatre matières lycée restantes (ouverture) | une place libre en §6.1 — profondeur avant largeur |
| é35 lot 7 : la mesure « cours → quiz » (`admin_lesson_to_quiz_outcome` + bloc console), spécifiée au §3.2 de l'étude | KPI-1 > 0 — le premier trafic (arbitrage Q-6) |
| é20 lot 6 : boucle du refus contesté (optionnel) | un signalement réel « réponse juste refusée » |
| é09 lot 3 : snapshot `economy_daily_stats` | un constat mesuré (RPC > 2 s ou écart de coins gênant) |
| é30 lots 5-9 | du volume réel dans `user_misconceptions` (vide en prod) |
| é19 questions illustrées (validée, jamais démarrée) | une place libre en §6.1 |
| é24 lot 5 : purge de l'historique git public · lot 6 : tier e2e authentifiée | une fenêtre calme constatée |
| #660 : `typescript` v7 | `typescript-eslint` compatible en amont — ne rien forcer |
| é27 lots 4-6 : lien sortant curé (T1), transcription autorisée (T2) | Q-2 (GO du lien sortant) · Q-3 et un écrit signé pour T2 |
| é06 PWA offline · é10 anti-fraude · é12 studio d'ingestion | dégel explicite par le propriétaire (é10 : au volume réel) |
| é01 paiement en ligne | sortie de la phase gratuite |
| é37 le harness en boucles (brouillon) : garde après push outillée (`/garde-pr`), lots de dépendances menés au merge — la cause nommée dans l'issue (L3) et le skill `status-resonde` (L4) sont livrés depuis le 2026-12-28 ; la routine hebdomadaire garde son ancien prompt ; elle peut de nouveau pousser (constaté à son passage du 2026-12-28, lancé à la main) | validation du plan par le propriétaire (Q-1 ramenée à « une clé API de secours pendant une suspension ? » — l'abonnement a été suspendu du 2 au 8 octobre, cause donnée le 2026-10-11) ; un chantier de code libre |
| é40 revenir après la première visite (livrée le 2026-11-13, privé#830) : **lots 0 à 5 livrés** (#1294 la mesure du retour ; #1314 le push se prouve, complété par #1321 : forme de la clé, trois essais, runbook ; #1317 le rappel après une victoire et l'audience `first-quest` ; #1298 l'invitation à installer ; #1301 le lien de reprise et le partage d'une réussite ; #1303 « Inviter mon parent », complété par #1311). Reste le lot 6 (défi de la semaine visible avant le compte), **gelé** sur Q-3 : l'étude est close sans lui (arbitrage du propriétaire du 2026-11-13), il se rouvre sur Q-3 | une session à la fois (§8, L-9) ; lot 6 : Q-3 de l'étude. À savoir avant d'y ajouter une clé ou un bloc : `i18n-parent` (43,94 Ko pour 44) et `dashboard-` (36,83 pour 37) sont au plafond — découper d'abord ; un module partagé par deux routes ajoute le nom de son chunk au chunk d'entrée (`/programme` : 261,7 Ko de JavaScript pour 263 depuis #1311) |
| é39 test de niveau : lot 4 (le modèle apprend du bilan — `question_attempts.source = 'placement'`, é30 R-13) · lot 5 (adaptatif par compétence, « tester mon enfant », page publique de résultat, e2e — le bilan au rapport parent est livré le 2026-11-20) | lot 4 : la réouverture des lots 5-9 de é30 (du volume) · lot 5 : KPI-1 de l'étude lu sur un mois |

**Tranché le 2026-08-24, à ne pas rouvrir sans raison neuve** (détail au journal des décisions) : G-1 devient une fenêtre par profil ; canari `npm ci --dry-run` sous npm 10 avec Node 24 ; e-mails d'authentification en anglais ; dossier INPDP monté en interne.

### 6.4 Issues ouvertes au moteur (re-sondé le 2026-12-28 — à re-sonder avant d'y croire)

| Issue | Quoi |
| --- | --- |
| **#1512** | 🚨 `garde-rouge` : reste le nightly (voir #1506). Se referme seule quand chaque étape aura réussi |
| **#1506** | 🌙 Nightly rouge les 2026-12-27 et 2026-12-28 : les tests reconnaissaient une question à son nom accessible, corrigé par #1497. Réparé par #1511 ; se referme au prochain nightly vert |
| **#1514**, **#1515**, **#1517**, **#1518** | Majeures disponibles, ouvertes le 2026-12-28 : `three` 0.188 (budget `vendor-three`), `motion` 15 (budget `vendor-motion`), `@cloudflare/vite-plugin` 2 (le build exige `cloudflare.config.ts`), Supabase CLI 3 (non tentée : pgTAP et chemin prod à valider). Une majeure exige la décision du propriétaire (§2) |
| **#1479** | Trois arbitrages de la couche IA (audit du 2026-12-13) : plafonds de sortie calibrés sans réflexion, tarif périmé, liste de modèles en retard d'une génération |
| **#1387** | Major Node.js 26 — reportée après le gel, dans une PR isolée ([`exploitation-run.md`](./docs/stabilisation-2026-12/exploitation-run.md), Reprise 7) |
| **#1087** | 🤖 Relevé du pilote IA (é29 §1.4), tenu chaque lundi par `ai-pilot-report.yml` |
| **#1002** | Identifiants hors dépôt : `GH_AUTOMATION_PAT` renouvelé sans expiration le 2026-09-23 (#1078 close par sa garde) ; `CLAUDE_CODE_OAUTH_TOKEN`, révoqué le 2026-12-11, renouvelé dans les deux dépôts le 2026-12-28, toujours sans date connue : sa mort est constatée par `guard-watch`, pas prévenue. Reste un arbitrage : porter les trois gardes agent en routines, ou garder le statu quo |
| **#962** | 📈 Relevé d'engagement hebdo (é31) — informatif |
| **#937** | Gates orphelins : la classe est fermée par une garde ; reste le prix du rachat de série (A16, §6.2) |
| **#660** | Major `typescript` v7 — voir §6.3 |

Closes depuis le relevé du 2026-12-12 : **#1471** et **#1468**, le jour même. Closes entre le 2026-11-11 et le 2026-12-12 : **#1219** (nightly public, refermée seule le 2026-11-12), **#1250** (chunk d'entrée découpé, voir `scripts/check-bundle-budget.mjs`), **#1369** (lots rouges sur `perf:budget` : `react` 19.3 écarté, et le propriétaire décide le 2026-11-30 de rester en 19.2 — journal des décisions) et **#1228** (audit d'affichage clos par #1383 ; restent à arbitrer la langue d'un visiteur sans cookie et la traduction des textes SEO).

**#1445** (garde du push rouge faute de pouvoir mesurer) est refermée par la garde elle-même le 2026-12-12 à 10:08 UTC, après #1449 et #1458. Les issues de gardes ouvertes pendant le chantier de stabilisation (#1410, #1411, #1412, #1414, #1421, #1428) sont refermées ; leurs causes sont dans [`revue-de-passage-en-run.md`](./docs/stabilisation-2026-12/revue-de-passage-en-run.md) § 3.

Aucune PR ouverte au moteur le 2026-12-28. Branches distantes sans PR : du ménage, pas un backlog ; une session cloud ne peut pas en supprimer (#1094) — relevé et tri dans [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 7-B.

---

## 7. Carte de la documentation

| Document | Rôle |
| --- | --- |
| [AGENTS.md](./AGENTS.md) | **Canonique** : commandes, conventions, DoD, gotchas — gagne sur tout autre document |
| [CLAUDE.md](./CLAUDE.md) | `@AGENTS.md` + le câblage propre à Claude Code |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Stack, flux, modèle de données |
| **STATUS.md** (ce fichier) | Topo **et feuille de route** : état features/études, reste-à-faire trié |
| [docs/base-de-connaissances.md](./docs/base-de-connaissances.md) | **Porte d'entrée** : carte de toute la documentation, état de référence daté, bilan du chantier de stabilisation, liste unique de ce qui attend le propriétaire |
| [docs/mode-run.md](./docs/mode-run.md) | Exploitation : ce qui est permis en run, engagements chiffrés, routines, conduite d'un incident |
| [docs/passation.md](./docs/passation.md) | De la branche à la production ; liste de clôture d'une session (§ 7) |
| [docs/stabilisation-2026-12/](./docs/stabilisation-2026-12/revue-de-passage-en-run.md) | Rapports d'axe du chantier de stabilisation et revue de passage en run |
| [docs/journal-decisions.md](./docs/journal-decisions.md) | Décisions datées, append-only |
| [docs/dette-technique.md](./docs/dette-technique.md) | Dette de code encore ouverte |
| [docs/agents/](./docs/agents/README.md) | Playbooks d'exploitation (zéro intervention, pièges, collaboration, gardes, cloud, orchestration) |
| [docs/audit-global-2026-09-12.md](./docs/audit-global-2026-09-12.md) | Audit global daté — descend dans `docs/archive/` une fois traité |
| [audit-navigation-2026-11-21](./docs/audit-navigation-2026-11-21.md) | Audit de navigation daté (menus, configuration, fluidité) — même sort que ci-dessus |
| [docs/archive/](./docs/archive/README.md) | Audits one-shot dépassés — historique, jamais un backlog |
| `FableEtudes/` + `go-live/` (**privé**) | Études (`ETUDE.md` + index), programme go-live |

---

## 8. Leçons de méthode (payées par des pannes réelles)

- **L-1** — Une priorité écrite le jour J et mergée à J+6 est un instantané périmé. Relire l'issue ou le code avant de prendre une ligne.
- **L-2** — Une garde qui échoue en silence ne se distingue pas d'une garde qui passe. Ce qui manque n'est jamais la garde, c'est que sa panne atteigne quelqu'un.
- **L-3** — Une fonction SQL vivante se **substitue** depuis son texte extrait, elle ne se retape pas (`get_daily_plan`, #818).
- **L-4** — Un seuil dupliqué devient faux à plusieurs endroits ; ne jamais recopier une RPC existante, cela crée un second juge sur la même question.
- **L-5** — La prod ne juge pas la reconstructibilité de la base, et un gate vert veut dire seulement « rien de ce que je sais lire ne manque ».
- **L-6** — Le contenu commande le produit : avant de conclure qu'une ligne de code est bloquée, lancer `programme:etat`.
- **L-7** — Un chiffre vit à plusieurs endroits d'un document : après l'avoir changé, le `grep` avant de committer.
- **L-8** — Une horloge sans relève n'est pas une horloge : le verdict Q-9 « attendu ≈ 2026-09-15 » est passé sans que personne ne relève la mesure (#1086 l'a automatisée), et une campagne finie le 2026-09-18 était encore donnée « à faire » le 2026-09-23. Moins de chantiers ouverts = moins de lignes à tenir justes (§6.0 règle 1).
- **L-9** — Paralléliser les sessions multiplie aussi ce qu'on ne regarde pas : onze sessions ont épuisé en une heure le plafond de déploiements de Vercel (2026-11-12) et figé la production pendant que tout « fusionnait vert ». Avant une vague, compter ce que chaque push consomme hors du dépôt ; pendant, vérifier que la production avance (`vercel-diagnose.yml`), pas seulement que `main` avance. Et la vague a deux autres coûts qu'on ne voit pas dans le dépôt : elle a épuisé deux fois dans la journée la limite d'utilisation du compte qui paie les sessions (toutes arrêtées net, cinq heures chacune), et chaque fusion d'un lot d'étude exige une citation ici, donc une PR de topo de plus. Deux à quatre sessions à la fois, pas onze.
- **L-10** — Un canal « livré » ne l'est que constaté là où il agit. Le push a été déclaré livré le 2026-06-13 : service worker, six rappels en trois langues, tests verts — et pendant cinq mois aucune de ses cinq variables n'était posée en production (clé publique absente du build, cron refusé en 401 chaque soir, zéro souscription). Rien dans le dépôt ne pouvait le voir : les variables vivent chez l'hébergeur. Quand une fonction dépend d'un réglage hors dépôt, elle livre avec elle sa preuve : un champ de santé, une garde de build, une vérification nocturne de la production (#1314).
- **L-11** — Un workflow planifié n'est pas une horloge. Mesuré sur 30 jours dans les deux dépôts : GitHub livre un à trois créneaux par jour et par workflow, quelle que soit la fréquence demandée. Une garde qui juge avant d'agir, sur un seul créneau, conclut « encore frais » puis ne repasse plus : 36 h sans sauvegarde de la production, sans un run rouge (2026-12-09 → 12-11, privé#1022). Ce qui doit arriver à heure fixe se déclenche depuis plusieurs sources indépendantes du planificateur, et une garde de fraîcheur dit quand ce n'est pas arrivé ([`gardes.md`](./docs/agents/gardes.md), « Agir avant de juger »).
- **L-12** — Un livrable dont l'effet se lit dans le temps ne se clôture pas à la fusion. Une session a touché les tests nocturnes et a été clôturée au merge ; ils n'ont plus démarré pendant trois nuits, et la garde des gardes ne voyait pas un run mort avant son premier job (#1432). Avant de clôturer : écrire qui lira le prochain passage, et quand ([`orchestration-de-chantier.md`](./docs/agents/orchestration-de-chantier.md)).
- **L-13** — Un test qui remplace un module par un mock ne prouve pas que le module se charge. Le cron d'envoi des push a planté chaque jour pendant 19 jours, tests verts : ils simulaient l'ancienne forme du paquet d'envoi, et l'import réel échouait dans le bundle de production (#1400). Ce qui ne s'exécute qu'en production se prouve par sa réponse réelle, et cette réponse se garde (`push-cron-watch`).
- **L-14** — La justesse d'un contenu se mesure à l'aveugle, et un audit se versionne. Des matières dites « auditées » n'avaient aucun rapport ; la re-résolution de 8 259 questions sans voir la clé a trouvé quatre réponses fausses et plusieurs centaines de défauts qu'aucun contrôle automatique ne voit. Un audit sans rapport versionné n'a pas eu lieu ([`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6).
- **L-15** — Le quota qui paie les sessions est partagé, et une session coupée ne reprend pas seule. Le 2026-12-11 la fenêtre de cinq heures du compte a été saturée deux fois (16:30 puis 17:43 UTC) : les sessions du chantier, celles des campagnes de contenu et l'usage du propriétaire y puisent ensemble. Une session de justesse a dépensé en 47 minutes ce qui était compté pour une fenêtre entière. Le réveil d'une session fille (19:10) et le contrôle de l'orchestratrice (19:25) sont tombés pendant la saturation et n'ont pas été rejoués à la remise à zéro : dix-sept heures sans personne pour lire une preuve. Avant de lancer, lire la fenêtre et compter ce que les autres sessions du compte consomment ; une seule fille coûteuse à la fois ; un rappel dont dépend une preuve se double d'un second, posé après la remise à zéro ([`orchestration-de-chantier.md`](./docs/agents/orchestration-de-chantier.md), « Dimensionner »).
- **L-16** — Ce qui garde la production ne doit pas dépendre d'un seul compteur payant. Le 2026-12-11 à 17:12 UTC, GitHub a cessé de démarrer tout job du dépôt privé pour un motif de facturation : plus de validation, de fusion ni de publication de contenu, et la sauvegarde de la base comme sa garde de fraîcheur (`sauvegarde-perimee`) vivent dans ce dépôt. Rétabli dans la nuit (un run planifié est vert à 01:36 UTC) ; l'écart entre deux sauvegardes est resté de 17 h 47, par chance du calendrier. Un run refusé meurt sans une étape, et la garde qui devait le dire était arrêtée avec lui : une alerte de fraîcheur se pose hors du budget qu'elle surveille ([`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 7-B et § 8).

---

## 9. Journal de la feuille de route

> Une ligne par événement, qui cite ses PR (moteur : `#N` ; dépôt privé : `privé#N`). Ce paragraphe garde les entrées récentes ; celles d'avant le 2026-12-12 sont dans [`docs/archive/`](./docs/archive/2026-12-30-journal-feuille-de-route.md).

| Date | Événement |
| --- | --- |
| 2026-12-29 | **Le relevé d'engagement ne compte plus les comptes internes** (la PR qui porte cette ligne), sur commande du propriétaire. L'administration et ses proches, 11 comptes, sortent du relevé du lundi et de `/admin/engagement`, qui disent combien ils en écartent. Les relevés d'avant cette date les comptaient ([`journal-decisions.md`](./docs/journal-decisions.md)) |
| 2026-12-29 | **Le premier exercice répond à l'élève** (la PR qui porte cette ligne), sur commande du propriétaire. Le quiz de compréhension dit juste ou faux à chaque question, sans jamais donner la bonne réponse ; le seuil se lit en nombre de réponses et le cours s'ouvre depuis la première question. Départ : 12 élèves sur 30 quittaient leur premier exercice sans le finir, toujours un quiz. À relire à la mi-janvier ([`journal-decisions.md`](./docs/journal-decisions.md)) |
| 2026-12-29 | **La place de la base est mesurée chaque jour** (la PR qui porte cette ligne), sur commande du propriétaire. PROD et TEST additionnées faisaient 352 Mo sur 500, le relevé ne comptait que PROD ; 51 Mo d'espace vide rendus au journal des migrations, soit 301 Mo ; `db-size-watch` ouvre `base-presque-pleine` à 400 Mo ([`mode-run.md`](./docs/mode-run.md) § 5) |
| 2026-12-29 | **Mieux garder ceux qui arrivent** (la PR qui porte cette ligne), sur commande du propriétaire. Un parent sans enfant relié envoie un message à son enfant et range le lien reçu en un clic, le code tapé à l'inscription n'est plus perdu, l'invitation du test de niveau passe sous la note ; relevé et date de relecture au [journal des décisions](./docs/journal-decisions.md). Les trois gabarits d'e-mail français quittent les listes d'attente (décision du 2026-08-24) |
| 2026-12-28 | **L'inscription par Google ne perd plus le choix « Parent »** (la PR qui porte cette ligne), sur commande du propriétaire. Google ne transmet pas le rôle : le compte naissait toujours « élève », et un parent était renvoyé au choix d'une classe, sans sortie. La question « Je suis… » passe au-dessus du bouton Google et le choix survit à l'aller-retour ; l'assistant d'accueil propose « Je suis parent », ce qui rattrape aussi les comptes déjà créés sans classe à leur prochaine visite. Un élève qui a une classe et un administrateur gardent leur rôle (`declareParentRole`). Aucune migration |
| 2026-12-28 | **Révision du harness des deux dépôts** (la PR qui porte cette ligne et sa jumelle privée), sur commande du propriétaire. La garde des gardes juge un état et nomme la cause (é37 L3) ; les interdits de production sont tenus par un hook sur toutes les voies ; une seule politique pour les deux dépôts ; `STATUS.md` et trois documents voisins perdent plus de la moitié de leur poids à texte identique ; la re-sonde de ce fichier devient le skill `status-resonde` (é37 L4, sauf la routine). Nightly rouge depuis le 2026-12-27 : les tests reconnaissaient une question à son nom accessible, que #1497 a corrigé ; ils la reconnaissent à son identifiant (matrice des parcours verte sur la branche, run 52282137758). Détail : [journal des décisions](./docs/journal-decisions.md) |
| 2026-12-25 | **Mode run déclaré par le propriétaire**, avec les trois réserves de la revue de passage (UptimeRobot, suites de l'incident de sauvegardes, couverture) ; le gel du 2026-12-02 est remplacé par les règles de [`mode-run.md`](./docs/mode-run.md) § 1. Même jour : priorité au programme officiel des 13 niveaux, rien sur les parcours publics pour le moment ([journal](./docs/journal-decisions.md) ; la PR qui porte cette ligne) |
| 2026-12-22 | **Stabilisation — le hors-programme est rangé en section optionnelle** (privé#1128 ; la PR qui porte cette ligne). Maths de 9ᵉ et de 4ᵉ, SVT de 9ᵉ : libellé « اختياري » sur dix chapitres et sur les parties mêlées au programme, rien supprimé ni déplacé, pour garder les tentatives des élèves. Corrections des chapitres 11 à 19 de maths de 9ᵉ publiées. Reste le chapitre 20. Détail : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6, § 7 point 10, § 8 |
| 2026-12-19 | **Stabilisation — vague 2 de justesse, rang 2 : maths de 9ᵉ auditées en entier sauf le chapitre 20 ; le hors-programme ira en section optionnelle** (la PR qui porte cette ligne). Chapitres 01 à 07 (privé#1105, publiés le jour même) et 11 à 19 (privé#1111) ; 08 à 10 l'étaient au sondage. 2 519 questions sur 2 698, aucune clé fausse, 158 défauts corrigés. Décision du propriétaire : le hors-programme n'est pas supprimé, il se range dans une section optionnelle (journal des décisions). Détail : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6, § 7 point 10, § 8 |
| 2026-12-19 | **Stabilisation — vague 2 de justesse, rang 1 : maths de 3ᵉ et de 4ᵉ, arabe de 1ʳᵉ auditées en entier** (la PR qui porte cette ligne). 1 382 questions re-résolues (privé#1095, publié le jour même, `content-drift` refermée, la clé corrigée relue en base) : une clé fausse en maths de 4ᵉ, 103 défauts corrigés ; taux sur l'audit complet 11,9 % / 9,9 % / 9,6 % contre 6,2 / 9,1 / 9,5 au sondage. Onze points de programme attendent le propriétaire (degrés et triangles en 4ᵉ, hectomètre, technique de soustraction, syllabes à la pause). Rang suivant : maths de 9ᵉ, deux sessions. Détail : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 3, § 6, § 7 point 10, § 8 |
| 2026-12-19 | **Stabilisation — reprise après une semaine d'arrêt : ce que le temps a montré, et l'ordre de la vague 2 révisé** (la PR qui porte cette ligne). Constaté : nightly vert chaque nuit du 2026-12-13 au 2026-12-19, #1468 refermée ; 24 runs de sauvegarde verts depuis le 2026-12-12, jamais plus de 15 h 20 d'écart ; push passé le 2026-12-18 (réponse 200) ; aucune erreur d'exécution ; 256 migrations, les mêmes que `main`. Corrigé le jour même : un avis critique sur vite (GHSA-p4f5-76q4-ffq7) rougissait `audit:deps` sur toute PR — vite 8.2.6, une préversion assumée dans un binding wasm32 jamais installé, et un Ko du plafond commun `index-`/`vendor-react-` repartagé (456 = 244 + 212), #1481. Toujours rouge : l'audit de contenu du dépôt privé (jeton révoqué, privé#1084) — geste du propriétaire. L'ordre de la vague 2 de justesse suivait « le Bac d'abord », priorité supprimée le 2026-12-12 : il suit désormais l'usage mesuré sur 30 jours croisé avec le taux de défauts (primaire joué d'abord, puis maths de 9ᵉ) ; le Bac n'a reçu aucune tentative en 30 jours. Détail : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 3, § 6, § 7 point 5, § 8 |
| 2026-12-12 | **Stabilisation — le sondage de justesse est clos et publié ; la vague 5 est close** (la PR qui porte cette ligne). La dernière session de la vague (C2f) a rendu les 15 derniers lots : privé#1038 (corrections) et privé#1054 (constat de publication), publication par `apply-content` (run 48976284202, 28 matières, « Appliquer », « Vérifier en base » et « Journaliser » verts ; ligne `content_releases` du 2026-12-12 13:16 UTC ; la clé corrigée d'éveil scientifique de 2ᵉ relue en production). **Verdict du sondage complet** : 98 lots, 9 935 questions re-résolues à l'aveugle sur 111 matières sources ; six réponses fausses (0,06 %), toutes corrigées et publiées ; 331 constats P1 corrigés sur 359, 24 reportés au propriétaire ; aucune matière rouge, 29 vertes, 82 au-dessus du seuil qui dispense d'un audit complet ; 4,98 % de défauts majeurs sur l'échantillon. Les quatre critères de sortie de l'axe sont remplis ; la suite est la vague 2 (audits complets, le Bac d'abord). Les six sessions de la vague 5 sont closes après constat de leur livrable sur `main`. Reste ouvert, à lire dans le temps : le nightly de la nuit du 12 au 13 (#1468) et l'absence d'issue `sauvegarde-perimee` d'ici au 2026-12-14. Détail : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 6, § 7-C (point 13, neuf) et § 8 |
| 2026-12-12 | **Stabilisation — vague 5 : ce qui est clos, ce qui finit, et ce fichier relu** (la PR qui porte cette ligne ; referme #1471). Six sessions le 2026-12-11 : performance (S2b), langue (S5d, S5e), écrans du visiteur (S4d) — closes, lignes ci-dessous ; garde du push (R1f) et fin du sondage de justesse (C2f) coupées par la limite de cinq heures du compte, saturée à 16:30 puis à 17:43 UTC, et relancées le 2026-12-12 ; R1f est close ce jour (#1472). Constaté ce jour : #1445 refermée par la garde du push elle-même (preuve durable de la passe du 2026-12-11 18:31 UTC, réponse 200) ; les 98 lots du sondage sont audités, deux réponses fausses de plus trouvées en éveil scientifique de 2ᵉ (corrigées sur privé#1038, à publier) ; GitHub Actions bloqué au dépôt privé du 2026-12-11 17:12 UTC à la nuit pour un motif de facturation, sans sauvegarde manquée. Ce fichier : §3 re-constaté (artefacts nommés présents, 256 migrations en production comme sur `main`), §4 jugé par `etudes:check` (39 études), §6.1 et §6.4 re-sondés, leçons L-15 et L-16 (§8). Instantané et liste de ce qui attend le propriétaire : [`base-de-connaissances.md`](./docs/base-de-connaissances.md) § 3 et § 7 |
