# Base de connaissances — la porte d'entrée du projet

> **Consolidée le 2026-12-11** sur commande du propriétaire (« une base de connaissances pour le
> projet qui va servir comme référence pour la suite »), à la mise en pause du chantier de
> stabilisation. `main` à #1444 au moteur, à privé#1027 au dépôt de contenu. Complétée le même
> jour sur remarque du propriétaire : le dossier marketing (§ 2.6) et les documents restés sans
> renvoi (§ 9, contrôle de complétude).
>
> **Ce fichier ne remplace aucun autre.** [`AGENTS.md`](../AGENTS.md) reste la règle (il gagne en
> cas de désaccord) et [`STATUS.md`](../STATUS.md) reste l'état vivant et la feuille de route.
> Celui-ci est la **carte** : en une lecture, ce qu'est le projet, où se trouve chaque savoir, où
> en est le projet à la date ci-dessus, ce que le chantier de stabilisation a appris, et **la
> liste unique de ce qui attend le propriétaire**. Tout chiffre y est **daté** : il se re-constate
> avant d'être cru (`STATUS.md` §6.0, règle 3). Rien n'y est recopié qui a déjà un fichier : une
> ligne dit l'essentiel et renvoie.

## 1. Le projet en une page

|                        |                                                                                                                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Produit**            | **Na9ra Nal3ab** — académie d'apprentissage gamifiée : l'élève fait des « quêtes » (exercices), gagne XP et pièces, débloque des badges, affronte un « donjon » chronométré. Programme scolaire tunisien (du primaire au Bac) et pistes libres. Trilingue FR/EN/AR                       |
| **Modèle**             | Bêta publique **100 % gratuite** depuis le 2026-06-21, contenu praticable sans compte. La machinerie payante existe, dormante. Aucun écran ne dit « premium », « abonnement » ou « payant »                                                                                              |
| **Dépôts**             | `yahia-quest-arena` — le **moteur**, public (application, pipeline de contenu, documentation technique) · `MBeji/yahia-quest-content` — **privé** (corpus, compétences de génération, études, go-live, campagne marketing). Le corpus ne revient jamais au moteur (`npm run leak:check`) |
| **Production**         | `https://www.na9ranal3ab.tn` — application sur Vercel, base et authentification sur Supabase, CI et gardes sur GitHub Actions. Offres gratuites partout : leurs limites sont dans [`mode-run.md`](./mode-run.md) § 5                                                                     |
| **Deux bases**         | la **prod** et une base **TEST** réservée aux tests de bout en bout. Leurs identifiants : [`scripts/shared/prod-targets.mjs`](../scripts/shared/prod-targets.mjs) et [`docs/agents/README.md`](./agents/README.md). Ne jamais les confondre                                              |
| **Qui fait quoi**      | Le propriétaire donne le besoin, les priorités et les arbitrages. Une session exécute de bout en bout, jusqu'à la production constatée ([`zero-intervention.md`](./agents/zero-intervention.md))                                                                                         |
| **Phase (2026-12-11)** | **Stabilisation** depuis le 2026-12-02 : aucune fonctionnalité neuve. Chantier mis en pause le 2026-12-11, **repris le même jour** (vague 5 en cours). Le mode run n'est **pas encore déclaré** : la décision revient au propriétaire (§ 7, F)                                           |

**Deux chaînes de livraison, à ne pas confondre.**

1. **Le code (ce dépôt).** Branche → `git push` (le hook joue `npm run verify`) → `auto-pr` ouvre
   la PR, auto-merge armé → checks requis verts → fusion sur `main` → Vercel déploie **et**
   `db-migrate-prod.yml` applique les migrations. Fusionner, c'est mettre en production. Détail :
   [`passation.md`](./passation.md), [`ci-cd-and-branch-protection.md`](./ci-cd-and-branch-protection.md).
2. **Le contenu (dépôt privé).** PR → `content-ci` (sept étages) → fusion automatique → **puis
   publication explicite** par `apply-content.yml` (`subjects` toujours renseigné). Fusionner ne
   publie **pas** : un lot est fini quand il est constaté en production (`CLAUDE.md` du dépôt
   privé, « Chaîne PR → merge → prod »).

## 2. Où trouver quoi

### 2.1 Règles, état, décisions

| Question                                                  | Document                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Quelle est la règle ? Que veut dire « fini » ?            | [`AGENTS.md`](../AGENTS.md) (conventions, Definition of Done, interdits). Pour le corpus : [`CLAUDE.md`](https://github.com/MBeji/yahia-quest-content/blob/main/CLAUDE.md) du dépôt privé                                                                                                                                |
| Où en est-on ? Que reste-t-il, dans quel ordre ?          | [`STATUS.md`](../STATUS.md) : § 1 phase, § 3 fonctionnalités, § 4 études, § 6 feuille de route, § 9 journal                                                                                                                                                                                                              |
| Pourquoi a-t-on décidé cela ?                             | [`journal-decisions.md`](./journal-decisions.md) (daté, on n'y réécrit rien) ; `STATUS.md` § 2                                                                                                                                                                                                                           |
| Qu'a-t-on appris à nos dépens ?                           | `STATUS.md` § 8 (leçons de méthode) ; [`pieges-du-code.md`](./agents/pieges-du-code.md) ; [`gardes.md`](./agents/gardes.md)                                                                                                                                                                                              |
| Qu'attend-on du propriétaire ?                            | **§ 7 de ce fichier** (liste unique), tenue avec `STATUS.md` § 6.2                                                                                                                                                                                                                                                       |
| Que peut faire une session sans demander ?                | [`zero-intervention.md`](./agents/zero-intervention.md) ; [`harness/policy.json`](../harness/policy.json) ; en run : [`mode-run.md`](./mode-run.md) § 1                                                                                                                                                                  |
| Comment travailler à plusieurs sessions ?                 | [`collaboration.md`](./agents/collaboration.md) ; pour conduire un chantier à plusieurs sessions : [`orchestration-de-chantier.md`](./agents/orchestration-de-chantier.md)                                                                                                                                               |
| Quelle profondeur viser avant d'ouvrir un nouveau sujet ? | [`doctrine-verticale.md`](./doctrine-verticale.md) (profondeur avant largeur)                                                                                                                                                                                                                                            |
| Sur quel poste, avec quels outils ?                       | [`poste-windows.md`](./agents/poste-windows.md) (pièges vérifiés) ; [`FableEtudes/POSTE-DE-TRAVAIL.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/POSTE-DE-TRAVAIL.md) (privé : ce qu'il faut faire installer) ; tout depuis le cloud : [`etude-cloud-first.md`](./agents/etude-cloud-first.md) |
| Sous quelle licence ?                                     | [`LICENSE.md`](../LICENSE.md) (code du moteur) ; [`LICENSE-CONTENT.md`](../LICENSE-CONTENT.md) (contenu, compétences pédagogiques, études : tous droits réservés)                                                                                                                                                        |

### 2.2 Architecture et code

| Sujet                                             | Document                                                                                                                                                                                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pile, structure, modèle de données, déploiement   | [`ARCHITECTURE.md`](../ARCHITECTURE.md)                                                                                                                                                                                                                                      |
| Ce que l'élève a gagné (étoiles, sceaux)          | [`etoiles-et-sceaux.md`](./etoiles-et-sceaux.md)                                                                                                                                                                                                                             |
| Lycée (sections, filières)                        | [`lycee-architecture.md`](./lycee-architecture.md)                                                                                                                                                                                                                           |
| Types de questions                                | [`guide-types-questions-natifs.md`](./guide-types-questions-natifs.md), [`interactive-question-types.md`](./interactive-question-types.md)                                                                                                                                   |
| Guides fonctionnels                               | [`guide-duels-et-ligues.md`](./guide-duels-et-ligues.md), [`guide-rappel-actif.md`](./guide-rappel-actif.md), [`suivi-parental-quotidien.md`](./suivi-parental-quotidien.md), [`bilan-et-programme.md`](./bilan-et-programme.md), [`garde-exercice.md`](./garde-exercice.md) |
| Écrans, couleurs, ton des textes                  | [`design-surfaces.md`](./design-surfaces.md), [`content-voice-and-composition.md`](./content-voice-and-composition.md)                                                                                                                                                       |
| Vocabulaire de l'interface dans les trois langues | [`glossaire-interface.md`](./stabilisation-2026-12/glossaire-interface.md) (gardé par un test)                                                                                                                                                                               |
| Sécurité du rendu, journalisation, variables      | [`xss-rendering-policy.md`](./xss-rendering-policy.md), [`logging-standard.md`](./logging-standard.md), [`environment-variables.md`](./environment-variables.md)                                                                                                             |
| Migrations et tests de base en local              | [`pgtap-en-local.md`](./agents/pgtap-en-local.md)                                                                                                                                                                                                                            |
| Dépendances, montées de version                   | [`dependency-maintenance.md`](./dependency-maintenance.md)                                                                                                                                                                                                                   |
| Dette de code encore ouverte                      | [`dette-technique.md`](./dette-technique.md) ; pour la performance : [`performance-audit.md`](./performance-audit.md)                                                                                                                                                        |
| Tests de bout en bout                             | [`e2e/README.md`](../e2e/README.md)                                                                                                                                                                                                                                          |
| Où un agent est dépensé, où le code décide seul   | [`etude-ia-vs-deterministe.md`](./agents/etude-ia-vs-deterministe.md) (étude close, six lots livrés)                                                                                                                                                                         |
| Compétences techniques des agents                 | [`.claude/skills/`](../.claude/skills/) : `verify`, `code-review`, `report-triage`, `regression-guard`, `upgrade-guard` (miroir généré dans `.agents/skills/`)                                                                                                               |

### 2.3 Exploitation

| Sujet                                                     | Document                                                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ce qu'est le mode run, engagements, routines, incident    | [`mode-run.md`](./mode-run.md)                                                                                                                   |
| Panne : geler, revenir en arrière                         | [`prod-rollback-runbook.md`](./prod-rollback-runbook.md)                                                                                         |
| Sauvegarde et restauration de la base                     | [`backup-restore-runbook.md`](./backup-restore-runbook.md) ; bascule complète : [`baseline-snapshot-runbook.md`](./baseline-snapshot-runbook.md) |
| Les gardes automatiques : contrat, pièges, cadence réelle | [`gardes.md`](./agents/gardes.md) ; lecture d'une alerte : § 5 de ce fichier                                                                     |
| De la branche à la production, clôture de session         | [`passation.md`](./passation.md) (§ 7 : liste de clôture)                                                                                        |
| Points de reprise, tags                                   | [`release-tagging-policy.md`](./release-tagging-policy.md)                                                                                       |
| Données personnelles (INPDP)                              | [`inventaire-traitements-inpdp.md`](./inventaire-traitements-inpdp.md)                                                                           |
| Signaler une faille                                       | [`SECURITY.md`](../SECURITY.md)                                                                                                                  |

### 2.4 Contenu pédagogique

| Sujet                                                  | Document                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le moteur de contenu (compilation, gates, formats)     | [`content-generation-pipeline.md`](./content-generation-pipeline.md)                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Générer du contenu — la procédure unique**           | compétence [`campagne`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/campagne/SKILL.md) du dépôt privé (depuis le 2026-11-03) : choix du couple par le propriétaire, lecture des sources, écriture chapitre par chapitre, audit, livraison, **publication**. Côté moteur, ce qu'une session doit savoir avant : [`campagnes-contenu.md`](./agents/campagnes-contenu.md)                                                                                                          |
| Les 43 compétences pédagogiques                        | [`.claude/skills/`](https://github.com/MBeji/yahia-quest-content/tree/main/.claude/skills) du dépôt privé : `campagne` (la procédure), 14 `content-*` (dont [`content-ingest`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/content-ingest/SKILL.md) : règles de fidélité ; `content-audit` ; `content-engine` : socle commun), `curriculum-architect`, 27 `prof-*` (un professeur par matière et par cycle). Elles se chargent quand la session est ouverte dans le dépôt privé |
| Quel couple niveau × matière traiter, et dans l'ordre  | [`FableEtudes/PILOTAGE.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/PILOTAGE.md) (privé) — priorité fixée le 2026-11-03 : le Bac, matières principales d'abord                                                                                                                                                                                                                                                                                                                 |
| Règles de fidélité aux manuels, sources admises        | [`CLAUDE.md`](https://github.com/MBeji/yahia-quest-content/blob/main/CLAUDE.md) du dépôt privé (« Corpus officiel »), compétence [`content-ingest`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/content-ingest/SKILL.md)                                                                                                                                                                                                                                                        |
| Études et conception                                   | [`FableEtudes/README.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/README.md) (privé, index des études ; livrées : `EtudeRealisé/` ; gabarit : `_TEMPLATE.md`) ; instantané public : `STATUS.md` § 4                                                                                                                                                                                                                                                                            |
| Prendre une étude et l'exécuter, réserver ses fichiers | [`FableEtudes/CONTRIBUER.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/CONTRIBUER.md) (privé)                                                                                                                                                                                                                                                                                                                                                                                   |
| Journaux de campagne par couple, annexe de méthode     | `FableEtudes/_campagne-*/` (privé) ; [`FableEtudes/METHODE-GENERATION-CONTENU.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/METHODE-GENERATION-CONTENU.md) (annexe : la procédure est la compétence `campagne`)                                                                                                                                                                                                                                                                 |
| Programme go-live                                      | [`FableEtudes/go-live/`](https://github.com/MBeji/yahia-quest-content/tree/main/FableEtudes/go-live) (privé) ; `STATUS.md` § 5                                                                                                                                                                                                                                                                                                                                                                            |
| Justesse et lisibilité du corpus, mesurées             | [`FableEtudes/stabilisation-2026-12/corpus-justesse.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/stabilisation-2026-12/corpus-justesse.md) et `corpus-lisibilite.md` (privé) ; synthèse : § 6 ci-dessous                                                                                                                                                                                                                                                                       |

### 2.5 Rapports du chantier de stabilisation (2026-12)

Dossier [`stabilisation-2026-12/`](./stabilisation-2026-12/). Chaque rapport porte sa méthode, ses
mesures, ses critères de sortie et une section **« Reprise »** écrite pour une session qui n'a
rien lu.

| Axe                         | Rapport                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Synthèse et avis            | [`revue-de-passage-en-run.md`](./stabilisation-2026-12/revue-de-passage-en-run.md)                                                               |
| Connexion                   | [`fiabilite-connexion.md`](./stabilisation-2026-12/fiabilite-connexion.md) (dont le post-mortem de la panne du 2026-12-02)                       |
| Performance                 | [`performance.md`](./stabilisation-2026-12/performance.md)                                                                                       |
| Sécurité de la base         | [`securite-base.md`](./stabilisation-2026-12/securite-base.md)                                                                                   |
| Parcours et affichage       | [`parcours-affichage.md`](./stabilisation-2026-12/parcours-affichage.md)                                                                         |
| Langue de l'interface       | [`langue-interface.md`](./stabilisation-2026-12/langue-interface.md), [`glossaire-interface.md`](./stabilisation-2026-12/glossaire-interface.md) |
| Exploitation                | [`exploitation-run.md`](./stabilisation-2026-12/exploitation-run.md)                                                                             |
| Corpus, incident de données | dépôt privé, [`FableEtudes/stabilisation-2026-12/`](https://github.com/MBeji/yahia-quest-content/tree/main/FableEtudes/stabilisation-2026-12)    |

Les audits datés plus anciens (`audit-global-2026-09-12.md`, `audit-securite-2026-11-12.md`,
`audit-navigation-2026-11-21.md`, `audit-premiere-visite-2026-11-12.md`, [`archive/`](./archive/README.md))
sont de l'historique, jamais un reste-à-faire. De même, au privé, [`FableEtudes/REVUE-2026-07-dix-features.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/REVUE-2026-07-dix-features.md)
(revue d'avant la gratuité de phase).

### 2.6 Faire connaître la plateforme (marketing)

Dossier [`na9ra-marketing/`](https://github.com/MBeji/yahia-quest-content/tree/main/na9ra-marketing)
du dépôt **privé** (depuis le 2026-11-30, privé#941) : le harnais de campagne qui fait connaître la
plateforme aux parents sur Facebook et Instagram. Il reste privé à dessein — il décrit la tactique
de la Page et porte ses identifiants : rien n'en est recopié ici.

| Sujet                                                          | Document (dépôt privé)                                                                                                                                       |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ce que c'est, comment lancer une session, garde-fous           | [`na9ra-marketing/README.md`](https://github.com/MBeji/yahia-quest-content/blob/main/na9ra-marketing/README.md)                                              |
| Point d'entrée : modes, règles communes, cibles, mesure        | compétence [`na9ra-campagne`](https://github.com/MBeji/yahia-quest-content/blob/main/na9ra-marketing/.claude/skills/na9ra-campagne/SKILL.md)                 |
| Répondre aux demandes des parents dans les groupes             | compétence [`na9ra-tournee-groupes`](https://github.com/MBeji/yahia-quest-content/blob/main/na9ra-marketing/.claude/skills/na9ra-tournee-groupes/SKILL.md)   |
| Publications, calendrier, messagerie de la Page, mise en avant | compétence [`na9ra-contenu-et-boost`](https://github.com/MBeji/yahia-quest-content/blob/main/na9ra-marketing/.claude/skills/na9ra-contenu-et-boost/SKILL.md) |

À savoir avant d'y toucher : ses trois compétences vivent dans `na9ra-marketing/.claude/skills/` et
ne se chargent que si la session est **ouverte dans ce dossier**, sur le poste du propriétaire
(navigateur connecté à la Page) — une session cloud ne peut pas la conduire. Deux garde-fous
tiennent tout : rien ne paraît au nom de la Page sans un brouillon validé par le propriétaire, et
aucune dépense sans un montant donné par lui. Ce qu'une campagne apprend de durable se consigne
dans la compétence concernée, pas ailleurs.

## 3. État de référence au 2026-12-11

| Fait                        | Valeur                                                                                                                                     | Constaté par                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `main` du moteur            | #1444 (`5db0046`), déployé                                                                                                                 | `git`, déploiements GitHub          |
| `main` du dépôt de contenu  | privé#1027 (`52a4580`), publié (aucune issue `content-drift`)                                                                              | `git`, runs `apply-content`         |
| Catalogue en production     | 36 parcours, dont 32 disponibles et 4 annoncés, aucun payant · 136 matières · 1 306 chapitres · 7 614 exercices · 47 036 questions         | lecture SQL de la prod, 12:59 UTC   |
| Comptes                     | 117 profils                                                                                                                                | même lecture                        |
| Base                        | 191 Mo sur 500 (plafond de l'offre gratuite) ; 251 migrations appliquées, les mêmes que `main`                                             | même lecture, `migration-lag-watch` |
| Erreurs d'exécution en prod | aucune sur 48 h                                                                                                                            | erreurs d'exécution Vercel          |
| PR ouvertes                 | aucune, dans les deux dépôts                                                                                                               | API GitHub                          |
| Issues ouvertes au moteur   | #1445 (garde du push, § 8-2) ; #1387, #660 (montées majeures) ; #1002, #937 (décisions, § 7) ; #1087, #962 (relevés vivants)               | API GitHub                          |
| Issues ouvertes au privé    | 13 constats `content-audit` (privé#989 à privé#1001), privé#979 (reliquats de vocalisation), privé#1023 (garde, se referme seule sous 8 h) | API GitHub                          |
| Sondage de justesse         | 83 lots sur 98 rendus, 8 259 questions re-résolues à l'aveugle (§ 6)                                                                       | rapport privé                       |

## 4. Le chantier de stabilisation (2026-12-02 → 2026-12-11)

**Commande du propriétaire, 2026-12-02** : stabiliser la plateforme sur les plans technique,
fonctionnel et pédagogique, sans aucune fonctionnalité neuve, puis passer officiellement en mode
run. **Méthode** : une session orchestratrice qui n'écrit pas de code, huit axes avec chacun ses
critères de sortie mesurables, et 21 sessions bornées en quatre vagues (2026-12-02, 12-06, 12-10,
12-11). La façon de conduire un tel chantier est devenue un playbook :
[`orchestration-de-chantier.md`](./agents/orchestration-de-chantier.md).

### 4.1 Par axe : le défaut mesuré, le correctif, la garde, le reste

| Axe                       | Ce qui était cassé, mesuré                                                                                                                                                                           | Corrigé par                                                                                                                  | La garde qui l'empêche de revenir                                                                             | Reste                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Connexion**             | 103 refus « Invalid token » : l'horloge de l'appareil. Panne du 2026-12-02 (11 min) : la publication du contenu verrouillait une table                                                               | #1402 ; #1389, plafond de verrou #1409, #1419, privé#975                                                                     | `client-errors-watch`, `db:check-locks`, sonde de santé base **et** auth                                      | palier connecté réel de la matrice d'authentification ; WebKit ; déconnexion sur un ou tous les appareils (§ 7-D)            |
| **Performance**           | page matière lente (TTFB 853 ms en français, 1 523 ms en arabe) ; des appels dont le coût suivait la taille du catalogue, pas l'activité de l'élève                                                  | #1404, mesuré en prod (#1405) : 569 et 379 ms ; chemin élève p95 ≤ 109 ms                                                    | `perf:budget`, `build:check` (checks requis)                                                                  | INP du lecteur et `submit_exercise_attempt` jamais mesurés ; décalage de mise en page en arabe ; budgets à leur plafond      |
| **Sécurité de la base**   | fonctions privilégiées exécutables sans compte ; `search_path` modifiable sur 18 fonctions                                                                                                           | #1416, #1418, #1419, #1427 ; rapport #1429                                                                                   | cliquets pgTAP ; la suite pgTAP bloque l'auto-merge des PR de migration (#1431)                               | refus des mots de passe compromis : réservé à l'offre payante (§ 7-E)                                                        |
| **Parcours et affichage** | erreurs d'exécution à l'ouverture d'une matière ; redirections, contrastes ; aucun test ne traversait un parcours complet                                                                            | #1399, #1406 ; matrice automatisée #1438 ; quatre défauts de langue des écrans connectés (#1439, #1441, #1442)               | matrice des parcours jouée chaque nuit ; captures des 16 écrans connectés × 3 langues à la demande            | 17 parcours sur 32 vus « page seulement » (pas de contenu en base TEST) ; écrans visiteurs × 3 langues ; données monolingues |
| **Langue de l'interface** | fautes, contresens et incohérences dans les trois catalogues (2 035 clés relues deux fois)                                                                                                           | français #1401, arabe #1408, anglais #1425                                                                                   | `typography.test.ts`, `lexicon.test.ts`, glossaire versionné                                                  | 264 chaînes écrites en dur (pages légales, consoles d'administration) ; messages du serveur ; arbitrages du § 7-D            |
| **Exploitation**          | push en panne depuis 19 jours sans alerte ; sauvegardes en clair en artefacts du dépôt public ; tests nocturnes morts trois nuits ; 36 h sans sauvegarde ; aucune alerte « migration non appliquée » | #1400 ; #1393, privé#984, privé#1002 ; #1432 ; privé#1022 ; #1435 ; [`mode-run.md`](./mode-run.md)                           | `push-cron-watch`, `guard-watch` (voit un run mort au démarrage), relais de sauvegarde, `migration-lag-watch` | détection en 10 min (geste du propriétaire, § 7-B) ; cadence de la garde du push (§ 8-2)                                     |
| **Corpus — lisibilité**   | résidus de rendu ; 252 explications qui citaient « la réponse B » alors que les options sont mélangées                                                                                               | balayage de 1 072 chapitres ; explications réécrites dans 36 matières                                                        | `qa-render-residues` (#1394) ; le renvoi par lettre est une erreur du gate (#1420)                            | captures à 360 px par matière ; deux contrôles non jouables en session cloud                                                 |
| **Corpus — justesse**     | la justesse n'était pas mesurée : des audits étaient déclarés sans rapport                                                                                                                           | re-résolution à l'aveugle : 4 réponses fausses sur 8 259 questions, corrigées et publiées ; 258 constats P1 corrigés sur 277 | méthode outillée et versionnée au dépôt privé ; `content-audit` deux fois par semaine                         | 15 lots (1 676 questions) ; audits complets de la vague 2 ; arbitrages du § 7-C                                              |

### 4.2 Ce que le chantier a lui-même cassé ou manqué

Écrit sans fard, parce que ce sont ces lignes qui évitent de recommencer.

- **2026-12-02** — sept sessions lancées ensemble ont épuisé le quota du compte le jour même ; le
  chantier n'a repris que le 2026-12-05. Depuis : deux sessions actives au plus.
- **2026-12-06** — l'auto-merge a fusionné trois PR de migration avec la suite pgTAP rouge (elle
  n'est pas un check requis). Réparé par #1426, fermé par #1431.
- **2026-12-06** — `db-migrate-prod` rouge quatre fois : le plafond de verrou passé en paramètre de
  connexion n'était pas transmis par le pooler. Réparé par #1419.
- **2026-12-07 → 12-10** — les tests nocturnes ne démarraient plus, et la garde des gardes ne
  voyait pas un run mort avant son premier job. La session qui avait touché le nightly avait été
  clôturée sans attendre la nuit suivante. Réparé par #1432.
- **2026-12-09 → 12-11** — 36 h sans sauvegarde de la prod, aucun run rouge : le planificateur de
  GitHub n'avait livré qu'un créneau, qui a jugé la sauvegarde « encore fraîche ». Réparé par
  privé#1022 (un relais indépendant du planificateur).
- **2026-12-10** — une publication de contenu lancée avec un nom de dossier au lieu des
  identifiants compilés : run rouge, relancé correctement.
- **2026-12-11** — la garde du push est rouge faute de pouvoir mesurer (§ 8-2) : même cause que la
  sauvegarde, pas encore traitée.

Les leçons qui en sortent sont inscrites dans `STATUS.md` § 8 (L-11 à L-14).

### 4.3 L'avis

La [revue de passage en run](./stabilisation-2026-12/revue-de-passage-en-run.md) conclut, le
2026-12-06 puis à sa mise à jour du 2026-12-11 : **la plateforme peut être déclarée en mode run,
avec trois réserves** — la détection d'une panne en dix minutes (un geste du propriétaire), les
suites de l'incident de sauvegardes (décisions du propriétaire), et une couverture encore
incomplète, assumée et planifiée (§ 8).

## 5. Exploiter au quotidien — l'essentiel

Le texte de référence est [`mode-run.md`](./mode-run.md). Ce qu'il faut avoir en tête :

- **Fusionner sur `main`, c'est déployer et migrer la prod.** Personne n'applique rien à la main.
- **Interdits absolus**, quel que soit le contexte : `supabase db push`, `supabase db reset`,
  `node scripts/db/push-prod.mjs`, `gh secret delete`, le lancement manuel de
  `db-migrate-prod.yml` ou de `release.yml`, `--no-verify`, et tout affaiblissement du gate
  (`AGENTS.md`, « Execution policy » et « Definition of Done »).
- **Engagements** (`mode-run.md` § 2) : retour arrière du code décidé en 15 min au plus ; perte de
  données maximale 24 h visée, 26 h gardée ; restauration de la base en 1 h au plus ; détection en
  10 min **non tenue** tant que la sonde externe n'a pas prouvé son e-mail.
- **Le planificateur de GitHub n'est pas une horloge.** Mesuré sur 30 jours : un à trois créneaux
  livrés par jour et par workflow, quelle que soit la fréquence demandée. Une garde qui ne compte
  que sur lui a des trous de plus de 24 h ([`gardes.md`](./agents/gardes.md), « Cadence » et
  « Agir avant de juger »).
- **Limites acceptées des offres gratuites** : journaux Vercel lisibles 1 h (exécution) et 12 h
  (requêtes), base plafonnée à 500 Mo, pas de sauvegarde côté plateforme, défi de sécurité de
  Vercel sur les sondes automatiques (un 403 `x-vercel-mitigated: challenge` n'est pas une panne).
- **Sonder la prod avec retenue** : pas de boucle de requêtes, pas de compte créé en prod, pas de
  test de charge en prod. Les tests de bout en bout visent la base TEST.

**Lire une alerte.** Une garde rouge ouvre ou nourrit une issue. Avant de croire le rouge :
`gh run view <id> --json jobs --jq '.jobs | length'` — zéro job veut dire qu'elle n'a rien évalué.

| Étiquette                                               | Ce qu'elle dit                                                        | Où agir                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| `prod-down`, `prod-incident`                            | la prod ne répond pas, ou un gel est en cours                         | `mode-run.md` § 4, `prod-rollback-runbook.md`                  |
| `prod-migration-failure`, `migration-non-appliquee`     | une migration de `main` n'est pas en prod                             | journal du run `db-migrate-prod` ; `pieges-du-code.md`         |
| `push-en-panne`                                         | le cron d'envoi n'a pas prouvé un envoi réel                          | lire d'abord si le créneau était mesurable (§ 8-2)             |
| `panne-client`                                          | refus d'authentification ou soumissions perdues côté élève            | `fiabilite-connexion.md`                                       |
| `garde-rouge`, `nightly-failure`                        | un workflow planifié est rouge                                        | le run cité ; `gardes.md`                                      |
| `sauvegarde-perimee` (privé)                            | plus de 26 h sans sauvegarde réussie                                  | `backup-restore-runbook.md` ; `exploitation-run.md`, R1e       |
| `content-drift` (privé)                                 | du contenu fusionné n'est pas publié                                  | publier par `apply-content.yml`, `subjects` renseigné          |
| `status-perime`, `lot-fige`, `pat-expiry`, `auto-pr-hs` | le topo, un lot de dépendances ou la chaîne d'automatisation décroche | `STATUS.md` ; `dependency-maintenance.md` ; `passation.md` § 2 |

## 6. La qualité du contenu — méthode et état

**La méthode qui a fait ses preuves : la re-résolution à l'aveugle.** Un auditeur résout chaque
question **sans voir la clé**, un script compare, tout désaccord est résolu une seconde fois, et
aucune clé n'est changée sur un seul avis : la session refait le calcul avant de corriger.
L'outillage, les consignes et les rapports par chapitre sont versionnés au dépôt privé
(`FableEtudes/stabilisation-2026-12/` : `outils/`, `BRIEF-AUDITEUR.md`, `BRIEF-CORRECTEUR.md`,
`audits/`).

**État au 2026-12-11** : 83 lots sur 98 rendus, soit 8 259 questions re-résolues sur un
échantillon de 9 935 (le corpus en compte 47 036). **Quatre réponses fausses** trouvées, corrigées
et publiées. Des constats de gravité P1 (ambiguïté, distracteur défendable, notion non enseignée,
faute de langue visible), 258 sont corrigés sur 277 ; 4 sont transmis à l'axe lisibilité, 15
attendent un arbitrage (§ 7-C). Aucune matière sondée n'est classée rouge. Les taux par matière, le
classement et l'ordre de la vague 2 restent au rapport privé (`corpus-justesse.md` § 3 et § 6).

**Ce que le sondage a appris.**

- Un audit déclaré sans rapport ne vaut rien : « un audit fait se **versionne** ».
- Les matières les plus fragiles ne sont pas celles qu'on attendait : ce sont les pistes libres
  d'anglais qui ouvrent la vague 2.
- Les défauts les plus fréquents ne sont pas des clés fausses mais une explication ou un fait de
  cours faux sur une réponse juste, une ambiguïté, une notion testée sans avoir été enseignée —
  invisibles à tout contrôle automatique.
- Quand trois langues portent le même contenu, un constat se reporte dans les trois.

**En run** (`corpus-justesse.md` § 7, proposition) : re-sonder chaque trimestre un chapitre tiré au
sort par matière, et toute matière dont un chapitre a changé ; tout signalement d'élève déclenche
la re-résolution du chapitre entier.

## 7. Ce qui attend le propriétaire — la liste unique

Rien ici n'est faisable par une session : ce sont des décisions, ou des gestes derrière un mur
que la politique ne lève pas. Une recommandation est écrite là où il y en a une. `STATUS.md` § 6.2
garde l'ordre des priorités produit ; cette liste rassemble **tout**, par famille.

### A. Sécurité et conformité

1. **Suites de l'incident de sauvegardes du 2026-12-02** : la politique de mots de passe et la
   déclaration à l'INPDP. Les copies publiques sont supprimées et les sessions révoquées depuis le
   2026-12-10. Dossier : dépôt privé, `FableEtudes/stabilisation-2026-12/`.
2. **Déclaration INPDP (GAP-003)** — ce qui se décide est isolé au § 7 de
   [`inventaire-traitements-inpdp.md`](./inventaire-traitements-inpdp.md). C'est elle qui ouvre le
   chemin vers l'acquisition (`STATUS.md` § 6.0).

### B. Exploitation

3. **UptimeRobot** : vérifier le moniteur et cliquer « Test Notification » — la phrase exacte est
   dans [`mode-run.md`](./mode-run.md) § 2.1. C'est le seul geste qui lève la première réserve de
   la revue.
4. **Date d'expiration du domaine `.tn`**, à relever et inscrire (`mode-run.md` § 6).
5. **Date d'expiration du jeton d'automatisation des audits** (#1002) : à lire sur le compte.
   Recommandation : fermer la moitié « PAT » de l'issue, garder l'autre jusqu'à cette lecture. **Constat R1f (2026-12-11)** : le jeton OAuth de la garde de régression (`CLAUDE_CODE_OAUTH_TOKEN`) est **révoqué** depuis l'après-midi du 2026-12-11 (run 48808852162 : « OAuth token revoked ») — le régénérer (`claude setup-token`) et reposer le secret ; seul le propriétaire le peut.
6. **Search Console, « Introuvable (404) »** (courriel du 2026-12-10) : fournir cinq à dix
   adresses d'exemple. Hypothèse à vérifier, pas une conclusion : des adresses de matière
   inconnues répondent 404 depuis #1406, ce qui est le comportement voulu.
7. **Branches mortes** : une session ne peut pas supprimer de branche (#1094). Relevé du
   2026-12-10 : 30 branches hors `main` au moteur, 68 au dépôt privé ; 37 sont sûres (PR
   fusionnée, ou aucun commit absent de `main`). Les 57 autres portent des commits jamais
   fusionnés : à décider une par une, après comparaison avec la PR qui a livré le travail.

### C. Contenu — arbitrages pédagogiques

8. **Trigonométrie et chapitre « angles et cercle » de mathématiques de 9ᵉ** : garder ou retirer
   ce qui dépasse le programme.
9. **Neuf écarts de chapitrage** (un contenu rangé dans un chapitre que le manuel place ailleurs)
   à confronter aux manuels.
10. **Un chapitre d'arabe de 8ᵉ** attend deux pages du manuel, illisibles dans la copie du Drive
    `cnp-officiel` : les fournir, ou une copie allégée du fichier.

Le détail de ces trois points est au rapport privé (`corpus-justesse.md` § 4 et § 5).

### D. Produit et langue

11. **Déconnexion** : sur l'appareil seul, ou sur tous (`fiabilite-connexion.md`, F12).
12. **Pages légales en arabe et en anglais** — recommandation : les traduire, « la version
    française fait foi ».
13. **Nom arabe de « La Forge »** — recommandation : « المَسبك » et le verbe « صاغ ».
14. **Mécanisme de pluriel** — recommandation : après le gel, c'est du code.
15. **Lettres d'options A-B-C-D dans un exercice en arabe** — recommandation : les garder.
16. **Libellés de quête** : dans la langue du contenu, ou dans celle de l'interface
    (`parcours-affichage.md` § 8).
17. **Langue d'un visiteur sans préférence enregistrée, et traduction des textes de
    référencement** (restes de #1228).
18. **Périmètre par défaut du rapport parent** (`performance.md` § 9, S2-07).

Les points 12 à 15 sont détaillés dans [`langue-interface.md`](./stabilisation-2026-12/langue-interface.md) § 5.

### E. Plateforme et dépendances

19. **Offre Supabase** : rester en offre gratuite, ou payer — ce qui apporterait le refus des mots
    de passe compromis, des sauvegardes côté plateforme et une base plus grande. À trancher avec la
    taille de l'instance (`performance.md`, S2-04).
20. **Montées majeures** : Node 26 (#1387) et TypeScript 7 (#660). Recommandation : reporter après
    le gel, chacune dans une PR isolée (`exploitation-run.md`, Reprise 7).
21. **#937** — recommandation : fermer ; il n'en reste que le point suivant.
22. **Prix du rachat de série (A16)** : il couvre 53 % des jours manqués pour une cible de 20 %.
    Desserrer le seuil ou renchérir (`STATUS.md` § 6.2).
23. **Un déclencheur externe pour les gardes** (au lieu du planificateur de GitHub) —
    recommandation : pas maintenant ; le relais interne suffit tant que le dépôt bouge chaque jour.
24. **Restes de `STATUS.md` § 6.2** : l'exercice de portabilité (étude 25, lot 7), les trois
    gabarits d'e-mail français à coller dans la console Supabase, les démarches externes (études 23
    et 24).

### F. La décision qui clôt le chantier

25. **Déclarer le mode run.** Quand le propriétaire le dit, une session l'inscrit dans `STATUS.md`
    § 1 et au journal des décisions. Tant que ce n'est pas dit, la phase reste « stabilisation ».

## 8. Ce qui reste aux sessions, dans l'ordre

Chantier repris le 2026-12-11 (vague 5), sans rien ouvrir de neuf :

1. **Constater les effets de la dernière vague** : le premier `db-backup` planifié après
   privé#1022, le premier relais qui lance réellement une sauvegarde, et l'absence de réouverture
   de `sauvegarde-perimee` jusqu'au 2026-12-14 (`exploitation-run.md`, Reprise 12).
2. ~~**La garde du push (#1445).**~~ Reprise par R1f (2026-12-11) : le cron laisse une preuve
   durable (`cron_heartbeats`) et la garde la lit à toute heure (`exploitation-run.md`, « Livré
   par R1f »). Reste à constater : la fermeture de #1445 par la garde après la passe de 18:00 UTC.
3. **Finir le sondage de justesse** : 15 lots, 1 676 questions (`corpus-justesse.md` § 0). Le
   critère « chaque matière a un taux mesuré » se ferme là.
4. **Vague 2 de justesse** : les audits complets, dans l'ordre du rapport privé (§ 6) — les pistes
   libres d'anglais d'abord.
5. **Les constats `content-audit` ouverts au dépôt privé** (privé#989 à privé#1001) et privé#979.
6. **Langue** : messages du serveur, garde des chaînes écrites en dur, données monolingues de la
   boutique et des filtres du rapport parent, écrans visiteurs dans les trois langues
   (`langue-interface.md` § 6, `parcours-affichage.md` « Reprise S4c »).
7. **Parcours** : donner du contenu en base TEST aux 17 parcours vus « page seulement » ; palier
   connecté réel de la matrice d'authentification.
8. **Performance** : `submit_exercise_attempt`, INP du lecteur, décalage de mise en page en arabe
   (`performance.md` § 9 et § 10).
9. **Exploitation** : la même redondance sur `pat-expiry-watch` ; le dump d'avant-migration vers
   le dépôt privé ; une relance bornée du démarrage de la base dans `db-tests.yml`
   (`exploitation-run.md`, Reprise 2, 4 et 6).
10. **Lisibilité du corpus** : captures à 360 px par matière ; `overflow:check` et `manuel:check`
    à faire jouer par la CI (`corpus-lisibilite.md`, privé).

## 9. Tenir cette base à jour

- **Elle se met à jour dans la PR qui change un fait qu'elle cite** : un point du § 7 tranché, une
  ligne du § 8 livrée (elle sort de la liste), un document créé ou archivé (§ 2).
- **Le § 3 est un instantané** : il se re-date d'un bloc, jamais ligne par ligne.
- **Elle ne grossit pas.** Un savoir nouveau va dans le document qui porte son sujet — un piège
  dans `docs/agents/`, un état dans `STATUS.md`, une décision au journal — et ne gagne ici qu'une
  ligne de renvoi.
- **Contrôle de complétude, à chaque consolidation** : lister la **racine des deux dépôts**,
  `docs/`, `docs/agents/` et `FableEtudes/`, et vérifier que chaque dossier et chaque document a sa
  ligne au § 2. La première version avait été bâtie de document en document : elle avait manqué
  `na9ra-marketing/`, né onze jours plus tôt, et une dizaine de documents — relevés par le
  propriétaire le jour même.
- Si elle contredit `AGENTS.md` ou `STATUS.md`, c'est elle qui a tort : la corriger.
