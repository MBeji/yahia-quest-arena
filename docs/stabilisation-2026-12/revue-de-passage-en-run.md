# Revue de passage en run — chantier de stabilisation 2026-12

> **Écrite le 2026-12-06 (session R1c)**, `main` à #1427 plus les PR de cette clôture. Commande
> du propriétaire du 2026-12-02 : stabiliser la plateforme (technique, fonctionnel, pédagogique),
> **aucune fonctionnalité neuve**, puis passer officiellement en mode run. Cette revue **ne
> déclare pas** le mode run : elle constate ce qui est tenu, avec sa preuve, et rend un avis. La
> décision appartient au propriétaire ; elle s'inscrit dans `STATUS.md` §1 et au journal §9.
>
> Sources : les rapports d'axe de ce dossier, et au dépôt privé
> `FableEtudes/stabilisation-2026-12/corpus-justesse.md` et `corpus-lisibilite.md`. Les états
> sont **recopiés des rapports sans les arrondir vers le haut** ; un constat de production daté
> du 2026-12-06 (orchestratrice, vers 18:40 UTC) les complète là où il tranche.
>
> **Mise à jour du 2026-12-11 : § 5.** Les tableaux du § 1 restent ceux du 2026-12-06 ; le § 5 dit
> ce qui a changé depuis, critère par critère, à la mise en pause du chantier.

## 1. Critères de sortie, axe par axe

Légende : **tenu** · **partiel** · **non tenu**.

### 1.1 Connexion — [`fiabilite-connexion.md`](./fiabilite-connexion.md)

| Critère                                                               | État        | Preuve                                                                                                                                                                                                                       |
| --------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cause des « Invalid token » reproduite, corrigée, testée              | **tenu**    | #1402 (horloge de l'appareil) ; en prod depuis le 2026-12-05 21:53 UTC : deux lignes « Invalid token » le 05/12 à 22:27 (`clock_skew_s` ≈ 3 447, la dernière rafale attendue du poste décalé), puis vingt heures sans aucune |
| Plus de signature d'erreur client inexpliquée                         | **tenu**    | même mesure : les seules lignes depuis le déploiement sont expliquées par `clock_skew_s`                                                                                                                                     |
| Matrice des parcours d'authentification verte, en CI ou nightly       | **partiel** | 48 tests verts (bureau + mobile × FR + AR) sur service Auth joué, dans le nightly ; palier `authed` réel non lancé ; WebKit absent de l'environnement                                                                        |
| Un navigateur intégré charge le site et se connecte                   | **tenu**    | e2e « navigateur intégré » × 4 agents réels, stockage refusé                                                                                                                                                                 |
| Chaque mode dégradé : message traduit, ni page blanche ni perte       | **tenu**    | Auth 503, réseau coupé, Auth muet 20 s, session révoquée                                                                                                                                                                     |
| Classe de panne du 2026-12-02 fermée par une garde, post-mortem écrit | **tenu**    | `db:check-locks`, `sql-lock-scan.ts`, post-mortem § 5 ; `lock_timeout=10s` sur le rôle `postgres` (#1409, #1419) et sur l'application du contenu (privé#975)                                                                 |

### 1.2 Performance — [`performance.md`](./performance.md)

| Critère                                                             | État                      | Preuve                                                                                                                                     |
| ------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 10 pages les plus vues, FR et AR : LCP/CLS/TBT/TTFB sous les seuils | **tenu**                  | page matière TTFB 853 / 1 523 → 569 / 379 ms, LCP 1 988 / 2 536 → 1 552 / 1 400 ms (FR / AR), #1404 mesuré en prod (#1405)                 |
| INP ≤ 200 ms sur le lecteur d'exercice                              | **non tenu** (non mesuré) | pas de mesure en conditions réelles                                                                                                        |
| RPC du chemin élève : moyenne ≤ 200 ms, p95 ≤ 500 ms, aucune > 1 s  | **partiel**               | chemin élève tenu (p95 ≤ 109 ms) ; rapports parent < 1 s mais p95 523 ms ; `submit_exercise_attempt` jamais mesuré (R-2)                   |
| Tenue à 10× mesurée et écrite ; budgets gardés ; conseiller corrigé | **tenu**                  | § 4.2, § 5, § 6 du rapport ; `perf:budget`                                                                                                 |
| Marge restante                                                      | (constat)                 | chunk `index` ≈ 242,8 kB pour un plafond de 243 ; `/programme` à 41 requêtes pour 41 ; CLS arabe local 0,091 (S2-10, cause non identifiée) |

### 1.3 Parcours et affichage — [`parcours-affichage.md`](./parcours-affichage.md)

| Critère                                                      | État         | Preuve                                                                                                                                                         |
| ------------------------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 100 % des parcours de la matrice, 3 langues × 3 formats      | **non tenu** | matrice partielle (§ 2) : 144 écrans de l'élève avec parcours, le reste par échantillon                                                                        |
| Zéro erreur console / 4xx-5xx / lien mort sur les écrans vus | **tenu**     | après #1399, #1406 ; erreurs runtime Vercel sur 24 h : un seul groupe (`quest.getSubject`), dernier à 01:24 UTC le 06/12, **avant** #1406 (01:45), rien depuis |
| axe-core zéro _serious/critical_ ; zéro débordement à 360 px | **tenu**     | sur les écrans visités                                                                                                                                         |
| Matrice automatisée et verte                                 | **non tenu** | harnais de sonde hors suite ; spec e2e à écrire (§ 7)                                                                                                          |

### 1.4 Langue de l'interface — [`langue-interface.md`](./langue-interface.md)

| Critère                                               | État         | Preuve                                                                                       |
| ----------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| 100 % des chaînes relues, double passe en AR et en FR | **partiel**  | tenu pour les catalogues (2 035 clés par passe) ; hors catalogue : une passe                 |
| Zéro faute connue restante                            | **partiel**  | tenu pour les catalogues FR (#1401), AR (#1408), EN (#1425) ; messages serveur restants      |
| Zéro clé manquante, zéro repli de langue              | **partiel**  | tenu pour les catalogues ; non tenu pour les messages serveur et les pages légales           |
| Zéro chaîne visible écrite en dur                     | **non tenu** | 264 relevées, dont 123 dans les pages légales et ≈ 110 dans les consoles admin               |
| Glossaire versionné et respecté                       | **tenu**     | `glossaire-interface.md`, gardé par `lexicon.test.ts`                                        |
| Vingt écrans relus en capture dans les trois langues  | **non tenu** | 15 écrans publics, aucun écran connecté                                                      |
| Gardes automatiques dans le gate                      | **partiel**  | FR, AR, EN tenus (`typography.test.ts`, `lexicon.test.ts`) ; chaînes en dur : garde à écrire |

### 1.5 Sécurité de la base — [`securite-base.md`](./securite-base.md) (#1429)

| Critère                                                  | État         | Preuve                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chaque signal du conseiller Supabase corrigé ou expliqué | **tenu**     | prod lue le 2026-12-06 18:41 UTC : `anon` n'exécute plus `check_answers` ni `score_quiz` (#1416, #1418, #1419, #1427) ; SD exécutables par `anon` 21 → 16, par `authenticated` 163 → 160, toutes classées ; `search_path` mutables 18 → 0 ; `btree_gist` dans `extensions` |
| Chaque correction prouvée par un test qui échouait avant | **tenu**     | pgTAP ajoutés ou réécrits (§ 3 du rapport) ; cliquets « aucune trigger SD exécutable par un client », « toute fonction de `public` fixe son `search_path` »                                                                                                                |
| Mots de passe compromis refusés                          | **non tenu** | réglage réservé à l'offre Pro et au-delà ; l'organisation est en offre gratuite : limite de l'offre (§ 2 c), pas un oubli                                                                                                                                                  |
| Migrations appliquées sans attente de verrou sans fin    | **tenu**     | `lock_timeout=10s` porté par le rôle `postgres` dans la base ; pré-vol bloquant ; `db-migrate-prod` rouge 4 fois le 06/12 (06:52-07:28, pré-vol non honoré par le pooler), réparé par #1419, vert sur les merges de #1422 et #1427                                         |

### 1.6 Exploitation — [`exploitation-run.md`](./exploitation-run.md), [`../mode-run.md`](../mode-run.md)

| Critère                                                     | État         | Preuve                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zéro PR ou issue sans décision écrite, dans les deux dépôts | **partiel**  | issues de gardes closes ou commentées avec leur cause par cette clôture (§ 3) ; #1396 fermée « remplacée par le prochain lot » ; trois branches mortes non supprimables par une session (§ 2 a)                                                                                                |
| CI : instabilité < 2 % ; gardes vertes et vérifiées         | **partiel**  | instabilité 1,1 % ; gardes vraies (push sur la réponse réelle du cron #1409/#1413, santé base + auth #1402, défi Vercel non concluant #1430) mais **rares** : le planificateur de GitHub saute la plupart des créneaux (uptime 6 runs en 3 jours ; migrations 2-3 runs par jour au lieu de 24) |
| Panne détectée et notifiée en ≤ 10 min, exercice à l'appui  | **non tenu** | dépend d'UptimeRobot (geste du propriétaire, `mode-run.md` § 2.1)                                                                                                                                                                                                                              |
| Sauvegarde restaurée, RPO et RTO écrits                     | **tenu**     | restauration en 13 s le 2026-12-02 ; RTO ≤ 1 h ; RPO 24 h gardé par six créneaux et une garde à 26 h (privé#984, privé#1002) ; plus aucun dump en clair produit par le dépôt public (#1393)                                                                                                    |
| Push : un envoi réel prouvé                                 | **tenu**     | correctif #1400 ; journal Vercel du 2026-12-06 18:31:28 UTC, `"Push cron complete"`, `students: {audience: 36, sent: 1}`, `byTag: {streak-at-risk: 30, first-quest: 6}`, plus d'erreur `setVapidDetails`                                                                                       |
| `mode-run.md` mergé, `STATUS.md` reflète la phase, journal  | **tenu**     | `mode-run.md` ; `STATUS.md` remis à jour par cette clôture (#1428 levée)                                                                                                                                                                                                                       |
| Croissance de la base maîtrisée                             | **tenu**     | purge quotidienne de l'historique de pg_cron (#1422, #1424, #1426), planifiée à 03:23 UTC, premier passage la nuit du 6 au 7 (≈ 151 800 lignes sur 159 325)                                                                                                                                    |

### 1.7 Contenu — lisibilité et justesse (dépôt privé)

| Critère                                                     | État         | Preuve                                                                                                                                             |
| ----------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lisibilité : contrôles déterministes verts au niveau strict | **partiel**  | tenu sauf `overflow:check` et `manuel:check`, non jouables en session cloud                                                                        |
| Lisibilité : zéro résidu de rendu, zéro figure absente      | **tenu**     | balayage des 1 072 chapitres, exceptions nommées ; garde `qa-render-residues` (#1394)                                                              |
| Lisibilité : renvois « la réponse B » à une option mélangée | **tenu**     | 252 explications réécrites dans 36 matières ; renvoi positionnel devenu une erreur du gate (#1420)                                                 |
| Lisibilité : captures à 360 px par matière et par langue    | **non tenu** | quota                                                                                                                                              |
| Justesse : chaque matière a un taux mesuré                  | **non tenu** | 48 lots sur 98 (42 matières sources sur 111), ≈ 4 600 questions re-résolues à l'aveugle ; suspendu jusqu'à la remise à zéro du quota le 2026-12-12 |
| Justesse : zéro clé fausse connue en production             | **tenu**     | une seule réponse fausse sur ≈ 4 600, corrigée et publiée ; 25 explications et 12 faits de cours corrigés                                          |
| Justesse : P1 des chapitres sondés corrigés                 | **partiel**  | 115 sur 125 ; 3 transmis, 7 attendent un arbitrage du propriétaire (trigonométrie de 9ᵉ, six écarts de chapitrage)                                 |

## 2. Ce qui reste

### a) Attend une décision ou un geste du propriétaire

1. ~~Supprimer les 17 dumps en clair encore publics~~ — **supprimés le 2026-12-10 sur ordre du
   propriétaire** (dossier de l'incident au dépôt privé).
2. ~~Révoquer les sessions de production~~ — **faite le 2026-12-10** ; restent les **mots de
   passe** et la **déclaration INPDP**.
3. **UptimeRobot** — la ligne exacte est dans [`mode-run.md`](../mode-run.md) § 2.1 (« Connecte-toi
   à uptimerobot.com… clique « Test Notification » et dis-moi si l'e-mail arrive »). Tant que
   l'e-mail de test n'arrive pas, la détection en ≤ 10 min reste non tenue.
4. **Protection des mots de passe compromis** (Supabase → Authentication → Sign In / Providers →
   Email → « Prevent use of leaked passwords ») : **réservée à l'offre Pro et au-delà**, or
   l'organisation est en offre gratuite. Ce n'est donc pas un simple geste : c'est une
   conséquence de l'offre, qui se tranche avec la taille de l'instance (§ 2 c).
5. **Date d'expiration du domaine `.tn`** à relever et inscrire.
6. **Arbitrages** : trigonométrie de maths 9ᵉ ; déconnexion sur un appareil ou sur tous (F12) ;
   pages légales en arabe et en anglais ; nom arabe de « La Forge » ; mécanisme de pluriel après
   le gel ; six écarts de chapitrage à confronter aux manuels ; taille de l'instance de base ;
   usage supplémentaire du quota.
7. **Trois branches mortes** qu'une session ne peut pas supprimer : `wip/stab-performance`,
   `wip/stab-arabe-interface`, `wip/stab-anglais-interface`.

### b) Reprend à la remise à zéro du quota (2026-12-12)

- Sondage de justesse : les 50 lots restants (vague 1), puis la vague 2 à chiffrer.
- Captures à 360 px du corpus ; `overflow:check` et `manuel:check` à rejouer en CI.
- Langue : messages serveur, garde des chaînes en dur, captures des écrans connectés.
- Parcours : spec e2e de la matrice ; palier `authed` réel de la connexion.
- Performance : `submit_exercise_attempt` (R-2), INP du lecteur, conseiller à J+7 (R-4), cause
  du CLS arabe (S2-10).
- Exploitation : **la garde manquante** « migration mergée mais non appliquée depuis plus de
  2 h » (relevée par l'axe sécurité : aucune ne le dit tant qu'un run n'a pas échoué, et le
  rattrapage planifié ne passe que deux ou trois fois par jour) ; confirmer le premier passage de la purge
  pg_cron (03:23 UTC) et le premier vert de `push-cron-watch` sur un déploiement corrigé.

### c) Accepté en l'état

- **Cadence des gardes** : le planificateur de GitHub n'honore pas les crons de ce dépôt (sonde
  « toutes les 5 min » : quelques runs par jour ; migrations « toutes les heures » : 2 à 3 runs
  par jour). La détection rapide repose sur UptimeRobot, le reste sur le run du merge.
- **Défi de sécurité de Vercel** : des sondes automatiques reçoivent par intermittence un 403
  `x-vercel-mitigated: challenge`. Les visiteurs réels ne sont pas touchés ; `uptime-watch` le
  classe non concluant (#1430) ; la sonde externe peut le rencontrer (`mode-run.md` § 2.1).
- **Rétention des journaux Vercel Hobby** : 1 h d'exécution, 12 h de requêtes. Les gardes lisent
  dans cette fenêtre.
- **Limites de l'offre gratuite de Supabase** : pas de protection des mots de passe compromis,
  aucune sauvegarde côté plateforme (la nôtre est restaurée toutes les 4 h, privé#984), base
  plafonnée à 500 Mo, mise en pause après inactivité. Acceptées tant que le propriétaire ne
  change pas d'offre (arbitrage « taille de l'instance de base », § 2 a-6).
- **pgTAP hors des checks requis du ruleset** — **décidé par cette clôture** : le 2026-12-06,
  l'auto-merge a fusionné trois PR avec la suite rouge (#1416, #1422, #1424, réparées par
  #1426). Le ruleset n'étant pas à portée d'une session, la suite **bloque désormais l'auto-merge**
  des PR qui touchent `supabase/migrations` ou `supabase/tests` côté workflows (#1431 : `auto-pr`
  et `automerge` ne les arment plus, `db-tests.yml` les arme seulement sur une suite verte). Reste
  accepté : le ruleset lui-même ne l'exige pas ; une fusion manuelle passerait outre.
- **Budgets serrés** : chunk `index` et `/programme` à leur plafond ; tout module partagé de plus
  se paie sur chaque page publique.
- **Pages légales et consoles admin** écrites en dur (en attente de l'arbitrage a-6 pour les
  pages légales ; les consoles ne servent qu'à l'administrateur).

## 3. Les gardes à la clôture (2026-12-06)

| Issue                   | Cause                                                                                                                                                                                                                                                                                                                                                                                                | Sort                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| #1421 `nightly-failure` | seul job rouge : « Push — envoi réel prouvé ». À 08:38 le créneau de la veille était hors rétention et aucune preuve d'envoi n'existait : **vrai** (le cron répondait 500 avant #1400). Aucun défaut d'app, aucune spec de langue en cause : E2E publics et connectés, pgTAP, charge verts                                                                                                           | se referme au premier nightly vert, une fois la preuve d'envoi du 06/12 gardée par `push-cron-watch`                 |
| #1414 `push-en-panne`   | passes en 500 servies avant #1400                                                                                                                                                                                                                                                                                                                                                                    | correctif prouvé à 18:31 UTC le 06/12 ; refermée par `push-cron-watch` (créneau 18:00 lu)                            |
| #1411 `garde-rouge`     | `db-migrate-prod` ×4 (pré-vol `lock_timeout` non honoré par le pooler) → #1419 ; garde du push ×2 → #1400 ; `vercel-diagnose` ×2 (sonde temporaire de rétention, échec attendu, mesure faite) ; Auto PR ×1 (course : PR ouverte entre vérification et création) → #1430 ; Migration gate ×1 (branche de la sécurité de la base, migration horodatée à égalité avec `main`, re-horodatée avant merge) | toutes causes fermées ; se referme quand la fenêtre de `guard-watch` est propre                                      |
| #1412 `panne-client`    | appareil `1ccfb990` refusé sur 5 jours en 7 : le poste à l'horloge décalée, cause corrigée par #1402 (plus aucune ligne depuis le 05/12 22:27)                                                                                                                                                                                                                                                       | se referme d'elle-même quand la fenêtre de 7 jours ne compte plus 3 jours d'avant #1402 (au plus tard le 2026-12-12) |
| #1410 `lot-fige`        | #1396 (`no-automerge`) ouvert depuis le 2026-12-04                                                                                                                                                                                                                                                                                                                                                   | #1396 fermée : « remplacée par le prochain lot d'`upgrade-guard` »                                                   |
| #1428 `status-perime`   | `STATUS.md` à #1383                                                                                                                                                                                                                                                                                                                                                                                  | remis à jour par cette clôture                                                                                       |

## 4. Avis

**La plateforme peut être déclarée en mode run, avec réserves.** Les défauts qui touchaient les
élèves sont corrigés et prouvés en production : la connexion (103 « Invalid token », zéro depuis
#1402), les pages lentes (sous les seuils), les erreurs d'exécution (zéro depuis #1406), le push
(premier envoi réel le 06/12), la base (signaux du conseiller fermés, migrations sous plafond de
verrou), le corpus sondé (une seule clé fausse sur ≈ 4 600). Chaque classe de panne vue pendant le
chantier a désormais une garde qui dit vrai.

**Les réserves, dans l'ordre :**

1. **Détection en ≤ 10 min non tenue** tant qu'UptimeRobot n'a pas envoyé son e-mail de test : en
   run, une panne de deux heures peut encore passer inaperçue. C'est la seule réserve qui touche
   l'exploitation au quotidien ; elle se lève par un geste du propriétaire (§ 2 a-3).
2. **Gestes de sécurité du propriétaire** : les mots de passe, la protection des mots de passe
   compromis (dumps publics supprimés et sessions révoquées le 2026-12-10).
3. **Couverture incomplète, assumée** : justesse du corpus sondée à moitié (reprise le
   2026-12-12), matrice des parcours partielle et non automatisée, chaînes en dur et écrans
   connectés non relus en capture.

Les réserves 1 et 2 relèvent du propriétaire et ne demandent pas de code ; la réserve 3 est du
travail de run, planifié en (b), pas un défaut ouvert.

## 5. Mise à jour du 2026-12-11 — ce qui a changé depuis l'écriture

Deux vagues ont suivi la revue (2026-12-10 : R1d, C2d ; 2026-12-11 : R1e, C2e, S4c), puis le
chantier a été **mis en pause le 2026-12-11** sur instruction du propriétaire. `main` à #1444 ;
aucune PR ouverte dans les deux dépôts. Seuls les critères qui ont bougé sont repris.

| Critère (§)                                           | Le 2026-12-06         | Le 2026-12-11                | Preuve                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | --------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Matrice des parcours automatisée et verte (1.3)       | non tenu              | **tenu**                     | #1438 : un élève neuf traverse chaque parcours, jouée chaque nuit ; run 48742878985 vert (33 tests)                                                                                                                                       |
| 100 % des parcours de la matrice (1.3)                | non tenu              | **partiel**                  | 32 parcours disponibles : 15 traversés de bout en bout, 17 vus au niveau de leur page seulement (aucun contenu en base TEST) ; [`parcours-affichage.md`](./parcours-affichage.md) § 8                                                     |
| Écrans relus en capture dans les trois langues (1.4)  | non tenu              | **tenu**                     | 15 écrans visiteurs, puis 16 écrans connectés × 3 langues × 2 formats (96 captures) ; quatre défauts corrigés (#1439, #1441, #1442) ; restent des données monolingues ([`langue-interface.md`](./langue-interface.md) § 6.6)              |
| Gardes vertes et vérifiées (1.6)                      | partiel               | **partiel**                  | les tests nocturnes ne démarraient plus depuis trois nuits et `guard-watch` ne le voyait pas : réparé (#1432) ; garde « migration non appliquée » livrée (#1435) ; cadence du planificateur inchangée                                     |
| Sauvegarde restaurée, RPO et RTO écrits (1.6)         | tenu                  | **tenu, après une rechute**  | 36 h sans sauvegarde du 2026-12-09 au 2026-12-11, sans un run rouge ; réparé par privé#1022 (seuil 12 h, relais dès 10 h, intervalle maximal rejoué : 21,7 h). Reste à constater : le premier créneau planifié et le premier relais réels |
| Push : un envoi réel prouvé (1.6)                     | tenu                  | **à re-prouver**             | dernière preuve gardée : 2026-12-09 04:07 UTC ; #1445 ouverte le 2026-12-11 — créneau hors rétention, non mesurable. Une cadence de garde, pas une panne prouvée                                                                          |
| Zéro PR ou issue sans décision écrite (1.6)           | partiel               | **partiel**                  | recommandations écrites pour #1387, #660, #1002, #937 ([`exploitation-run.md`](./exploitation-run.md), Reprise 7), en attente du propriétaire ; branches mortes relevées (30 au moteur, 68 au privé, dont 37 sûres)                       |
| Justesse : chaque matière a un taux mesuré (1.7)      | non tenu (48 lots)    | **partiel** (83 lots sur 98) | 8 259 questions re-résolues à l'aveugle ; restent 15 lots, 1 676 questions                                                                                                                                                                |
| Justesse : zéro clé fausse connue en production (1.7) | tenu (1 sur ≈ 4 600)  | **tenu** (4 sur 8 259)       | les quatre corrigées et publiées                                                                                                                                                                                                          |
| Justesse : P1 des chapitres sondés corrigés (1.7)     | partiel (115 sur 125) | **partiel** (258 sur 277)    | 4 transmis à l'axe lisibilité, 15 en attente d'un arbitrage du propriétaire                                                                                                                                                               |

**Le § 2 b ne « reprend » plus à une date** : le chantier est en pause. L'ordre de reprise, la
liste unique de ce qui attend le propriétaire et le bilan par axe sont tenus dans
[`base-de-connaissances.md`](../base-de-connaissances.md) (§ 8, § 7, § 4). Trois branches mortes
(§ 2 a-7) sont devenues un relevé complet, au même endroit.

**L'avis du § 4 est inchangé** : déclarable en mode run, avec réserves. La réserve 3 (couverture)
s'est réduite : parcours automatisés, écrans connectés relus, sondage de justesse aux cinq
sixièmes. Les réserves 1 et 2 attendent toujours le propriétaire. Un point s'ajoute au travail de
run : faire mesurer la garde du push quel que soit le planificateur (#1445).
