# Mode run — exploiter Na9ra Nal3ab sans le casser

> **Statut** : rédigé le 2026-12-02 par l'axe R1 du chantier « Stabilisation & passage en mode
> run ». **En vigueur depuis le 2026-12-25**, déclaré par le propriétaire avec les trois réserves de la
> [revue de passage](./stabilisation-2026-12/revue-de-passage-en-run.md) § 4 (inscrit dans
> [`STATUS.md`](../STATUS.md) §1). Il remplace le gel des fonctionnalités du 2026-12-02
> ([journal](./journal-decisions.md)). [`AGENTS.md`](../AGENTS.md) gagne en cas de conflit.
> Chaque chiffre de ce document est **mesuré** (source entre parenthèses) ou marqué _objectif_.

## 1. Ce qu'est le mode run

La plateforme sert des élèves tous les jours. Le travail par défaut n'est plus de construire,
c'est de **garder vrai ce qui existe** : la prod répond, le contenu est juste, les gardes disent
vrai. On peut encore livrer, mais un changement doit d'abord prouver qu'il ne retire rien.

### 1.1 Permis sans arbitrage (la session exécute, la PR suffit)

| Classe                                         | Exemples                                                                      | Condition                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Correctif d'un défaut mesuré**               | bogue signalé ou relevé en prod, erreur d'affichage FR/AR, régression de perf | le défaut est constaté (erreur runtime, signalement, test qui échoue) ; garde jointe |
| **Qualité du contenu**                         | corrigé faux, explication confuse, tashkeel, faute de langue, chapitre audité | procédure `campagne` / `content-audit` du dépôt privé ; publication vérifiée         |
| **Sécurité**                                   | faille, secret exposé, durcissement RLS, dépendance vulnérable                | correctif immédiat ; détail sensible au dépôt privé, jamais dans une PR publique     |
| **Montée patch/mineure**                       | lot `upgrade-guard` du mardi et du vendredi                                   | gate complet + E2E + pgTAP verts (auto-merge du lot)                                 |
| **Garde, sonde, documentation d'exploitation** | nouvelle garde, seuil qui ment, runbook faux                                  | la garde est prouvée sur un cas réel ou simulé                                       |

### 1.2 Exige une décision du propriétaire (écrite au journal avant d'agir)

- Toute **fonctionnalité neuve**, refonte, nouvelle surface, ouverture d'un lot de `STATUS.md`
  §6.3 ou dégel d'une étude.
- Toute **montée majeure** (Node, TypeScript, React, Vite…) : l'issue reste ouverte avec sa
  condition, la PR isolée attend.
- Tout **changement d'offre ou de coût** (Supabase Pro, Vercel Pro, drain de journaux payant).
- Toute **écriture en prod hors chaîne** : révocation de sessions, restauration de données,
  rotation d'un secret. Jamais `supabase db push` ni `db reset` : les interdits d'`AGENTS.md`
  § Execution policy restent absolus.
- La **notification d'un incident de données** (INPDP, utilisateurs).

## 2. Engagements chiffrés

| Engagement                          | Valeur                                                                                                                 | Comment c'est mesuré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Disponibilité**                   | _objectif_ ≥ 99,5 % par mois (≤ 3 h 39 d'indisponibilité)                                                              | historique de `uptime-watch.yml` + issues `prod-down` (début, fin) ; relevé mensuel § 3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Délai de détection**              | _objectif_ ≤ 10 min — **non tenu à ce jour** : il exige la sonde externe (ci-dessous § 2.1)                            | la sonde externe UptimeRobot (toutes les 5 min, e-mail), **à réparer par le propriétaire** ; `uptime-watch.yml` n'est qu'un filet lent (§ 2.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Délai de notification**           | immédiat à la détection                                                                                                | l'issue `prod-down` mentionne le propriétaire : e-mail + push de l'appli GitHub                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Retour arrière du code**          | ≤ 15 min entre l'alerte et la décision ; ~30 s d'exécution Vercel                                                      | `rollback-prod.yml` (gel + promotion du déploiement précédent), [`prod-rollback-runbook.md`](./prod-rollback-runbook.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Perte de données maximale (RPO)** | _objectif_ ≤ 24 h, **26 h garanti visible** ; quelques minutes juste après une migration ou une publication de contenu | sauvegarde au dépôt privé : un créneau planifié sauvegarde si la dernière réussie a ≥ 12 h, et un **relais** dispatche la sauvegarde dès qu'elle a ≥ 10 h depuis trois déclencheurs indépendants (`guard-watch` et `content-drift` privés, et chaque poussée de branche via `auto-pr`, hors planificateur) — rejoué sur 30 jours de créneaux réellement livrés : intervalle maximal 21,7 h (R1e, 2026-12-11 ; avant : seuil 20 h, 36 h sans sauvegarde du 12-09 au 12-11) (+ dump avant chaque migration, chiffré, et avant chaque publication de contenu). Au-delà de 26 h sans sauvegarde réussie : garde rouge et issue `sauvegarde-perimee` (deux crons indépendants). Avant le 2026-12-06, un cron unique : la nuit du 2026-12-03 a sauté (39 h) |
| **Restauration de la base (RTO)**   | ≤ 1 h (projet neuf + migrations + données + bascule des variables)                                                     | mesuré le 2026-12-02 : dump 85 s, restauration du dump de 26 Mo en **13 s** dans un Postgres 17 jetable ; le reste est le runbook [`backup-restore-runbook.md`](./backup-restore-runbook.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Signalement d'un élève**          | trié ≤ 24 h ; contenu faux corrigé et publié ≤ 7 j ; faille ≤ 48 h                                                     | `report-triage.yml` (toutes les 4 h), `report-apply.yml`, `report-close.yml` ; skill `report-triage`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Budgets de performance**          | ceux du gate, sans dérogation                                                                                          | `npm run build:check` (poids des bundles) et `npm run perf:budget` (rendu réel, profil téléphone), checks requis de la CI. Les seuils chiffrés de l'axe S2 du chantier s'inscrivent ici à la revue de passage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### 2.1 Ce que la sonde du dépôt tient, et ce qu'elle ne tient pas

`uptime-watch.yml` exige `/api/health` en 200 avec `checks.database` **et** `checks.auth` à `ok`
(la route rend 503 dès que l'un tombe), l'accueil rendu et une page matière rendue depuis la base.
Ce qu'elle vérifie est juste ; **quand** elle le vérifie ne l'est pas : demandée toutes les 5 min,
elle a tourné **6 fois en 3 jours** (2026-12-03 → 2026-12-05 ; écart médian 8,6 h, maximum 14 h).
Une panne de deux heures peut lui échapper entièrement. Elle reste un filet, et l'exercice du § 4.5
prouve son alerte, pas sa cadence.

**La détection en dix minutes exige la sonde externe.** Geste du propriétaire, mot pour mot :
_« Connecte-toi à uptimerobot.com avec ton compte ; vérifie qu'un moniteur HTTP(s) existe sur
`https://www.na9ranal3ab.tn/api/health` (intervalle 5 min, actif) ; dans My Settings → Alert
Contacts, vérifie que ton e-mail est confirmé et rattaché au moniteur ; clique « Test
Notification » et dis-moi si l'e-mail arrive. »_ Tant que cet e-mail de test n'est pas reçu,
l'engagement « ≤ 10 min » est **non tenu**.

**Le défi de sécurité de Vercel (constaté le 2026-12-06).** Des requêtes répétées depuis un
centre de données reçoivent par intermittence un 403 « Vercel Security Checkpoint »
(`x-vercel-mitigated: challenge`), `/api/health` compris — sans règle de pare-feu personnalisée
ni attaque active. Un visiteur réel passe le défi dans son navigateur et n'est pas touché ; une
sonde automatique peut y voir une panne. `uptime-watch.yml` le classe **non concluant** (réessai,
ni succès ni panne, avertissement dans le résumé du run) et ne devient rouge que sur une vraie
panne (`scripts/ci/uptime-probe.mjs`, testé). **La sonde externe UptimeRobot peut rencontrer le
même défi** : une alerte UptimeRobot en 403 se vérifie d'abord dans un navigateur (le site
s'ouvre-t-il ?) et dans les en-têtes (`x-vercel-mitigated: challenge` = défi, pas panne) avant
d'ouvrir le runbook.

## 3. Le calendrier des routines

Ce qui tourne seul (heures UTC). Une garde rouge ouvre ou nourrit une issue ; **`guard-watch`**
(les deux dépôts, toutes les 6 h) relève tout workflow rouge que personne n'a vu.

| Rythme                                                                      | Quoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Garde / session                                                                                                      |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **« Toutes les 5 min »** (demandé ; mesuré : quelques runs par jour, § 2.1) | la prod répond-elle de bout en bout (santé base **et** auth, accueil rendu, page matière rendue depuis la base) ?                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `uptime-watch.yml` → issue `prod-down`                                                                               |
| **« Toutes les heures »** (demandé ; mesuré : 2 à 3 runs par jour)          | la prod est-elle à jour des migrations de `main` ? `migration-lag-watch` (toutes les 2 h demandé, et après chaque run de `db-migrate-prod`) compare les ENSEMBLES de versions et ouvre `migration-non-appliquee` au-delà de 2 h — une migration anti-datée échappe à la réconciliation. (réconciliation, sans effet si à jour). Le planificateur saute la plupart des créneaux (2026-12-05 : 07:31, 17:06, 23:12) : seul le run du merge applique tout de suite. **Aucune garde ne signale une migration mergée restée non appliquée tant qu'un run n'a pas échoué** | `db-migrate-prod.yml` (planifié)                                                                                     |
| **Toutes les 3-6 h**                                                        | un gel oublié ; un workflow rouge ; un lot de dépendances figé > 24 h ; la boîte noire client (refus d'auth à horloge juste, refus chroniques, saturation du plafond, soumissions perdues) ; les signalements                                                                                                                                                                                                                                                                                                                                                        | `freeze-watch`, `guard-watch`, `client-errors-watch`, `report-triage`                                                |
| **Toutes les 4 h** (saute sous 12 h) + relais ≥ 10 h                        | sauvegarde prod **restaurée** dans une base jetable (invariants vérifiés) ; garde rouge au-delà de 26 h sans sauvegarde réussie                                                                                                                                                                                                                                                                                                                                                                                                                                      | `db-backup.yml` du **dépôt privé** (+ `guard-watch` privé) → issue `sauvegarde-perimee`                              |
| **Chaque nuit**                                                             | le cron d'envoi des push a-t-il répondu **200** ? (enregistrements de requêtes Vercel, lisibles 12 h) — six créneaux de 19:13 à 05:13 et le nightly                                                                                                                                                                                                                                                                                                                                                                                                                  | `push-cron-watch.yml` → issue `push-en-panne`                                                                        |
|                                                                             | tests de bout en bout + envoi push **réel** prouvé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `nightly.yml`, 01:00                                                                                                 |
|                                                                             | montées patch/mineures (mardi, vendredi), balayage de non-régression (lundi, jeudi)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `upgrade-guard.yml`, `regression-guard.yml`                                                                          |
| **Chaque jour**                                                             | PAT d'automatisation proche de l'expiration ; `STATUS.md` décroché de `main` ; contenu en base ≠ `main`                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `pat-expiry-watch`, `status-freshness-watch`, `content-drift` (privé)                                                |
| **Chaque semaine**                                                          | tag de point de reprise (lundi) ; CodeQL ; relevés d'engagement et du pilote IA ; audit de contenu (mercredi, samedi) ; santé des vidéos et des manuels                                                                                                                                                                                                                                                                                                                                                                                                              | `checkpoint-tag`, `codeql`, `engagement-report`, `ai-pilot-report`, `content-audit`, `video-health`, `manuel-health` |
| **Chaque mois** (session)                                                   | relevé run : disponibilité du mois (issues `prod-down`), erreurs runtime Vercel (`get_runtime_errors` du projet `prj_wxeRqEsB2l8tZdcb3WkTlG0p9nYV`), advisors Supabase, taille de la base, échéances du § 6                                                                                                                                                                                                                                                                                                                                                          | session planifiée ou manuelle ; ses constats vont à `STATUS.md` §6.4                                                 |

## 4. Incident : détecter → geler → revenir en arrière → post-mortem

### 4.1 Détecter

Les signaux, dans l'ordre où ils arrivent : une issue `prod-down` (la sonde), une issue
`garde-rouge`, `client-errors` ou `bug_reports`, un message d'un utilisateur. **On vérifie
l'état avant d'agir** : `curl -sL https://www.na9ranal3ab.tn/api/health` (et `-A` navigateur
pour une page HTML), puis le run de la sonde. Une seule couche en panne (par exemple la page
matière sans chapitres alors que la santé est verte) reste un incident.

### 4.2 Geler

`gh workflow run rollback-prod.yml -f mode=freeze-only -f reason="…"` si la cause n'est pas un
déploiement, `-f mode=rollback` si c'en est un. Le gel (`MERGE_FREEZE=1`) passe **avant** le
diagnostic : tant que `main` ≠ prod, lui seul empêche la panne de revenir. Une publication de
contenu en cours (`apply-content.yml`, privé) s'annule depuis l'onglet Actions.

### 4.3 Revenir en arrière

Selon la couche : code → rollback Vercel puis revert (sans `-m 1`, le dépôt fait des squash) ;
base → [`backup-restore-runbook.md`](./backup-restore-runbook.md) (le dump d'avant-migration est
chiffré, la commande de déchiffrement y figure) ; contenu → republier la version précédente du
sujet. Puis vérifier **à la main** ce que les sondes ne voient pas : un exercice soumis.

### 4.4 Post-mortem (dans les 48 h, issue ou PR du dépôt concerné)

Le détail technique d'un incident de **données** va au dépôt privé, jamais dans le dépôt public.

```markdown
## Post-mortem — <titre> (<AAAA-MM-JJ>)

- **Impact** : qui, quoi, combien (requêtes en erreur, élèves touchés, données perdues : oui/non)
- **Chronologie (UTC)** : début · détection (par quoi) · gel · retour arrière · fin
- **Durées** : détection = … min · rétablissement = … min
- **Cause racine** : le mécanisme, pas le symptôme (« un verrou ACCESS EXCLUSIVE tenu pendant
  tout un sujet », pas « la base était lente »)
- **Pourquoi rien ne l'a arrêté avant la prod** : quelle garde manquait, ou laquelle a menti
- **Correctif** : PR
- **Garde qui l'empêche de revenir** : PR + preuve (test, exercice)
- **Ce que la détection aurait dû faire mieux**
```

Le post-mortem se clôt par une ligne au [journal](./journal-decisions.md) si une règle change, et
par une ligne dans [`STATUS.md`](../STATUS.md) §8 si la leçon vaut pour tous.

### 4.5 Prouver la détection (à refaire chaque trimestre)

`gh workflow run uptime-watch.yml -f base_url=https://httpbin.org/status/503 -f rounds=2` : la
cible simulée échoue, une issue `[EXERCICE]` labellisée `exercice-sonde` s'ouvre en mentionnant
le propriétaire. On vérifie que **la notification est arrivée** (e-mail ou push), puis on ferme
l'issue. Jamais d'exercice par une panne provoquée en prod.

### 4.6 Un réglage persistant de la prod : le plafond de verrou du rôle de migration

**Le rôle de connexion des migrations (`postgres`) porte un `lock_timeout` de 10 s par défaut
dans la base.** Toute opération lancée sous ce rôle (migrations, application du contenu, tâches
pg_cron, requête depuis la console SQL) qui attend un verrou plus de 10 s **échoue**. C'est
voulu : elle échoue vite au lieu de mettre l'API en file derrière elle (panne du 2026-12-02).
L'API n'est pas concernée (`authenticator`), et `pg_dump` pose lui-même `lock_timeout = 0`.
Posé et revérifié à chaque run par `db-migrate-prod.yml` (étape « Plafond de verrou — défaut du
rôle de migration », puis pré-vol bloquant).

```sql
-- le lire
select r.rolname, d.datname, s.setconfig
  from pg_db_role_setting s
  join pg_roles r on r.oid = s.setrole
  left join pg_database d on d.oid = s.setdatabase
 where r.rolname = 'postgres';
-- une opération ponctuelle qui doit attendre plus longtemps : dans SA session seulement
set lock_timeout = '60s';
-- le retirer (décision écrite au journal ; le prochain run de db-migrate-prod le repose)
alter role postgres in database postgres reset lock_timeout;
```

## 5. Capacité et quotas (relevé du 2026-12-02, offres gratuites)

| Ressource                        | Limite (offre)                                                                        | Usage mesuré                                                                                                   | Marge     | Surveillé par                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------- |
| Base Supabase prod               | 500 Mo (Free)                                                                         | 240 Mo le 2026-12-27 (178 le 2026-12-19), dont 39 Mo hors métier (`schema_migrations`, `cron.job_run_details`) | 52 %      | relevé mensuel (§ 3) — aucune garde automatique                   |
| Connexions Postgres              | 60                                                                                    | 16 (1 active)                                                                                                  | 73 %      | —                                                                 |
| Stockage de fichiers             | 1 Go (Free)                                                                           | 103 Mo                                                                                                         | ~90 %     | —                                                                 |
| Utilisateurs actifs mensuels     | 50 000 (Free)                                                                         | 104 comptes                                                                                                    | ~100 %    | —                                                                 |
| Projets Supabase actifs gratuits | 2                                                                                     | 2 (prod + TEST)                                                                                                | 0         | —                                                                 |
| Pause pour inactivité (Free)     | après 7 j de faible activité, mail d'avertissement                                    | active ; la sonde et les crons maintiennent du trafic                                                          | —         | mails Supabase au propriétaire                                    |
| Sauvegarde gérée par Supabase    | **aucune** (Free)                                                                     | nos dumps sont les seules sauvegardes                                                                          | —         | `db-backup.yml` (privé), drill chaque nuit                        |
| Vercel                           | Hobby : usage **non commercial**, 1 cron/jour, journaux d'exécution ~1 h, aucun drain | cron `/api/cron/notify` 18:00 (part vers 18:31)                                                                | —         | erreurs runtime : relevé mensuel                                  |
| Actions, dépôt public            | minutes gratuites illimitées                                                          | —                                                                                                              | —         | —                                                                 |
| Actions, dépôt privé             | quota de minutes et de stockage d'artefacts de l'offre GitHub                         | ~780 Mo d'artefacts (dumps d'avant-publication, 14 j) + sauvegardes ≈ 28 Mo × 1,85/jour × 7 j ≈ 360 Mo (R1e)   | à relever | un envoi d'artefact refusé rend `db-backup` rouge → `guard-watch` |

**Ce qui fait basculer vers une offre payante** (décision du propriétaire) : la base au-delà
de 400 Mo ; un premier revenu (Vercel Hobby exclut l'usage commercial ; le dégel de l'étude 01
l'impose) ; un RPO inférieur à 24 h exigé (sauvegardes gérées et PITR de Supabase Pro) ; le
besoin de garder les journaux d'exécution plus d'une heure (drain ou Vercel Pro).

## 6. Échéances que le propriétaire renouvelle lui-même

| Échéance                                | Date                             | Action                                                                                                                                                                  |
| --------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Domaine `na9ranal3ab.tn`**            | **inconnue**, à relever          | lire la date sur `whois.ati.tn` ou chez le registrar (DNS `tunet.tn`) et l'inscrire ici ; renouveler un mois avant. Expiré, il emporte le site et le renouvellement TLS |
| Certificats TLS (`www`, apex)           | 2027-01-23 / 2027-01-25          | aucune : renouvellement automatique par Vercel                                                                                                                          |
| `GH_AUTOMATION_PAT`                     | voir l'issue #1002               | régénérer avant l'échéance ; `pat-expiry-watch.yml` prévient chaque jour                                                                                                |
| `CLAUDE_CODE_OAUTH_TOKEN` (deux dépôts) | voir l'issue #1002               | le régénérer quand `content-audit`, `upgrade-guard` ou `regression-guard` le disent invalide                                                                            |
| Clés Supabase « legacy » (`anon` JWT)   | dépréciation annoncée, sans date | passer aux clés `sb_publishable_` / `sb_secret_` quand Supabase date la fin (variables Vercel + recompilation)                                                          |
| Mot de passe de la base prod            | aucune expiration                | une rotation rend les dumps chiffrés d'avant-migration illisibles sans l'ancienne URL : la garder 14 jours                                                              |

**Référence** : le projet Vercel de la prod est **`prj_wxeRqEsB2l8tZdcb3WkTlG0p9nYV`**
(« na9ranal3ab », équipe `team_hqiecegxvkuUTjX8YcYkOckV`). `prj_V37h4BYemOBd3YqUpaZz4oDN0ZP9`
(« yahia-quest-arena-deploy ») est un projet abandonné depuis le 2026-06-01 : n'y lire aucun chiffre.
Supabase : prod `fasrenmmrkqjoobrztbp` (eu-north-1), TEST `pqegdnwdtbjtplcthxyp`.
