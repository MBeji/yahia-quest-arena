# Base de connaissances — la porte d'entrée du projet

> **Consolidée le 2026-12-11** sur commande du propriétaire (« une base de connaissances pour le
> projet qui va servir comme référence pour la suite »), à la mise en pause du chantier de
> stabilisation. Complétée le même jour sur remarque du propriétaire : le dossier marketing
> (§ 2.6) et les documents restés sans renvoi (§ 9, contrôle de complétude). **Re-datée le
> 2026-12-12** après la vague 5 du chantier (§ 3, § 4, § 6, § 7, § 8), puis à sa clôture le même
> jour — le sondage de justesse est clos et publié : `main` à #1474 au moteur, à privé#1054 au
> dépôt de contenu. **Re-constatée le 2026-12-19** après une semaine d'arrêt du chantier (§ 3,
> § 6, § 7 point 5, § 8) : `main` à #1481 au moteur, à privé#1091 au dépôt de contenu. **Complétée le 2026-12-19** au
> premier rang de la vague 2 de justesse (§ 3, § 6, § 7 point 10, § 8) : privé#1095, publié. **Complétée le 2026-12-12** sur commande du propriétaire : le suivi des
> campagnes de contenu sur les 13 niveaux et ce qui reste à faire (§ 6.1), toute priorité de
> contenu supprimée.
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
| **Phase (2026-12-25)** | **Mode run**, déclaré par le propriétaire le 2026-12-25, avec trois réserves encore ouvertes (§ 4.3). Règles : [`mode-run.md`](./mode-run.md) § 1. Le chantier de stabilisation (2026-12-02 → 2026-12-12) est clos                                                                       |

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

| Sujet                                                                  | Document                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le moteur de contenu (compilation, gates, formats)                     | [`content-generation-pipeline.md`](./content-generation-pipeline.md)                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Générer du contenu — la procédure unique**                           | compétence [`campagne`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/campagne/SKILL.md) du dépôt privé (depuis le 2026-11-03) : choix du couple par le propriétaire, lecture des sources, écriture chapitre par chapitre, audit, livraison, **publication**. Côté moteur, ce qu'une session doit savoir avant : [`campagnes-contenu.md`](./agents/campagnes-contenu.md)                                                                                                          |
| Les 43 compétences pédagogiques                                        | [`.claude/skills/`](https://github.com/MBeji/yahia-quest-content/tree/main/.claude/skills) du dépôt privé : `campagne` (la procédure), 14 `content-*` (dont [`content-ingest`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/content-ingest/SKILL.md) : règles de fidélité ; `content-audit` ; `content-engine` : socle commun), `curriculum-architect`, 27 `prof-*` (un professeur par matière et par cycle). Elles se chargent quand la session est ouverte dans le dépôt privé |
| Suivi du contenu : niveau × matière × anciens examens, et ce qui reste | [`FableEtudes/PILOTAGE.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/PILOTAGE.md) (privé) — le seul fichier de suivi des campagnes : les 13 niveaux, sans priorité ni file d'attente (décision du 2026-12-12) ; synthèse : § 6.1 ci-dessous                                                                                                                                                                                                                                     |
| Règles de fidélité aux manuels, sources admises                        | [`CLAUDE.md`](https://github.com/MBeji/yahia-quest-content/blob/main/CLAUDE.md) du dépôt privé (« Corpus officiel »), compétence [`content-ingest`](https://github.com/MBeji/yahia-quest-content/blob/main/.claude/skills/content-ingest/SKILL.md)                                                                                                                                                                                                                                                        |
| Études et conception                                                   | [`FableEtudes/README.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/README.md) (privé, index des études ; livrées : `EtudeRealisé/` ; gabarit : `_TEMPLATE.md`) ; instantané public : `STATUS.md` § 4                                                                                                                                                                                                                                                                            |
| Prendre une étude et l'exécuter, réserver ses fichiers                 | [`FableEtudes/CONTRIBUER.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/CONTRIBUER.md) (privé)                                                                                                                                                                                                                                                                                                                                                                                   |
| Journaux de campagne par couple, annexe de méthode                     | [`FableEtudes/campagnes/`](https://github.com/MBeji/yahia-quest-content/tree/main/FableEtudes/campagnes) (privé, un dossier par campagne — les anciens `_campagne-*` y sont rangés depuis le 2026-12-12 ; index : `PILOTAGE.md` § 5) ; [`FableEtudes/METHODE-GENERATION-CONTENU.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/METHODE-GENERATION-CONTENU.md) (annexe : la procédure est la compétence `campagne`)                                                               |
| Programme go-live                                                      | [`FableEtudes/go-live/`](https://github.com/MBeji/yahia-quest-content/tree/main/FableEtudes/go-live) (privé) ; `STATUS.md` § 5                                                                                                                                                                                                                                                                                                                                                                            |
| Justesse et lisibilité du corpus, mesurées                             | [`FableEtudes/stabilisation-2026-12/corpus-justesse.md`](https://github.com/MBeji/yahia-quest-content/blob/main/FableEtudes/stabilisation-2026-12/corpus-justesse.md) et `corpus-lisibilite.md` (privé) ; synthèse : § 6 ci-dessous                                                                                                                                                                                                                                                                       |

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

## 3. État de référence au 2026-12-12

| Fait                        | Valeur                                                                                                                                                                                                                    | Constaté par                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `main` du moteur            | #1481 (`7dc567c`) le 2026-12-19 : vite 8.2.6, contre un avis de sécurité critique qui rougissait `audit:deps` sur toute PR                                                                                                | `git`                                                     |
| `main` du dépôt de contenu  | privé#1095 (`406c15f`) le 2026-12-19, publié le jour même ; `content-drift` privé#1096 refermée                                                                                                                           | `git`, API GitHub                                         |
| Catalogue en production     | 36 parcours, dont 32 disponibles et 4 annoncés, aucun payant · 137 matières · 1 549 chapitres · 9 100 exercices · 56 036 questions                                                                                        | lecture SQL de la prod, 2026-12-19 07:00 UTC              |
| Comptes                     | 131 profils ; 110 tentatives d'exercice en 30 jours, venues de moins de dix élèves                                                                                                                                        | même lecture                                              |
| Base                        | 178 Mo sur 500 (plafond de l'offre gratuite) ; 256 migrations appliquées, les mêmes que `main`                                                                                                                            | même lecture                                              |
| Erreurs d'exécution en prod | aucune sur la période lue                                                                                                                                                                                                 | erreurs d'exécution Vercel, 2026-12-19                    |
| Push                        | dernière passe du cron le 2026-12-18 à 18:31 UTC : réponse 200, audience 35, 1 envoi ; nightly vert chaque nuit du 2026-12-13 au 2026-12-19, #1468 refermée le 2026-12-12                                                 | `cron_heartbeats`, runs du nightly                        |
| Sauvegarde de la base       | 24 runs `db-backup` verts du 2026-12-12 au 2026-12-19, jamais plus de 15 h 20 entre deux ; aucune issue `sauvegarde-perimee` depuis le 2026-12-10                                                                         | runs `db-backup` du dépôt privé                           |
| PR ouvertes                 | aucune au moteur ; au dépôt privé, deux PR de campagnes de contenu (privé#1080, privé#1088 en brouillon)                                                                                                                  | API GitHub                                                |
| Issues ouvertes au moteur   | #1479 (trois arbitrages de la couche IA, audit du 2026-12-13) ; #1387, #660 (montées majeures) ; #1002, #937 (décisions, § 7) ; #1087, #962 (relevés vivants)                                                             | API GitHub                                                |
| Issues ouvertes au privé    | privé#1084 (`garde-en-panne` : l'audit de contenu tombe sur un jeton révoqué, § 7 point 5) ; 13 constats `content-audit` (privé#989 à privé#1001) ; privé#979 (reliquats de vocalisation)                                 | API GitHub                                                |
| Sondage de justesse         | clos : 98 lots sur 98, 9 935 questions re-résolues ; six réponses fausses, toutes corrigées et publiées (§ 6) ; vague 2 : trois matières du primaire auditées en entier le 2026-12-19, une clé fausse corrigée et publiée | rapport privé, `content_releases`, lecture SQL de la prod |

## 4. Le chantier de stabilisation (2026-12-02 → 2026-12-12)

**Commande du propriétaire, 2026-12-02** : stabiliser la plateforme sur les plans technique,
fonctionnel et pédagogique, sans aucune fonctionnalité neuve, puis passer officiellement en mode
run. **Méthode** : une session orchestratrice qui n'écrit pas de code, huit axes avec chacun ses
critères de sortie mesurables, et 27 sessions bornées en cinq vagues (2026-12-02, 12-06, 12-10,
puis deux le 12-11). La façon de conduire un tel chantier est devenue un playbook :
[`orchestration-de-chantier.md`](./agents/orchestration-de-chantier.md).

### 4.1 Par axe : le défaut mesuré, le correctif, la garde, le reste

| Axe                       | Ce qui était cassé, mesuré                                                                                                                                                                                                                                                                          | Corrigé par                                                                                                                                                                                                | La garde qui l'empêche de revenir                                                                                                                                            | Reste                                                                                                                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Connexion**             | 103 refus « Invalid token » : l'horloge de l'appareil. Panne du 2026-12-02 (11 min) : la publication du contenu verrouillait une table                                                                                                                                                              | #1402 ; #1389, plafond de verrou #1409, #1419, privé#975                                                                                                                                                   | `client-errors-watch`, `db:check-locks`, sonde de santé base **et** auth                                                                                                     | palier connecté réel de la matrice d'authentification ; WebKit ; déconnexion sur un ou tous les appareils (§ 7-D)                                                                                                                  |
| **Performance**           | page matière lente (TTFB 853 ms en français, 1 523 ms en arabe) ; des appels dont le coût suivait la taille du catalogue, pas l'activité de l'élève ; une validation d'exercice dont le coût suivait l'historique de l'élève                                                                        | #1404, mesuré en prod (#1405) : 569 et 379 ms ; chemin élève p95 ≤ 109 ms ; index sur la session (#1448) : validation à 12 ms, plate                                                                       | `perf:budget`, `build:check` (checks requis) ; pgTAP 123 ; bancs `submit-bench.sql` et `measure-inp.mjs`                                                                     | INP de la quête **connectée** (le lecteur public est mesuré : 120 ms pour un seuil de 200) ; budgets à leur plafond (`index` 242,95 Ko pour 243, `dashboard-` 36,83 pour 37)                                                       |
| **Sécurité de la base**   | fonctions privilégiées exécutables sans compte ; `search_path` modifiable sur 18 fonctions                                                                                                                                                                                                          | #1416, #1418, #1419, #1427 ; rapport #1429                                                                                                                                                                 | cliquets pgTAP ; la suite pgTAP bloque l'auto-merge des PR de migration (#1431)                                                                                              | refus des mots de passe compromis : réservé à l'offre payante (§ 7-E)                                                                                                                                                              |
| **Parcours et affichage** | erreurs d'exécution à l'ouverture d'une matière ; redirections, contrastes ; aucun test ne traversait un parcours complet ; un parcours publié sans matière proposé à l'inscription                                                                                                                 | #1399, #1406 ; matrice automatisée #1438 ; quatre défauts de langue des écrans connectés (#1439, #1441, #1442) ; écrans du visiteur et règle `isParcoursOpen` (#1460)                                      | matrice des parcours jouée chaque nuit ; captures des 16 écrans connectés et des 14 écrans du visiteur × 3 langues à la demande ; garde « deux élèves sur le même appareil » | 17 parcours sur 32 vus « page seulement » (pas de contenu en base TEST) ; texte coupé sur trois écrans connectés et bulle d'aide à 360 px (§ 8-6) ; statut de « Améliore ton arabe » (§ 7-D)                                       |
| **Langue de l'interface** | fautes, contresens et incohérences dans les trois catalogues (2 035 clés relues deux fois) ; données et refus du serveur en français seul                                                                                                                                                           | français #1401, arabe #1408, anglais #1425 ; boutique, niveaux, rapport parent (#1447, #1450, #1453, #1454) ; refus du serveur dits par un code (#1455, #1461, #1463, #1464, #1465) ; #1467                | `typography.test.ts`, `lexicon.test.ts`, glossaire versionné ; règle de lint `local/no-hardcoded-jsx-text` (#1469)                                                           | nom des matières sous une interface d'une autre langue et autres arbitrages du § 7-D ; restes mineurs (`langue-interface.md` § 6.8) ; pages légales et consoles d'administration exemptées de la règle, en français                |
| **Exploitation**          | push en panne depuis 19 jours sans alerte ; sauvegardes en clair en artefacts du dépôt public ; tests nocturnes morts trois nuits ; 36 h sans sauvegarde ; aucune alerte « migration non appliquée » ; une garde du push qui ne pouvait pas mesurer, une garde de régression qui épuisait ses tours | #1400 ; #1393, privé#984, privé#1002 ; #1432 ; privé#1022 ; #1435 ; #1449, #1451, #1458 ; [`mode-run.md`](./mode-run.md)                                                                                   | `push-cron-watch` (lit la preuve durable `cron_heartbeats`), `guard-watch` (voit un run mort au démarrage), relais de sauvegarde, `migration-lag-watch`                      | détection en 10 min et jeton de la garde de régression révoqué (gestes du propriétaire, § 7-B) ; nightly à relire après la première nuit avec preuve durable (#1468, § 8-2) ; une alerte de sauvegarde hors du dépôt privé (§ 8-5) |
| **Corpus — lisibilité**   | résidus de rendu ; 252 explications qui citaient « la réponse B » alors que les options sont mélangées                                                                                                                                                                                              | balayage de 1 072 chapitres ; explications réécrites dans 36 matières                                                                                                                                      | `qa-render-residues` (#1394) ; le renvoi par lettre est une erreur du gate (#1420)                                                                                           | captures à 360 px par matière ; deux contrôles non jouables en session cloud                                                                                                                                                       |
| **Corpus — justesse**     | la justesse n'était pas mesurée : des audits étaient déclarés sans rapport                                                                                                                                                                                                                          | re-résolution à l'aveugle des 98 lots, sondage clos le 2026-12-12 : 6 réponses fausses sur 9 935 questions, toutes corrigées et publiées ; 331 constats P1 corrigés sur 359 ; aucune matière classée rouge | méthode outillée et versionnée au dépôt privé ; `content-audit` deux fois par semaine                                                                                        | audits complets de la vague 2 (§ 8-2) ; arbitrages du § 7-C                                                                                                                                                                        |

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
- **2026-12-11** — la garde du push était rouge faute de pouvoir mesurer : même cause que la
  sauvegarde. Réparé par #1449 et #1458 ; la garde a refermé #1445 d'elle-même le 2026-12-12.
- **2026-12-11** — la limite de cinq heures du compte saturée deux fois (16:30 puis 17:43 UTC) :
  trois sessions coupées en plein travail, l'usage du propriétaire bloqué, et le contrôle du soir
  de l'orchestratrice jamais rejoué — dix-sept heures sans lecture. La session de justesse avait
  dépensé en 47 minutes le budget estimé pour une fenêtre entière.
- **2026-12-11** — GitHub Actions arrêté au dépôt privé de 17:12 UTC à la nuit, pour un motif de
  facturation : deux réponses fausses corrigées sont restées non publiables, et la garde de
  fraîcheur de la sauvegarde était arrêtée avec le reste. L'écart entre deux sauvegardes est resté
  de 17 h 47, sous la borne de 26 h.

Les leçons qui en sortent sont inscrites dans `STATUS.md` § 8 (L-11 à L-16).

### 4.3 L'avis

La [revue de passage en run](./stabilisation-2026-12/revue-de-passage-en-run.md) conclut, le
2026-12-06 puis à sa mise à jour du 2026-12-11 : **la plateforme peut être déclarée en mode run,
avec trois réserves** — la détection d'une panne en dix minutes (un geste du propriétaire), les
suites de l'incident de sauvegardes (décisions du propriétaire), et une couverture encore
incomplète, assumée et planifiée (§ 8). **Le propriétaire l'a déclarée en mode run le 2026-12-25** ;
les trois réserves restent ouvertes.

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

| Étiquette                                               | Ce qu'elle dit                                                        | Où agir                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `prod-down`, `prod-incident`                            | la prod ne répond pas, ou un gel est en cours                         | `mode-run.md` § 4, `prod-rollback-runbook.md`                        |
| `prod-migration-failure`, `migration-non-appliquee`     | une migration de `main` n'est pas en prod                             | journal du run `db-migrate-prod` ; `pieges-du-code.md`               |
| `push-en-panne`                                         | le cron d'envoi n'a pas prouvé un envoi réel                          | lire la preuve durable du cron (`cron_heartbeats`) avant de conclure |
| `panne-client`                                          | refus d'authentification ou soumissions perdues côté élève            | `fiabilite-connexion.md`                                             |
| `garde-rouge`, `nightly-failure`                        | un workflow planifié est rouge                                        | le run cité ; `gardes.md`                                            |
| `sauvegarde-perimee` (privé)                            | plus de 26 h sans sauvegarde réussie                                  | `backup-restore-runbook.md` ; `exploitation-run.md`, R1e             |
| `content-drift` (privé)                                 | du contenu fusionné n'est pas publié                                  | publier par `apply-content.yml`, `subjects` renseigné                |
| `status-perime`, `lot-fige`, `pat-expiry`, `auto-pr-hs` | le topo, un lot de dépendances ou la chaîne d'automatisation décroche | `STATUS.md` ; `dependency-maintenance.md` ; `passation.md` § 2       |

## 6. La qualité du contenu — méthode et état

**La méthode qui a fait ses preuves : la re-résolution à l'aveugle.** Un auditeur résout chaque
question **sans voir la clé**, un script compare, tout désaccord est résolu une seconde fois, et
aucune clé n'est changée sur un seul avis : la session refait le calcul avant de corriger.
L'outillage, les consignes et les rapports par chapitre sont versionnés au dépôt privé
(`FableEtudes/stabilisation-2026-12/` : `outils/`, `BRIEF-AUDITEUR.md`, `BRIEF-CORRECTEUR.md`,
`audits/`).

**État au 2026-12-12 : le sondage est clos.** Les 98 lots sont rendus : 9 935 questions
re-résolues à l'aveugle, sur les 111 matières sources — celles qui se compilent vers les 136 de la
production (le corpus comptait 47 036 questions au tirage de l'échantillon). **Six réponses
fausses** trouvées, soit 0,06 %, toutes corrigées et **publiées**. Les deux dernières étaient en
éveil scientifique de 2ᵉ année (chapitre du temps : l'anniversaire rangé parmi les événements non
périodiques, contre la définition du chapitre et contre le guide officiel) : corrigées par
privé#1038, publiées le 2026-12-12 (run 48976284202, 28 matières), clé relue en production le même
jour. Des constats de gravité P1 (ambiguïté, distracteur défendable, notion non enseignée, faute de
langue visible), 331 sont corrigés sur 359 ; 4 sont transmis à l'axe lisibilité, 24 attendent un
arbitrage (§ 7-C).

**Verdict face aux critères de sortie** (`corpus-justesse.md` § 5) : les quatre sont remplis. Le
corpus est **juste sur ses clés** — et chaque clé fausse venait d'une erreur de cours ou de
définition, jamais d'un calcul : c'est le cours qu'il faut relire d'abord. Il n'est **pas fini** :
4,98 % des questions sondées portent un défaut majeur (intervalle [4,57 ; 5,43]). Aucune matière
n'est classée rouge ; 29 sont vertes, 82 restent au-dessus du seuil de 2 % qui dispense d'un audit
complet. Les taux par matière et le classement restent au rapport privé (`corpus-justesse.md` § 3).

**Ce que le sondage a appris.**

- Un audit déclaré sans rapport ne vaut rien : « un audit fait se **versionne** ».
- Les matières les plus fragiles ne sont pas celles qu'on attendait : les taux les plus hauts sont
  dans les pistes libres (entraînement logique, niveaux avancés des langues), hors programme
  scolaire. L'ordre de la vague 2 suit pourtant l'enjeu, pas le taux : le Bac d'abord.
- Les défauts les plus fréquents ne sont pas des clés fausses mais une explication ou un fait de
  cours faux sur une réponse juste, une ambiguïté, une notion testée sans avoir été enseignée —
  invisibles à tout contrôle automatique.
- Ces défauts se rangent en trois familles : le diagnostic d'un distracteur jamais recalculé
  (« l'erreur fréquente donne … »), la notion testée par une mission « défi » sans avoir été
  enseignée, et la langue des matières de langue (énoncé cassé par un gabarit, règle « toujours /
  jamais » trop absolue).
- Quand trois langues portent le même contenu, un constat se reporte dans les trois.

**Vague 2** (`corpus-justesse.md` § 6) : des audits **complets** — toutes les questions d'une
matière, et non plus un échantillon — chiffrés à environ 1 700 jetons par question. **Ordre révisé
le 2026-12-19** : la décision du 2026-12-12 supprime toute priorité de contenu, et l'ordre « le Bac
d'abord » en venait. Il suit désormais l'usage mesuré croisé avec le taux de défauts : une
correction ne sert que si un élève voit la question. Sur les 30 jours au 2026-12-19, les matières
jouées sont la 9ᵉ (`arabic` et `french`, déjà vertes ; `math` à 2,5 % ; `sciences-vie-terre` à
5,1 %, surtout des accords en arabe) et le primaire (maths de 3ᵉ à 6,2 %, de 4ᵉ à 9,1 %, arabe de
1ʳᵉ à 9,5 %), tandis que les matières du Bac n'ont reçu aucune tentative. D'abord les maths de 3ᵉ
et de 4ᵉ et l'arabe de 1ʳᵉ (1 382 questions), puis les maths de 9ᵉ (2 698 questions, deux
sessions), puis une passe de langue ciblée en sciences de 9ᵉ ; le reste suit le classement du
rapport, relu à chaque vague contre l'usage du mois.

**Rang 1 fait le 2026-12-19** (privé#1095, publié le jour même, la clé corrigée relue en base) :
les maths de 3ᵉ et de 4ᵉ et l'arabe de 1ʳᵉ sont auditées en entier, 1 382 questions. Une seule
clé fausse, en maths de 4ᵉ (un nombre à composer à partir de ses chiffres). Sur l'audit complet, la
part de questions porteuses d'un défaut est de 11,9 % en maths de 3ᵉ, 9,9 % en maths de 4ᵉ et
9,6 % en arabe de 1ʳᵉ, pour 6,2 %, 9,1 % et 9,5 % au sondage : le sondage sous-estime une petite
matière. 103 défauts corrigés ; onze touchent au programme et attendent le propriétaire (§ 7,
point 10). Rang suivant : les maths de 9ᵉ, en deux sessions. Coût constaté : environ 38 $ pour
1 382 questions.

**Rang 2, première moitié, le 2026-12-19** (privé#1105) : les maths de 9ᵉ, chapitres 01 à 07,
857 questions ; 08 à 10 étaient déjà audités en entier au sondage. Aucune clé fausse ; 11 P0 et 45
P1, 53 corrigés. Le cours ne traitait pas la statistique en classes que testent 13 missions
d'examen : comblé sans titre neuf. Part de questions à défaut : 6,5 % sur cette moitié, pour 2,5 %
au sondage. Seconde moitié (chapitres 11 à 20) lancée le même jour.

**Rang 2, seconde moitié, le 2026-12-19** (privé#1111, publié le 2026-12-22) : chapitres 11 à 19,
1 034 questions. Aucune clé fausse ; 44 P0 et 65 P1, 105 corrigés, 4 reportés. 32 des 44 P0 sont
des étiquettes d'erreur, montrées à l'élève qui choisit un distracteur, qui nomment une erreur ne
produisant pas ce distracteur ; une règle de cours était fausse (la formule du milieu n'exige pas
un repère orthonormé, seule la distance l'exige). Sur toute la matière : 2 519 questions sur 2 698
re-résolues, aucune clé fausse, 7,2 % de questions porteuses d'un défaut majeur. Reste le chapitre
20 (179 questions), faute de budget : à auditer hors des heures de campagne.

**En run** (`corpus-justesse.md` § 7, proposition) : re-sonder chaque trimestre un chapitre tiré au
sort par matière, et toute matière dont un chapitre a changé ; tout signalement d'élève déclenche
la re-résolution du chapitre entier.

### 6.1 Suivi des campagnes de contenu — les 13 niveaux, et ce qui reste

**Un seul fichier de suivi, au dépôt privé : `FableEtudes/PILOTAGE.md`.** Il porte, pour chacun des
13 niveaux, une ligne par matière : la fiche de programme, les chapitres en place, les anciens
examens exploités, ce qui reste. Les journaux de toutes les campagnes sont rangés dans
`FableEtudes/campagnes/`. Ce qui suit en est la synthèse.

**Aucune priorité de contenu** (décision du propriétaire du 2026-12-12, qui remplace « le Bac
d'abord » du 2026-11-03 et l'ordre « la 9ᵉ puis la 6ᵉ ») : la liste ci-dessous est un inventaire,
dans l'ordre scolaire ; le propriétaire choisit le couple niveau × matière à chaque campagne.
**Révisée le 2026-12-25** : ce programme officiel passe avant les parcours publics, sur lesquels rien
ne se fait pour le moment ; le choix de chaque couple ne change pas de main.

État mesuré le 2026-12-12 sur le `main` du dépôt privé (après privé#1068) par `programme:etat` et
les registres d'examens. « Fiche solide » = validée par une relecture indépendante, ou complète.
Il n'y a d'examen national qu'en 6ᵉ, en 9ᵉ et au baccalauréat.

| Niveau                     | Matières suivies | Fiches solides | Chapitres en place | Anciens examens                                                                                                                                                  | Reste à faire                                                                                                                             |
| -------------------------- | ---------------- | -------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1ʳᵉ de base                | 4                | 0              | 34                 | —                                                                                                                                                                | compléter les 4 fiches                                                                                                                    |
| 2ᵉ de base                 | 4                | 1              | 35                 | —                                                                                                                                                                | compléter 3 fiches                                                                                                                        |
| 3ᵉ de base                 | 5                | 0              | 41                 | —                                                                                                                                                                | compléter les 5 fiches                                                                                                                    |
| 4ᵉ de base                 | 5                | 0              | 55                 | —                                                                                                                                                                | compléter les 5 fiches                                                                                                                    |
| 5ᵉ de base                 | 5                | 2              | 58                 | —                                                                                                                                                                | compléter 3 fiches ; 8 chapitres d'éducation islamique                                                                                    |
| 6ᵉ de base                 | 6                | 4              | 72                 | 4 matières sur 6 : 68 sujets du concours (2008-2026), 129 missions                                                                                               | arabe : fiche puis examens ; éducation islamique : matière à écrire                                                                       |
| 7ᵉ de base                 | 3                | 1              | 34                 | —                                                                                                                                                                | compléter 2 fiches (arabe, anglais)                                                                                                       |
| 8ᵉ de base                 | 3                | 1              | 38                 | —                                                                                                                                                                | compléter 2 fiches (arabe, anglais)                                                                                                       |
| 9ᵉ de base                 | 6                | 5              | 82                 | les 5 matières à épreuve : 183 sujets du concours (2001-2026), 385 missions, 34 épreuves blanches                                                                | fiche d'arabe partielle à dessein ; quatre défauts connus                                                                                 |
| 1ʳᵉ secondaire             | 8                | 6              | 94                 | —                                                                                                                                                                | arabe et histoire-géographie : fiche puis matière entière                                                                                 |
| 2ᵉ secondaire (4 sections) | 11               | 2              | 160                | —                                                                                                                                                                | arabe de Lettres (fiche, 8 chapitres) ; fiche d'anglais ; 4 sujets à rattacher à leur fiche                                               |
| 3ᵉ secondaire (6 sections) | 9                | 4              | 98                 | —                                                                                                                                                                | 5 sujets d'anglais à rattacher à leur fiche                                                                                               |
| Baccalauréat (6 sections)  | 31               | 16             | 442                | 4 matières : 80 sujets (2009-2024), 281 missions — gestion, mathématiques (sections Mathématiques et Sciences expérimentales), chimie de la section informatique | examens de toutes les autres matières ; anglais 12 chapitres ; philosophie des sections scientifiques 2 chapitres ; 13 sujets à rattacher |

**Ce qui reste à faire, sans ordre** (détail et lignes par matière : `PILOTAGE.md` § 2 et § 3) :

- **Anciens examens** — 6ᵉ : arabe, éducation islamique. Baccalauréat : mathématiques des sections
  Sciences techniques, Sciences de l'informatique et Économie-gestion ; physique des quatre
  sections ; chimie de Sciences expérimentales ; informatique ; technologie ; philosophie ;
  français ; anglais. Sessions restantes d'une matière déjà exploitée : gestion 2020 et suivantes,
  mathématiques de la section Mathématiques 2009-2014. Épreuves blanches : il n'en existe qu'en 9ᵉ.
- **Chapitres** — éducation islamique de 5ᵉ, arabe de 2ᵉ secondaire Lettres, anglais
  et philosophie du Bac ; matières entières : éducation islamique de 6ᵉ, arabe et
  histoire-géographie de 1ʳᵉ secondaire.
- **Matières jamais ouvertes** — au Bac : SVT de Sciences expérimentales, chimie de la section
  Mathématiques et technologie (génie électrique) — leurs manuels dépassent la limite de 10 Mio du
  connecteur Drive et s'y lisent depuis le 2026-12-24 en morceaux recollés
  (`content:manuel:join`) ; économie (aucun manuel au Drive) ; arabe. Ailleurs : histoire-géographie, éducation civique et les autres matières sans
  fiche.
- **Fiches à compléter** — presque tout le primaire de la 1ʳᵉ à la 5ᵉ, l'arabe et l'anglais de 7ᵉ
  et de 8ᵉ, l'arabe et l'éducation islamique de 6ᵉ, quelques matières du secondaire.
- **Rattachements** — 22 sujets compilés depuis une source commune n'ont pas de fiche rattachée.
- **Défauts connus** — une dizaine, listés au `PILOTAGE.md` § 3-E.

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
   Recommandation : fermer la moitié « PAT » de l'issue, garder l'autre jusqu'à cette lecture. **Constat du 2026-12-19** : la garde de régression du moteur est verte depuis le 2026-12-15, son jeton a donc été renouvelé ; le secret du **dépôt privé** est resté l'ancien — l'audit de contenu est rouge le 2026-12-13 et le 2026-12-17 (« 401 OAuth access token has been revoked », privé#1084) et aucun audit pédagogique n'est rendu depuis le 2026-12-10. Reposer le jeton renouvelé dans les secrets du dépôt privé (`CLAUDE_CODE_OAUTH_TOKEN`). **Constat R1f (2026-12-11)** : le jeton OAuth de la garde de régression (`CLAUDE_CODE_OAUTH_TOKEN`) est **révoqué** depuis l'après-midi du 2026-12-11 (run 48808852162 : « OAuth token revoked ») — le régénérer (`claude setup-token`) et reposer le secret ; seul le propriétaire le peut.
6. **Search Console, « Introuvable (404) »** (courriel du 2026-12-10) : fournir cinq à dix
   adresses d'exemple. Hypothèse à vérifier, pas une conclusion : des adresses de matière
   inconnues répondent 404 depuis #1406, ce qui est le comportement voulu.
7. **Branches mortes** : une session ne peut pas supprimer de branche (#1094). Relevé du
   2026-12-10 : 30 branches hors `main` au moteur, 68 au dépôt privé ; 37 sont sûres (PR
   fusionnée, ou aucun commit absent de `main`). Les 57 autres portent des commits jamais
   fusionnés : à décider une par une, après comparaison avec la PR qui a livré le travail.
8. **Facturation GitHub Actions du dépôt privé** : le 2026-12-11 de 17:12 UTC à la nuit, GitHub
   n'a plus démarré aucun job (« recent account payments have failed or your spending limit needs
   to be increased »). Relever la cause dans « Billing & plans » et fixer un plafond qui tienne un
   mois de campagnes : la publication du contenu et la sauvegarde de la base en dépendent.
9. **Partage du quota de sessions** entre les campagnes de contenu et le chantier : la fenêtre de
   cinq heures a été saturée deux fois le 2026-12-11. Recommandation : une seule session coûteuse
   du chantier à la fois, lancée hors des heures de campagne.

### C. Contenu — arbitrages pédagogiques

10. **Ce qui dépasse le programme — tranché le 2026-12-19, rangé le 2026-12-22** (privé#1128) : rien
    n'est retiré ni déplacé. Le domaine à part dit désormais « اختياري — خارج البرنامج الرسمي » (cinq
    chapitres en maths de 9ᵉ, cinq en SVT de 9ᵉ) ; les parties mêlées à un chapitre du programme
    (trigonométrie en 9ᵉ, degrés et classement des triangles en 4ᵉ…) sont marquées « اختياري » sur place.
    Les déplacer effacerait les tentatives des élèves : l'identifiant d'un exercice vient de son
    chapitre. Leurs questions comptent toujours dans le score de leur mission.
    **Restent ouverts** : la soustraction posée en 3ᵉ et en 4ᵉ (par décomposition, ou par
    « الطرح بالزيادة » comme le dit la fiche) ; le comptage des syllabes à la pause en arabe de 1ʳᵉ
    (chapitre 03), à confirmer ; la terminologie du manuel sur toutes les maths de 9ᵉ (جذاء,
    التفكيك إلى جذاء عوامل, الموسّط), glosée une fois dans deux chapitres, son alignement à décider ; deux écarts relevés ensuite par l'audit de la seconde moitié : « معيّن (O, I, J) » dans le manuel pour « معلّم متعامد ومتجانس » dans
    le cours, et « طالس » pour « طاليس ».
11. **Dix écarts de chapitrage** (un contenu rangé dans un chapitre que le manuel place ailleurs)
    à confronter aux manuels — le dixième : la soustraction avec emprunt en 2ᵉ année, que la fiche
    du programme exclut.
12. **L'arabe de 8ᵉ** attendait des pages du manuel `101808`, dont les trois tomes dépassent la
    limite du connecteur Drive. Les trois tomes sont au Drive en morceaux depuis le 2026-12-24 et
    se lisent en session (skill `campagne`, étape 3) : ce point n'attend plus le propriétaire, la
    relecture est un travail de session.
13. **Éducation islamique du primaire — points de fond.** **Réglé le 2026-12-27** sur les pages des
    guides officiels de l'enseignant (1ʳᵉ à 4ᵉ) : le compte des versets affiché est celui des
    guides, le texte suit la lecture de Qālūn, le tayammum complet est au cours de 3ᵉ, le qunūt et
    la position assise reprennent le texte du guide. **Formule du rukūʿ en 3ᵉ : tranchée par le
    propriétaire le 2026-12-27**, le cours suit le guide de 3ᵉ, « سبحان الله العظيم ». Les guides de
    5ᵉ et de 6ᵉ écrivent « سبحان ربي العظيم » : l'écart entre années vient des documents officiels,
    ce n'est pas une erreur à corriger. Une session ne tranche pas un point religieux : quand les
    documents officiels diffèrent, elle le constate et le demande.
14. **Lecture du gel pour le contenu** : la décision du 2026-12-02 dit que le contenu ne reçoit que
    de la qualité, et `STATUS.md` § 6.0 limite à deux les campagnes ouvertes ; le 2026-12-12, six
    PR de contenu neuf sont ouvertes au dépôt privé (la priorité du Bac qui les ordonnait est supprimée
    depuis le 2026-12-12, § 6.1). **Tranché le 2026-12-25** : en déclarant le mode run, le propriétaire
    a choisi huit couples de contenu neuf ; les campagnes continuent sur les couples qu'il choisit.

Le détail des points 10 à 13 est au rapport privé (`corpus-justesse.md` § 4 et § 5).

### D. Produit et langue

15. **Déconnexion** : sur l'appareil seul, ou sur tous (`fiabilite-connexion.md`, F12).
16. **Pages légales en arabe et en anglais** — recommandation : les traduire, « la version
    française fait foi ».
17. **Nom arabe de « La Forge »** — recommandation : « المَسبك » et le verbe « صاغ ».
18. **Mécanisme de pluriel** — recommandation : après le gel, c'est du code.
19. **Lettres d'options A-B-C-D dans un exercice en arabe** — recommandation : les garder.
20. **Libellés de quête et nom des matières** : dans la langue du contenu, ou dans celle de
    l'interface (`parcours-affichage.md` § 8 ; `langue-interface.md` § 6.8). Pour les matières, la
    seconde réponse demande des noms traduits au dépôt privé, puis une migration additive.
21. **Langue d'un visiteur sans préférence enregistrée, et traduction des textes de
    référencement** (restes de #1228).
22. **Périmètre par défaut du rapport parent** (`performance.md` § 9, S2-07).
23. **« Améliore ton arabe »** : le parcours est publié sans aucune matière ; aucun élève n'y est
    inscrit (lecture de la prod, 2026-12-12). L'application ne le propose plus (#1460), mais son
    statut en base n'a pas changé. Recommandation : le repasser en « bientôt » jusqu'à sa première
    matière.

Les points 16 à 19 sont détaillés dans [`langue-interface.md`](./stabilisation-2026-12/langue-interface.md) § 5.

### E. Plateforme et dépendances

24. **Offre Supabase** : rester en offre gratuite, ou payer — ce qui apporterait le refus des mots
    de passe compromis, des sauvegardes côté plateforme et une base plus grande. À trancher avec la
    taille de l'instance (`performance.md`, S2-04).
25. **Montées majeures** : Node 26 (#1387) et TypeScript 7 (#660). Recommandation : reporter après
    le gel, chacune dans une PR isolée (`exploitation-run.md`, Reprise 7).
26. **#937** — recommandation : fermer ; il n'en reste que le point suivant.
27. **Prix du rachat de série (A16)** : il couvre 53 % des jours manqués pour une cible de 20 %.
    Desserrer le seuil ou renchérir (`STATUS.md` § 6.2).
28. **Un déclencheur externe pour les gardes** (au lieu du planificateur de GitHub) —
    recommandation : pas maintenant ; le relais interne suffit tant que le dépôt bouge chaque jour.
29. **Restes de `STATUS.md` § 6.2** : l'exercice de portabilité (étude 25, lot 7), les trois
    gabarits d'e-mail français à coller dans la console Supabase, les démarches externes (études 23
    et 24).

### F. La décision qui clôt le chantier

30. **Déclarer le mode run** — **fait le 2026-12-25** : inscrit dans `STATUS.md` § 1 et au journal
    des décisions. Restent au propriétaire les gestes des points 1 à 3, qui lèvent deux des trois
    réserves (§ 4.3).

## 8. Ce qui reste aux sessions, dans l'ordre

Ce qui reste **en contenu** (chapitres, fiches, anciens examens) n'est pas ici mais au § 6.1 : il
n'a pas d'ordre.

État au 2026-12-19, sans rien ouvrir de neuf. Ce que seul le temps montrait est constaté : le
nightly est vert chaque nuit depuis le 2026-12-13 (#1468 refermée le 2026-12-12), les sauvegardes
n'ont jamais laissé plus de 15 h 20 d'écart, aucune issue `sauvegarde-perimee` ne s'est ouverte.

1. **Vague 2 de justesse** : les audits complets, dans l'ordre révisé du § 6 (l'usage mesuré
   d'abord) ; rang 1 fait le 2026-12-19, rang 2 (maths de 9ᵉ) fait le même jour en deux sessions, sauf le chapitre 20, qui est le prochain pas ; hors-programme rangé le 2026-12-22 (§ 7, point 10) ; une seule session coûteuse à la fois (§ 7, point 9).
2. **Les constats `content-audit` ouverts au dépôt privé** (privé#989 à privé#1001) et privé#979.
3. **Exploitation** : une alerte de fraîcheur de la sauvegarde qui ne dépende pas des Actions du
   dépôt privé (`STATUS.md` § 8, L-16) ; la même redondance sur `pat-expiry-watch` ; le dump
   d'avant-migration vers le dépôt privé ; une relance bornée du démarrage de la base dans
   `db-tests.yml` (`exploitation-run.md`, Reprise 2, 4 et 6).
4. **Parcours et affichage** : texte coupé sur trois écrans connectés (carte des duels, titre du
   chapitre voisin dans le cours, noms des articles de la boutique) et bulle d'aide flottante à
   360 px (`parcours-affichage.md` § 9) ; donner du contenu en base TEST aux 17 parcours vus « page
   seulement » ; palier connecté réel de la matrice d'authentification.
5. **Langue** : les restes mineurs de `langue-interface.md` § 6.8 (repli français du mode Rappel,
   un mot en dur dans un message de liaison de compte, deux doutes de traduction en arabe).
6. **Performance** : INP de la quête connectée (`performance.md` § 9 et § 10) ; tout ajout au chunk
   `index` doit être compensé ailleurs (242,97 Ko pour 244 depuis #1481, qui a repris un Ko à `vendor-react` pour absorber rolldown 1.2.19 ; la somme des deux plafonds reste 456).
7. **Lisibilité du corpus** : captures à 360 px par matière ; `overflow:check` et `manuel:check`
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
