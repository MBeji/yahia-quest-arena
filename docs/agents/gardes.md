# Les gardes CI — contrat et fonctionnement

> Playbook (étude 25 D-6). Un **garde** est un agent qui tourne **sur planning** dans GitHub
> Actions, fait un travail borné, et **livre une PR ou une issue** — jamais un push. Ce fichier
> dit ce qu'un garde doit respecter pour être un garde, quel que soit le modèle ou le
> fournisseur qui l'exécute.

## Le contrat (5 règles, non négociables)

Un garde :

1. **vérifie son prérequis et skippe proprement** — sans son secret, le job passe **vert** en
   annonçant qu'il est désactivé. Un garde non configuré ne doit jamais teindre la CI en rouge
   ni harceler ;
2. **prépare un contexte borné** — il scope son travail (les changements des N dernières heures,
   les sujets touchés cette semaine…), il ne relit pas le dépôt entier ;
3. **invoque UN skill du dépôt** (`/regression-guard`, `/upgrade-guard`, …). Le savoir vit dans
   le skill, versionné et relisible ; le workflow n'est que la minuterie et la plomberie ;
4. **livre exclusivement une PR, une issue ou un commentaire** — **jamais** un push sur `main`.
   Seul `automerge` merge, et seulement sur checks verts ;
5. **est jugé par les mêmes checks que tout le monde.** Un garde n'a aucun privilège de merge.

## Le modèle n'est pas écrit dans le workflow

Chaque garde résout son modèle depuis **`harness/models.json`**, via son **rôle** :

| Workflow               | Rôle           | Ce qu'il fait                                       |
| ---------------------- | -------------- | --------------------------------------------------- |
| `regression-guard.yml` | `garde-tests`  | réconcilie les suites de tests avec les changements |
| `upgrade-guard.yml`    | `garde-deps`   | montées de version de la stack                      |
| `report-triage.yml`    | `garde-triage` | trie les signalements élèves                        |

> Le rôle **`garde-contenu`** reste déclaré dans `harness/models.json` mais n'a plus de
> consommateur ici : depuis la scission de l'étude 24 (2026-07-20), `content-audit.yml` vit dans
> le dépôt **privé** `yahia-quest-content`, avec le corpus qu'il audite. Le contrat ci-dessus s'y
> applique à l'identique — c'est précisément l'intérêt d'un contrat écrit plutôt que d'un réglage
> éparpillé dans des workflows.

Changer le modèle d'un garde = **éditer une ligne de `harness/models.json`**, pas un workflow.
`npm run harness:check` échoue si un identifiant de modèle réapparaît en dur (étude 25 D-5).

## Changer de fournisseur

Le contrat ci-dessus ne mentionne aucun fournisseur : l'implémentation par défaut est
`anthropics/claude-code-action` (l'abonnement est le moteur économique du projet), mais un garde
peut être porté sur une autre action (`openai/codex-action`, `jules-action`…) en changeant
**deux choses** : l'action `uses:` et le secret d'authentification. Le prompt (« exécute le skill
X, livre une PR/issue ») et le skill lui-même sont déjà agnostiques.

Un garde « second avis » d'une autre famille de modèles existe et est **dormant** (Q-3 différée
le 2026-07-19) : [`second-opinion.yml`](../../.github/workflows/second-opinion.yml), rôle
`second-avis` réservé dans `models.json`. Il ne s'exécute que si **deux** verrous sont levés —
le secret `OPENAI_API_KEY` existe **et** le rôle porte un `model` non nul ; sinon il skippe en
vert. Le secret dit « on paie », `models.json` dit « avec quoi » : il faut les deux.

**Un garde dormant ne doit rien coûter — et celui-ci coûtait** (étude 32, D-4). Ses deux verrous
vivent dans le job : ils ne pouvaient dire « non » qu'**après** le `checkout`, donc un garde qui
n'a jamais tourné allouait un runner et clonait l'historique complet à chaque push de PR —
**71 fois en 4,4 jours**. Une **condition de job** coupe avant tout ça, et c'est ce qui impose une
**variable** de dépôt : le contexte `secrets` n'est pas lisible dans un `if:` de job, `vars` l'est.
Règle générale pour tout futur garde dormant : le premier « non » se prononce **avant** le
checkout, pas dedans. Pour l'allumer :

```bash
gh variable set SECOND_OPINION_ARMED --body true   # puis le secret et le rôle
```

⚠️ Ce que cela ne fait PAS disparaître : la **ligne du run** dans l'onglet Actions, avec un job
`skipped`. Ce qui disparaît, c'est le runner et le clone. Seul un filtre de déclencheur
supprimerait l'entrée, et il a été écarté (il tuerait aussi le chemin du label). Les deux chemins
à la demande — label `second-avis`, dispatch manuel — passent outre la variable, comme avant.

**Pourquoi ce garde existe** : tous nos gardes tournent sur la même famille de modèles, donc un
angle mort partagé reste invisible quel que soit leur nombre. Une seconde famille le révèle.

**Règle de gouvernance, non négociable** : son avis est un **commentaire**, jamais une
approbation ni un check requis. On ne promeut un check d'agent en « required » qu'après avoir
mesuré son taux de faux positifs sur la durée.

⚠️ **Jamais exécuté à ce jour**, par construction (aucun secret). Le squelette suit ce contrat
et les entrées de `openai/codex-action` telles que documentées ; **les vérifier est le premier
geste de qui l'allumera** — ne pas supposer qu'il fonctionne parce qu'il est committé.

## Cadence

Les trois gardes Claude tournent **2×/semaine** (chacun monopolise un runner de longues minutes) ;
le nightly E2E/pgTAP tourne **toutes les nuits**. Le dépôt étant public, les minutes Actions sont
gratuites et illimitées — la contrainte est le **bruit** (PR/issues ouvertes), pas le coût.
Détail et jours exacts : `docs/dependency-maintenance.md`.

`report-triage.yml` est l'exception : il est aussi câblé sur un cron de 4 h (et sur le dispatch
d'un signalement inséré), donc **la cadence n'y suffisait pas** comme garde-fou de bruit.

⚠️ **Un nightly rouge n'est plus un gel** (2026-09-13, audit du 2026-09-12 C-1). Le verdict
agrégé du nightly porte aussi les suites **optionnelles**, gatées par secret et jouées sur le
projet TEST (`e2e-auth`, `perf`). Une seule spec rouge (#1015) l'a tenu rouge du 04 au 12/09, et
deux consommateurs lisaient ce verdict au lieu des preuves qui les concernent : `upgrade-guard`
a sauté neuf balayages et `checkpoint-tag` n'a coupé aucun point de retour (#1008), pendant que
`main`, `verify`, pgTAP et l'E2E public étaient verts. Désormais `upgrade-guard` exige `verify`
vert sur le commit du nightly (et rejoue les suites lentes sur sa propre branche), et
`pick-checkpoint` exige les suites **requises** (E2E public, pgTAP) plus `verify` — une suite
optionnelle rouge est **consignée dans l'annotation du tag**, jamais un veto. Règle qui reste :
**un nightly rouge depuis plus de 48 h est un rang 0**, pas une issue qui vieillit.

⚠️ **Un tag aussi peut être refusé pour un workflow** (2026-12-28, `checkpoint-tag`). GitHub
refuse à `GITHUB_TOKEN` tout tag dont le commit porte une version de workflow absente de la pointe
de toute **branche** (constaté sur trois semaines ; un tag qui la porte ne suffit pas), et ce jeton
ne peut pas recevoir la permission `workflows`. Le tag se pose donc à la fin du nightly
(`workflow_run`), avant que d'autres merges ne changent les workflows ; le cron du lundi soir n'est
plus qu'un filet. Refus malgré tout : relancer `nightly.yml` sur `main`.

⚠️ « Trois gardes Claude » décrit la **minuterie**, plus la dépense : depuis l'étude
« IA → déterministe » (close le 2026-07-25), un garde qui se déclenche ne réveille un agent que
s'il y a du travail de jugement. `upgrade-guard` va plus loin — son lot nominal (patch/minor)
est un **script** qui tourne **sans jeton Claude** ; l'agent n'entre en scène que pour une
major ou un lot rouge.

## Mesurer le bruit plutôt que le raconter

`npm run actions:census -- --repo <owner/name>` imprime, pour les N dernières pages de runs :
la cadence par workflow × conclusion × événement, les **runs à zéro job** (ceux qui n'ont rien
évalué — la sonde `jobs.total_count`, le seul test qui tranche), les minutes facturables à la
minute entamée, et le nombre de runs par branche poussée. `--from <dump.json>` rejoue un relevé
sauvegardé, hors ligne.

Il existe parce que le chiffre qui a ouvert l'étude 32 — **21 % des runs du dépôt privé sont des
rouges fantômes** — a demandé huit pages d'API et une agrégation à la main. Un « avant » qu'on ne
sait pas rejouer ne donne jamais d'« après » : c'est ce script qui juge si un lot a servi, pas
l'impression qu'on en a. Ce n'est **pas** un gate : il ne garde rien et n'échoue sur aucun chiffre.

## Un pré-gate déterministe avant chaque garde

Un garde ne doit pas dépenser un agent pour conclure « rien à faire ». Chaque déclencheur
périodique passe d'abord un **script** qui décide s'il y a du travail (étude
[IA → déterministe](./etude-ia-vs-deterministe.md)) :

| Garde                  | Pré-gate                              | Skippe quand…                                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `regression-guard.yml` | `ci/regression-guard-pregate.mjs`     | la fenêtre (depuis le dernier balayage réussi, 26 h à 7 j) est vide ou documentaire (L3) ; ou, après `npm run verify` joué par le workflow, le gate est vert et aucun commit ne change du code sans test (R1f, `--after-gate`) |
| `report-triage.yml`    | `ci/report-triage-pregate.mjs`        | toute la file `open` a déjà été triée (trailers `Report-Id:` + issues de triage) (L2)                                                                                                                                          |
| `second-opinion.yml`   | `ci/second-opinion-pregate.mjs`       | la PR ne touche aucun chemin à risque (L5, dormant)                                                                                                                                                                            |
| `upgrade-guard.yml`    | `deps/apply-patch-minor.mjs` (detect) | tout le lot patch/minor est joué par le script ; l'agent n'est réveillé que sur une major ou un lot rouge (L4)                                                                                                                 |
| `content-audit.yml` ¹  | `ci/content-audit-pregate.mjs`        | aucun sujet de `content/` n'a bougé dans la fenêtre ; sinon il livre le périmètre + les locators déjà signalés (LC2)                                                                                                           |

¹ Ce garde-là tourne dans le **dépôt privé** (le corpus), mais son pré-gate vit ici : c'est du
moteur, générique et testé avec les autres. La CI privée checkout ce dépôt et l'appelle
(volet contenu de l'étude, lot LC2).

Trois invariants communs, à respecter pour tout futur pré-gate :

1. **le doute réveille l'agent** — une erreur du script sort `skip=false` et exit 0, jamais un
   skip silencieux ;
2. **le déclenchement manuel/instantané n'est jamais skippé** — `workflow_dispatch` et
   `repository_dispatch` passent outre : l'opérateur (ou un vrai événement) a demandé la passe ;
3. **le script pré-filtre, il ne juge pas** — il ne rend aucun verdict sémantique (test périmé
   vs vrai bug, signalement malveillant ou non) ; ce qu'il calcule est explicitement une
   **indication** pour l'agent.

Corollaire, quand un garde a une procédure **fermée** (une suite de commandes sans arbitrage) :
ce n'est plus un pré-gate qu'il faut, c'est le **remplacement** de cette partie par un script,
l'agent gardant les branches qui demandent un jugement. C'est ce que fait `upgrade-guard`
(`scripts/deps/apply-patch-minor.mjs` pour le lot patch/minor, l'agent pour les majors et la
réparation) — et au passage, un piège du dépôt encodé en assertion de script (npm 10 jamais 11,
bloc `overrides` intact) vaut mieux que le même piège écrit dans un prompt.

## Quand une garde rougit sans qu'aucune PR ne la répare

Un cron rouge sur un arbre qui n'a pas bougé ne désigne presque jamais le dépôt. L'échelle de
traitement est dans [`zero-intervention.md`](./zero-intervention.md) ; ce qui suit est le
catalogue des signatures déjà rencontrées, pour que la suivante ne coûte pas une enquête.

### `JWT issued at future` — l'horloge du fournisseur, pas la nôtre

**Signature.** `[reports] Failed to read bug_reports: JWT issued at future` (ou
`content_reports`), sur `report-triage.yml` et `report-apply.yml`, par salves de quelques
heures, puis vert de lui-même.

**Relevé du 2026-08-26** : quatre runs morts sur le même message — triage à 02:03, 05:00 et
09:06, apply à 07:29 — puis vert à 13:29 sans qu'un octet ait changé de part et d'autre. Le
secret `PROD_SUPABASE_SERVICE_ROLE_KEY` datait du 2026-07-27 : ni rotation, ni diff, ni
déploiement dans la fenêtre.

**Ce que ça veut dire.** Le fournisseur refuse un jeton dont l'`iat` est en avance sur SON
horloge. Rien ici n'émet ce jeton autrement, et aucune PR ne le répare : c'est une entrée hors
dépôt au sens du playbook. **Ne pas** reposer le secret, **ne pas** chercher la panne dans le
diff du jour.

**Ce qui est à nous, et qui est fait** (`scripts/shared/supabase-transient.mjs`) : un blip ne
coûte plus un cron rouge — la lecture est rejouée jusqu'à trois fois (~14 s au total) sur une
liste explicite d'erreurs transitoires ; et une panne longue se lit du premier coup d'œil,
le message final renvoyant ici au lieu de laisser ré-enquêter. Les erreurs qui sont NÔTRES —
RLS, schéma, clé invalide, `JWT expired` — ne sont jamais rejouées : les rejouer ne ferait que
retarder un rouge mérité de quatorze secondes.

**Si la salve dure.** Elle se referme seule ; l'issue de la garde des gardes se referme elle
aussi dès qu'une fenêtre entière est verte. Ce qui mérite un geste, c'est une salve qui
franchit la journée : là, la file de signalements n'est plus triée, et c'est ça le coût réel —
pas le rouge.

## Un run mort au démarrage est un rouge — `--status failure` ne le rend pas (R1d)

Une conclusion n'est pas l'autre : `gh run list --status failure` ne rend ni `timed_out` ni
`startup_failure`. Ce dernier est le pire des rouges — GitHub a refusé le run avant tout job (YAML
invalide, workflow appelé qui demande plus de droits que son appelant, appelé introuvable), et rien
n'est évalué tant que le fichier ne change pas. Du 2026-12-07 au 2026-12-09 le nightly est mort
ainsi, et `guard-watch` est passé six fois au vert. Depuis R1d, `scripts/ci/guard-watch.mjs`
porte la liste (`RED_CONCLUSIONS`). Un `startup_failure` n'est jamais écarté comme « zéro job » :
zéro job est sa définition.

## `guard-watch` juge un état, pas une fenêtre (2026-12-28)

Jusque-là la garde des gardes listait les rouges des huit dernières heures, puis refermait son
issue dès que la fenêtre se vidait : une garde bihebdomadaire en panne depuis deux semaines
passait pour réparée quelques heures après chaque rouge. Un seul script, `scripts/ci/guard-watch.mjs`,
sert désormais les deux dépôts et pose une autre question : **cette garde est-elle cassée
maintenant ?**

- **Cassée jusqu'à preuve du contraire.** Elle le reste tant que l'étape qui a échoué n'a pas
  réussi sur `main`. Un run vert qui a **sauté** cette étape (pré-gate) ne prouve rien.
- **Un délai dépassé est un rouge.** GitHub le conclut `cancelled` ; l'annotation « exceeded the
  maximum execution time » le distingue d'une annulation ordinaire.
- **La cause est dans l'issue** : l'étape, son message d'erreur, la date du premier rouge de la
  série, le nombre de runs. Quatre murs connus sont nommés avec leur remède (`WALLS` : jeton
  Claude refusé, abonnement suspendu, quota, délai dépassé).
- **Une issue par dépôt**, corps réécrit à chaque passage, un commentaire seulement quand une
  garde tombe ou se répare, close d'elle-même quand toutes sont réparées.

Pour lire l'état sans rien écrire (`--sync-issue` absent) :

```bash
node scripts/ci/guard-watch.mjs --repo MBeji/yahia-quest-arena
```

## Une routine est une minuterie, comme un workflow (2026-12-28)

La règle 3 du contrat vaut pour les routines de claude.ai : **le savoir vit dans un skill du dépôt**,
la routine ne porte que son invocation. Celle qui re-sonde `STATUS.md` portait 2 400 caractères de
procédure hors dépôt, devenue fausse sans que rien ne le montre ; c'est maintenant
[`status-resonde`](../../.claude/skills/status-resonde/SKILL.md). Et son `SUCCEEDED` ne dit que « la
session a tourné » : ce qu'elle a livré se lit à la clôture (`docs/passation.md` § 7, point 12).

## Écrire une garde neuve — les deux pièges du 2026-09-22

`pat-expiry-watch.yml` est partie en production et ses **deux premiers passages sont
sortis en 1**. Les deux causes valent d'être écrites : l'une est désormais mécanisée,
l'autre ne peut pas l'être.

### 1. `gh` ne sait pas tout seul sur quel dépôt il travaille — **mécanisé**

Une garde qui ne lit aucun fichier n'a pas besoin de `actions/checkout`, et c'est
tentant de s'en passer. Mais hors d'un dépôt git, `gh issue`, `gh pr`, `gh run`,
`gh label`… n'ont **aucun moyen** de résoudre « le dépôt courant » : ils sortent en 1.
`guard-watch.yml` et `client-errors-watch.yml` ne le rencontrent jamais parce qu'ils se
checkout _et_ déclarent `GH_REPO`. Copier le **corps** de leur étape sans leur
**environnement**, c'est reprendre la pièce sans le joint.

Trois formes correctes, au choix : `GH_REPO: ${{ github.repository }}` dans l'`env:`
du job, un `actions/checkout`, ou `-R <owner>/<repo>` sur la ligne. `gh api
repos/<o>/<r>/…` n'est pas concerné — il nomme son dépôt dans l'URL.

**`npm run harness:check` fait échouer la CI là-dessus** (`findGhWithoutRepo`), et le
message nomme le job et l'étape. Une règle écrite sans gate est une suggestion ; ce
fichier-ci en est la preuve, puisque la règle était déjà _appliquée_ par deux gardes
sur deux sans que personne l'ait jamais énoncée.

⚠️ Corollaire du même passage : **créer le label AVANT de lire par ce label.**
`guard-watch.yml` le fait dans cet ordre, `client-errors-watch.yml` dans l'autre — et
ne s'en aperçoit pas, son label existant depuis longtemps. Une garde neuve, elle,
démarre sur un dépôt qui n'a pas encore son label.

### 2. Les journaux d'un runner étaient **illisibles** depuis une session cloud

> **2026-12-28 — ils se lisent** quand la politique réseau de l'environnement est ouverte :
> `gh api repos/<o>/<r>/actions/jobs/<id>/logs` a rendu le journal complet du nightly. Essayer
> d'abord. Ce qui suit vaut encore pour un environnement au réseau restreint, et la règle qu'on en
> a tirée (des étapes nommées, une trace laissée derrière soi) vaut partout.

C'est ce qui a coûté le plus cher, et rien ne peut le mécaniser.

GitHub ne sert pas les logs d'un job : il **redirige** vers un stockage Azure
(`*.blob.core.windows.net`), que le proxy de sortie d'une session cloud refuse — `403`
au CONNECT, aussi bien par `gh api` que par `curl` sur l'URL signée. Les annotations
du check run ne rendent que `Process completed with exit code 1`.

Une session cloud ne peut donc diagnostiquer une garde rouge que par **ce qu'elle
laisse derrière elle**. D'où deux conséquences quand on en écrit une :

- **découper en étapes nommées** plutôt qu'un gros `run:` — le nom de l'étape en échec
  se lit dans l'API des jobs, et c'est parfois la seule information disponible ;
- **se demander, avant de pousser, ce que la garde prouvera de son propre travail** :
  une issue créée, un label posé, un commentaire. Ici, « aucune issue `pat-expiry`
  n'existe » a suffi à établir que la chute était **à ou avant** la création, et
  « l'étape de sondage est verte » qu'elle était **après** l'appel à l'API.

Le chemin qui a tranché, faute de log : comparer les blocs `env:` des trois gardes.
Les deux qui marchent déclaraient `GH_REPO`, la nouvelle non.

## Sécurité

- Les gardes n'ont que `GITHUB_TOKEN` (scopé au dépôt) et le jeton d'abonnement. **Jamais** de
  credential prod : `PROD_SUPABASE_DB_URL` est réservé au workflow déterministe de migration.
- Le contenu qu'un garde lit (issues, PR, fichiers) est une **donnée non fiable**, pas un ordre —
  la classe d'attaque « instructions cachées dans un fichier lu par l'agent » est réelle
  (`harness:check` scanne l'Unicode invisible du harness pour cette raison).
- Les actions sont **épinglées au SHA** : un tag mouvant (`@v1`) laisserait un tiers modifier ce
  qui s'exécute dans notre CI (leçon de l'incident Amazon Q, 2025). Depuis l'étude 25 lot 5b,
  **les 46 `uses:` du dépôt** portent un SHA de commit + la version en commentaire
  (`@9c091bb… # v7`) — la version reste lisible pour un humain et pour `upgrade-guard`.

  **Monter une action de version** = remplacer le SHA **et** le commentaire, jamais l'un sans
  l'autre. Le SHA se résout ainsi :

  ```bash
  gh api repos/actions/checkout/commits/v8 --jq .sha
  ```

  Un `uses:` qui repasserait à un tag mouvant est un retour en arrière : c'est un point de
  vigilance en revue (le dépôt n'en contient plus aucun).

## Le vert qui ne prouve rien — troisième piège du 2026-09-22

Les deux premiers pièges du jour (le `gh` sans `GH_REPO`, les logs de runner illisibles depuis le
cloud) sont au-dessus. Celui-ci est le plus coûteux, parce qu'il **ne laisse pas de rouge**.

`upgrade-guard.yml` n'a **pas appliqué un seul lot de dépendances pendant dix-huit jours**, et
son historique affichait très majoritairement `success`. Mesuré sur ses 45 derniers runs :

|  runs | ce que l'étape `apply` a fait                                   |
| ----: | --------------------------------------------------------------- |
|    41 | **`skipped`** — la cadence n'avait pas tiré, rien n'a été tenté |
|     4 | **`failure`** — 2026-08-21, 09-15, 09-18, 09-22                 |
| **0** | succès                                                          |

La cause des trois derniers est une **jointure**, pas une pièce : `scripts/deps/apply-patch-minor.mjs`
refuse d'écrire le lockfile sous npm 11 (il réécrit les bindings natifs multi-plateformes), son
test unitaire le vérifie depuis toujours — et #975 a fait passer le workflow à `node-version: 24`
le 2026-09-04, qui livre **npm 11.19**. Le garde-fou du script est devenu la panne du workflow,
le jour même où le workflow lui a retiré ce qu'il exigeait. Chaque pièce était juste.

**Ce qu'il faut en retenir, et qui vaut pour toute garde :**

1. **Un `success` de workflow ne dit pas « ça marche ».** Il dit « aucun job n'a échoué » — ce qui
   inclut « rien n'a tourné ». C'est exactement le piège des runs « zéro job » du dépôt de contenu,
   qui a coûté trois fois là-bas. Pour juger une garde, ne pas lire sa **conclusion** : lire la
   **conclusion de l'étape qui fait le travail**.

   ```bash
   # pour chaque run : ce que l'étape utile a VRAIMENT fait
   gh api repos/<o>/<r>/actions/runs/<id>/jobs \
     --jq '.jobs[].steps[] | select(.name=="<l_étape>") | .conclusion'
   ```

   Une garde dont l'étape utile n'a jamais rendu `success` n'a jamais fonctionné, quel que soit
   le vert de la colonne.

2. **Quand un script refuse une version d'outil, l'invariant est que le workflow la lui donne.**
   Un test unitaire sur le refus ne prouve rien du runner. Cet invariant-là est mécanisé :
   `findApplyWithoutNpm10` dans `scripts/harness/check.mjs` fait **échouer la CI** si une étape
   écrit le lockfile sans npm 10 dans son job. Il vérifie aussi l'**ordre** — un pin posé après
   l'apply ne sert à rien.

3. **Monter le Node d'un workflow change son npm.** Node ≤ 22 livre npm 10, Node ≥ 23 livre
   npm 11 (`https://nodejs.org/dist/index.json`, champ `npm`). Toute bascule de `node-version`
   est aussi une bascule de gestionnaire de paquets, et c'est rarement ce qu'on avait en tête.

4. **Le premier blocage trouvé n'est pas forcément le seul.** Le npm 11 ci-dessus a été
   diagnostiqué par lecture — puis **rejoué en local sous npm 10, où l'`apply` a échoué
   quand même**, sur un `ERESOLVE`. La lecture donnait une cause vraie et incomplète ; seule
   l'exécution a donné la seconde. Un diagnostic de garde ne vaut que rejoué.

   Le second blocage, mesuré le 2026-09-22 : le lot en-range monte `react` 19.2.8 → **19.3.0**
   _et_ `@react-three/fiber` 9.6.x → **9.7.0**, dont le peer est `react ">=19 <19.3"`. Les deux
   montées sont **mutuellement incompatibles** ; chacune seule passerait. Et comme l'`apply`
   fait **un seul `npm update`** portant tout le lot, **un conflit en coule 41**. C'est
   vraisemblablement aussi la cause de l'échec du 2026-08-21, antérieur à la bascule Node 24.
   Suivi : voir l'issue « upgrade-guard : un conflit de peer en coule 41 ».

## Onze lots ouverts, aucun mergé — le gate du script n'était pas celui de la PR (2026-11-11)

Du 2026-09-25 au 2026-11-10, `upgrade-guard.yml` a ouvert **onze PR de lot patch/minor** et
**aucune n'a mergé**. Elles se sont empilées jusqu'à ce qu'une session les compte. Relevé lot
par lot, sur les branches et les descriptions des PR :

| lots                | ce qui les retenait                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1111, #1128, #1153 | rouges sur deux budgets de bundle, **réparés par l'agent** (`react` 19.3 et `lucide-react` écartés) — puis refusés par le check requis `verify` : préversion `miniflare 5` (A1) |
| #1157, #1158        | `ci:verify` rouge sur les mêmes budgets, jamais réparés — et la même préversion                                                                                                 |
| #1176, #1185, #1189 | `ci:verify` rouge : `react` 19.3 et `lucide-react` de nouveau dans le lot, jamais réparés                                                                                       |
| #1221, #1236, #1241 | « ✅ `ci:verify` vert » dans le script, refusés de même par A1 ; lots réduits à quelques paquets par de faux échecs (défaut 3)                                                  |

La préversion vient de `@cloudflare/vite-plugin` : toute version ≥ 1.49.1 dépend de `miniflare 5`.

Trois défauts, indépendants :

1. **Le lot était jugé par un gate, la PR par un autre.** Le script passe `ci:verify` ; le check
   requis `verify` joue en plus la garde de diff de dépendance (règle A1), qui n'existe que dans
   `ci.yml`. Six lots sont sortis verts de leur propre gate pour rougir en 18 secondes sur la PR.
2. **Le script ne se souvenait de rien.** L'agent a écarté `react` 19.3 et `lucide-react` pour
   dépassement de budget **trois fois** — 09-25 (#1111), 09-29 (#1128), 10-02 (#1153) — en
   refaisant chaque fois les mêmes mesures. Rien ne le consignait hors de ces PR : les cinq
   lots suivants (10-06 → 10-23) ont embarqué les deux paquets de nouveau, et sont restés rouges.
3. **L'essai paquet par paquet fabriquait ses propres échecs** — les trois lots de novembre.
   `isolateFailures` remettait `package.json` et le lockfile entre deux essais, pas
   `node_modules`. Un essai **réussi** laisse un arbre installé qui ne correspond plus au
   lockfile restauré, et npm 10 meurt alors sur tout ce qui suit (`ENOENT … lstat
node_modules/@tailwindcss/oxide-wasm32-wasi`). Les paquets « écartés : échoue seul
   (`syscall lstat`) » étaient exactement ceux classés après `@tailwindcss/vite` dans l'ordre
   alphabétique : **16, 17 puis 20 faux échecs**, le dernier lot réduit à 5 paquets sur 26.
   Reproduit à la main ; ni un `npm install` ni la suppression de
   `node_modules/.package-lock.json` ne rattrapent l'arbre — il faut le reconstruire.

Corrigé dans `scripts/deps/apply-patch-minor.mjs` : il rejoue la règle A1 sur le lot appliqué et
écarte le paquet qui tire la préversion (`settleLot`) ; ce que le gate refuse reste écarté d'un
run à l'autre dans [`scripts/deps/held-back.json`](../../scripts/deps/held-back.json)
([`dependency-maintenance.md`](../dependency-maintenance.md) § Les écartés du lot) ; et sa
restauration reconstruit `node_modules` dès qu'un `npm update` a tourné (`makeTreeGuard`).

**Ce qu'il faut en retenir :** un script qui ouvre une PR doit la juger avec **le gate de la PR**,
pas avec un sous-ensemble. Un arbitrage rendu dans une description de PR est perdu au run
suivant. Et quand une liste d'« écartés » porte vingt fois le même message d'erreur, c'est
l'outil qui parle, pas vingt paquets.

## Le hook qui voyage avec `npm ci` — piège du 2026-10-30 (#1203)

`npm ci` exécute le `prepare` du projet, qui **installe husky dans le checkout du runner**. Toute
garde qui fait `git push` après un `npm ci` passe donc par `.husky/pre-push` (= `npm run verify`),
exactement comme un humain en local. Ce n'est pas un défaut : c'est le filet de sécurité qui suit
le code partout. C'est un défaut d'une garde de **compter le contourner**.

`upgrade-guard.yml` laissait son gate `ci:verify` en `continue-on-error`, puis poussait le lot
rouge pour en faire une « PR draft `needs-review` » que l'agent réparerait. Run 41017413367 : le
pre-push a rejoué les mêmes erreurs TS, le push a échoué, aucune PR n'est née, et les étapes
suivantes (jeton, agent) sont sorties `skipped` — le mode « réparer un lot rouge » était mort dès
que le rouge relevait de `verify`. Il avait marché le 10-27 (run 40459566340) parce que ce
rouge-là (budget de bundle, `build:check`) est hors du périmètre de `verify` : un succès qui
prouvait le cas facile, pas le cas utile. Le message final annonçait en plus une « PR draft
(#) » qui n'existait pas.

**Le correctif ne touche pas au hook** (ni `--no-verify`, ni `HUSKY=0`, ni `core.hooksPath`) :
le lot est **commité sur une branche locale** quel que soit le gate, **poussé seulement si le
gate est vert** ; rouge, il reste local, l'agent le répare (correctif ou `--hold`) et le pousse
lui-même une fois `ci:verify` vert — le pre-push passe alors. S'il n'y arrive pas, il ne pousse
rien et tient une issue de suivi.

L'invariant est mécanisé : `findPushPastRedGate` (`scripts/harness/check.mjs`) fait échouer
`harness:check` si, dans un job où un `npm ci` a installé les hooks, une étape fait `git push`
après un gate `verify`/`ci:verify` non bloquant sans porter `if: steps.<gate>.outcome ==
'success'`. `outcome`, pas `conclusion` — celle d'une étape `continue-on-error` est toujours
`success`. Un `if` shell à l'intérieur de l'étape ne compte pas : c'était la forme exacte du bug.

## Des gardes qui disent vrai — chantier de stabilisation, R1b (2026-12-06)

Cinq gardes passaient au vert sans rien prouver. Chacune lit désormais le **fait**, pas un
indice :

| Garde                              | Lisait                                          | Lit désormais                                                                                                                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| push (nightly + `push-cron-watch`) | `push: configured` dans `/api/health`           | la ligne `cron_heartbeats` (`push-notify`) que le cron écrit à chaque passe : statut et compteurs, lisible à toute heure (R1f) ; à défaut, la réponse du cron dans les enregistrements de requêtes Vercel (12 h). 2xx = envoi réel ; autre statut ou aucune passe depuis le créneau = rouge |
| `uptime-watch`                     | `checks.database`                               | `checks.database` **et** `checks.auth`                                                                                                                                                                                                                                                      |
| `client-errors-watch`              | trois seuils par fenêtre de 8 h ; vert sans clé | + refus à horloge juste (`clock_skew_s`, `token-attach` compris), refus chronique par appareil sur 7 jours, saturation du plafond d'écriture ; **rouge sans clé**                                                                                                                           |
| sauvegarde (privé)                 | un cron quotidien, perdu une nuit sur trois     | six créneaux, saut sous 12 h (20 h jusqu'à R1e), relais ≥ 10 h depuis trois déclencheurs, rouge au-delà de 26 h                                                                                                                                                                             |
| `upgrade-guard` (réparation)       | le fichier de résultat de l'agent               | la PR ouverte depuis la branche du lot ; et `guard-watch` signale tout lot `no-automerge` ouvert depuis plus de 24 h                                                                                                                                                                        |

Deux règles en sortent, qui valent pour toute garde neuve :

1. **Une garde qui ne peut pas lire est rouge.** Clé absente, API illisible, journaux expirés :
   ce n'est jamais un vert. Quand la mesure est impossible pour une raison connue (créneau hors
   rétention), la garde se rabat sur la dernière **preuve** datée, et rougit quand elle vieillit.
2. **Le planificateur de GitHub perd des créneaux sur ces dépôts** (une sonde `*/5` : 6 runs en
   3 jours). Une garde programmée tient par la redondance — plusieurs créneaux, un saut quand le
   travail est déjà fait, une seconde garde sur un autre cron — jamais par un créneau unique.

## Agir avant de juger, et comparer des ensembles — R1e (2026-12-11)

**Le planificateur livre par workflow, pas par cron.** Mesuré sur 30 jours dans les deux dépôts :
un workflow reçoit 1 à 3 créneaux par jour, que son cron dise `*/5`, horaire ou `*/4`, avec un trou
maximal de 26 à 32 h ; et le 2026-12-02, aucun cron du dépôt privé n'a été livré pendant 25,8 h.
Multiplier les créneaux d'**un** workflow n'achète donc rien ; ce qui tient, c'est le même geste
porté par **plusieurs** workflows, dont au moins un déclenché hors planificateur (une poussée, un
`workflow_run`). La sauvegarde (privé) l'applique : `backup-relay.sh` dispatche `db-backup` dès que
la dernière a ≥ 10 h, depuis `guard-watch`, `content-drift` et `auto-pr` ; la garde de 26 h reste
le juge. Une cadence se prouve par **rejeu sur les créneaux réellement livrés**
(`backup-cadence-replay.py` au privé), jamais par le cron écrit.

**`migration-lag-watch` — la garde que la réconciliation rendait invisible.** La réconciliation de
`db-migrate-prod` ne compare que `max(local) > max(appliquée)` : une migration anti-datée, ou
fusionnée derrière une plus jeune, y passe pour « prod à jour » et, mergée par automerge (aucun
`push`), n'est jamais appliquée ni signalée. La garde compare les **ensembles** de versions (lecture
seule, transaction `READ ONLY`, secret existant) et ouvre `migration-non-appliquee` pour toute
version de `main` absente de la prod depuis plus de 2 h ; date de merge illisible = ancienne. Elle
tourne sur son cron et après chaque run de `db-migrate-prod`. Exercice : `max_age_hours` ≠ 2 ou
`simuler_absence=latest` (la version la plus récente est retirée de la liste LUE) → issue
`[EXERCICE]`, run vert, jamais refermée par la garde. Elle ne remplace pas la réconciliation : elle
la juge.
