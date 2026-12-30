# Runbook — retour arrière production

> **Quand un merge ou un déploiement fait tomber la prod.** Ce fichier se lit dans l'urgence :
> les trois premières minutes sont en haut, le raisonnement en dessous.
> Compagnons : [`backup-restore-runbook.md`](./backup-restore-runbook.md) (l'axe données),
> [`ci-cd-and-branch-protection.md`](./ci-cd-and-branch-protection.md) (la chaîne qui déploie),
> [`release-tagging-policy.md`](./release-tagging-policy.md) (les tags),
> [`baseline-snapshot-runbook.md`](./baseline-snapshot-runbook.md) (poser un point de bascule).

---

## Les trois premières minutes

```bash
# 1. Geler la chaîne + revenir au déploiement production précédent (~30 s côté Vercel)
gh workflow run rollback-prod.yml -f mode=rollback -f reason="<ce qui est cassé>"

# 2. Regarder ce que ça a donné (le workflow ouvre une issue d'incident avec la suite à faire)
gh run watch "$(gh run list --workflow rollback-prod.yml --limit 1 --json databaseId --jq '.[0].databaseId')"

# 3. Vérifier : la sonde dit quel code tourne et si la base répond
curl -sL https://www.na9ranal3ab.tn/api/health

# 4. Puis à la main, ce que la sonde ne voit pas : page d'accueil, une matière,
#    un exercice soumis (un crash CLIENT laisse la sonde serveur au vert)
```

Pas de secrets Vercel configurés, ou le workflow échoue ? **Dashboard Vercel → Deployments →
le dernier déploiement vert → `…` → Promote to Production.** Puis, immédiatement :

```bash
gh variable set MERGE_FREEZE --body 1   # sinon la prochaine PR redéploie le code cassé
```

---

## Pourquoi le gel passe AVANT tout le reste

C'est la particularité de ce dépôt, et le piège n°1 d'un rollback ici. La chaîne
`push → PR → checks → merge → déploiement` est **entièrement automatique et sans geste humain**
(`auto-pr.yml`, `automerge.yml`, décision du 2026-07-12). Une PR ouverte par n'importe quelle
session merge toute seule dès que ses checks sont verts, et Vercel déploie dans la foulée.

Conséquence : **un rollback qui ne gèle pas la chaîne dure jusqu'au prochain merge.** On
remet la prod debout, et dix minutes plus tard une PR sans rapport se merge, redéploie `main`
— qui contient toujours le code fautif — et la prod retombe. Sans que personne n'ait rien fait.

Le gel est la variable de dépôt **`MERGE_FREEZE`**. À `1` :

|                                     | Effet                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `auto-pr.yml`                       | toute branche poussée ouvre sa PR en **draft**, rien ne s'arme                                             |
| `automerge.yml` (`arm`)             | désarme au lieu d'armer                                                                                    |
| `automerge.yml` (`keep-up-to-date`) | ne rapproche plus aucune PR du merge                                                                       |
| `rollback-prod.yml`                 | désarme en plus, tout de suite, les PR déjà armées (elles ne reçoivent aucun événement quand le gel tombe) |

**Exemption : `hotfix/*` et `revert/*`.** Sans elle, le gel bloquerait le correctif qui met fin
à l'incident. Ces branches passent **le même gate complet** que d'habitude — on gèle le flux
ordinaire, on n'affaiblit aucun contrôle.

### ⚠️ Le gel n'est PAS opposable — il désarme, il n'interdit pas

Constaté le 2026-07-27. Le gel agit sur **l'armement** de l'auto-merge, pas sur le ruleset :
une PR dont les checks requis sont verts reste **mergeable**. Il suffit d'un
`gh pr merge --auto` à la main pour qu'elle parte immédiatement — ce jour-là, deux PR
ordinaires (#652, #654) ont mergé pendant un gel actif depuis trois heures, sans rien
contourner d'autre que l'intention.

Ce n'est pas un trou de sécurité — le gate complet reste passé — mais c'est une garantie
**de discipline, pas de mécanisme**. Deux conséquences :

- **avant d'armer une PR à la main, vérifier l'état du gel** : `gh variable list` (ou le
  tableau du §« Vérifier l'état » plus bas). Le symptôme d'un gel oublié est trompeur : la PR
  affiche `CLEAN`, tous les checks verts, `mergeable=MERGEABLE` — et ne merge jamais, parce
  qu'`automerge.yml` la désarme derrière vous ;
- si l'on veut un gel **opposable**, il faut un check requis qui échoue tant que
  `MERGE_FREEZE=1` (et exempte `hotfix/*`/`revert/*`). Non fait à ce jour : arbitrage à
  rendre, parce que cela met un gel d'exploitation sur le chemin critique de tout merge.

---

## L'invariant à garder en tête

En régime normal : **`main` == ce qui tourne en prod.** Un rollback Vercel casse volontairement
cet invariant — la prod sert un déploiement plus ancien pendant que `main` porte encore le code
fautif. C'est un état **transitoire et surveillé** : le gel le rend sûr, le revert le referme.

> Tant que `main` ≠ prod, la seule chose qui empêche la panne de revenir est `MERGE_FREEZE`.
> Ne dégelez pas avant que le revert soit mergé.

---

## Arbre de décision

```
La prod est cassée
│
├─ On sait quel merge l'a cassée, et il est récent ?
│   ├─ OUI → levier 1 (rollback Vercel) puis levier 2 (revert git)
│   └─ NON, ou plusieurs merges depuis le dernier état sain
│           → levier 1 puis levier 3 (revenir au dernier checkpoint)
│
├─ La prod répond mais les données sont fausses / perdues ?
│      → ce n'est pas un rollback de code : levier 4 (backup-restore-runbook.md)
│
└─ Le rollback Vercel n'a rien changé ?
       → la panne n'est pas dans le code déployé : voir « Si le rollback ne suffit pas »
```

---

## Les quatre leviers

| #   | Levier                                                               | Délai                | Ce qu'il répare                  | Ce qu'il ne répare pas       |
| --- | -------------------------------------------------------------------- | -------------------- | -------------------------------- | ---------------------------- |
| 1   | **Rollback Vercel** (`rollback-prod.yml`, ou Promote to Production)  | ~30 s                | le code servi en prod            | ni `main`, ni le schéma      |
| 2   | **Revert git** (branche `revert/…`)                                  | 15–25 min (cycle CI) | l'invariant `main` == prod       | ni le schéma, ni les données |
| 3   | **Checkpoint** (`checkpoint/AAAA-Wnn`)                               | idem                 | ramène à un état **prouvé** vert | idem                         |
| 4   | **Restauration base** ([runbook dédié](./backup-restore-runbook.md)) | ~1 h                 | données / schéma                 | le code                      |

Les leviers 1 et 2 se **combinent** : 1 arrête l'hémorragie, 2 referme l'invariant. Ne vous
arrêtez jamais à 1.

---

## Procédure complète — cas nominal (un merge a cassé la prod)

### 1. Geler + rollback

```bash
gh workflow run rollback-prod.yml -f mode=rollback -f reason="crash au chargement du dashboard depuis #5xx"
```

Le workflow gèle, désarme les PR armées, note le déploiement en cours, repromeut le précédent,
revérifie que la prod répond, et ouvre une **issue d'incident** portant la checklist du reste.

Pour viser un déploiement précis plutôt que « le précédent » :
`-f target=https://na9ranal3ab-xxxx.vercel.app`.

### 2. Identifier le merge fautif

```bash
git fetch origin main
git log --oneline origin/main -10
gh pr list --state merged --limit 10 --json number,title,mergedAt,mergeCommit
```

Recoupez avec l'heure de bascule : le déploiement Vercel remplacé (l'issue d'incident le note)
porte le SHA du commit fautif.

### 3. Reverter

⚠️ **Ce dépôt squash-merge.** Les commits de `main` sont des commits ordinaires, **pas** des
commits de merge : c'est `git revert <sha>` **sans** `-m 1` (le `-m 1` échouera en disant que
ce n'est pas un merge — dix minutes perdues sous stress).

```bash
git switch -c revert/<sujet-court> origin/main
git revert <sha-fautif>            # PAS de -m 1 : squash merge
npm run verify                     # le gate local avant de pousser
git push -u origin HEAD
```

Le préfixe `revert/` est **exempté du gel** : la PR s'ouvre ready, s'arme, passe les checks
requis, merge seule et redéploie. Suivez-la jusqu'au merge (DoD §8).

### 4. Vérifier l'axe base — obligatoire

Voir la section suivante. Ne sautez pas cette étape parce que « la prod remarche ».

### 5. Dégeler

Seulement une fois le revert mergé et `main` == prod :

```bash
gh workflow run rollback-prod.yml -f mode=unfreeze -f reason="revert #NNN mergé, prod stable"
```

Le mode `unfreeze` remet `MERGE_FREEZE=0` **et réarme** les PR éligibles (le gel les avait
désarmées ; elles ne recevraient sinon aucun événement pour se réarmer seules).

### 6. Fermer proprement

- Ajouter le test de non-régression qui aurait attrapé la panne (skill `regression-guard`).
  Une panne prod sans test ajouté reviendra.
- Compléter et clore l'issue d'incident.

---

## L'axe base de données — le piège

**Les migrations sont forward-only et déjà appliquées.** `db-migrate-prod.yml` les applique à
la production **au merge**, avant même que le code arrive. Revenir en arrière sur le code ne
revient **jamais** en arrière sur le schéma.

Que le merge fautif contenait-il ?

| Cas                                                        | Risque après rollback du code                                                                                       | Action                                                                |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Aucune migration**                                       | aucun                                                                                                               | rien à faire                                                          |
| **Migration additive** (CREATE, ADD COLUMN, nouvelle RPC)  | aucun — l'ancien code ignore ce qu'il ne connaît pas ; c'est exactement pourquoi la DoD §7 impose l'additif d'abord | rien à faire, noter dans l'issue                                      |
| **Migration destructive** (DROP, REVOKE, RENAME, NOT NULL) | **élevé** — le code restauré peut appeler un objet qui n'existe plus                                                | restaurer depuis le dump pré-migration (ci-dessous)                   |
| **Migration de données** (UPDATE/DELETE en masse)          | données déjà transformées                                                                                           | [`backup-restore-runbook.md`](./backup-restore-runbook.md) scénario A |

La DoD §7 impose de livrer une migration destructive **dans un merge séparé, après** que le
code dépendant a disparu. Respectée, elle rend ce piège rare — mais c'est précisément le merge
qui l'enfreint qui vous amènera ici.

**Le filet** : `db-migrate-prod.yml` prend un `pg_dump` de la prod **avant chaque application**
et l'uploade en artifact `prod-pre-migration-<stamp>` (rétention **14 jours**).

```bash
# retrouver le run qui a appliqué la migration fautive, puis :
gh run download <run-id> -n prod-pre-migration-<stamp>
```

Restauration : [`backup-restore-runbook.md`](./backup-restore-runbook.md) § « Real restore ».

Vérifier où en est la prod côté schéma, sans rien modifier :

```bash
gh workflow run db-migrate-prod.yml -f mode=list   # lecture seule
```

---

## Les checkpoints — à quoi ils servent, comment les lire

Une fois par semaine ISO, à la fin du nightly vert (le cron du lundi 18:43 UTC n'est qu'un filet),
`checkpoint-tag.yml` pose un tag annoté **`checkpoint/AAAA-Wnn`** sur le commit de `main` le plus récent qui réunit **`verify` vert ET un nightly vert** (Playwright E2E +
pgTAP) **sur ce commit exact**.

Pourquoi pas simplement le tip du lundi : le tip ne prouve que `verify` (lint, types, unit,
build, smoke shell). Les suites qui attrapent « l'app est morte dans un navigateur » ou « une
migration ne s'applique pas » tournent la nuit, sur le commit que `main` désignait à 01:00 UTC.
Un point de retour adossé à la moitié des preuves est une supposition déguisée en tag. La
sélection remonte donc les nightlies récents et retient le premier commit sur lequel **les deux
signaux sont d'accord** — jamais le calendrier.

**Aucune semaine verte ⇒ aucun tag**, et une issue `checkpoint-missing` dit pourquoi. Une
semaine sans checkpoint est un fait à voir ; un checkpoint qui ment est une seconde panne
pendant la première.

Lire un checkpoint :

```bash
git fetch --tags
git tag -l 'checkpoint/*' --sort=-creatordate | head -5
git show checkpoint/2026-W30            # l'annotation : commit, version, TÊTE DE SCHÉMA, déploiement, preuves
```

L'annotation porte la **tête de migration à ce commit**. C'est le nombre à comparer à la prod
avant de décider qu'un retour à ce checkpoint est sûr : tout ce qui a été appliqué depuis est
un delta que le code du checkpoint ne connaît pas.

Revenir à un checkpoint (levier 3, quand on ne sait pas quel merge a cassé) :

```bash
git switch -c revert/retour-checkpoint-<date> origin/main
git revert --no-commit checkpoint/2026-W30..origin/main   # défait tout depuis le checkpoint
git commit -m "revert: retour au checkpoint 2026-W30 (incident prod du <date>)"
npm run verify && git push -u origin HEAD
```

> On **reverte vers** le checkpoint, on ne force-push pas `main` dessus : le ruleset interdit
> le force-push, et l'historique d'un incident doit rester lisible.

Le déploiement Vercel noté dans l'annotation permet aussi de repromouvoir exactement l'artefact
qui a été prouvé vert : `-f target=<url du déploiement>`.

---

## Si le rollback ne suffit pas

Le levier 1 n'a rien changé ⇒ la panne n'est pas dans le code déployé. Regardez, dans cet ordre :

1. **La base.** Une migration destructive appliquée casse aussi bien l'ancien code que le
   nouveau. `gh workflow run db-migrate-prod.yml -f mode=list`, puis l'axe base ci-dessus.
2. **Supabase.** Projet en pause (offre gratuite), quota atteint, incident fournisseur —
   dashboard Supabase + [status.supabase.com](https://status.supabase.com).
3. **Les variables d'environnement Vercel.** Une clé changée casse toutes les versions d'un
   coup. `docs/environment-variables.md`. ⚠️ Les `VITE_*` sont **inlinées au build** : les
   changer impose un redéploiement **sans cache**, un rollback ne suffit pas.
4. **Vercel lui-même** — [vercel-status.com](https://www.vercel-status.com).

---

## Vérifier l'état, jamais le signal

En incident, chaque « c'est fait » doit être **relu à la source**. Les signaux mentent, et
presque toujours dans le sens rassurant — on croit avoir agi, on n'a rien fait, et on
continue la procédure sur une prémisse fausse.

| Piège                   | Ce qu'on croit lire     | La vérité                                                                                                                                                                                                                                                  |
| ----------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `commande \| tail`      | le succès de `commande` | le code de sortie est celui de `tail`. Un `git push` **rejeté** par le hook `pre-push` ressort ainsi en succès. `set -o pipefail`, ou pas de pipe du tout                                                                                                  |
| `… \| jq`               | un filtre               | `jq` n'est pas installé sur ce poste : la sortie est **vide en silence**. Utiliser `gh --jq`                                                                                                                                                               |
| `mergeStateStatus`      | l'état réel de la PR    | recalculé paresseusement après un push sur `main` : lit `UNKNOWN`/périmé pendant les secondes qui suivent. Trancher avec l'API compare (`behind_by`)                                                                                                       |
| HTTP 200 après rollback | « la prod remarche »    | prouve que l'alias sert quelque chose, pas que l'app fonctionne ni **quel code** elle sert. Lire `curl /api/health` (`commit` + état base), puis cliquer le parcours de fumée                                                                              |
| « le job est vert »     | l'effet est obtenu      | un job réussit aussi quand ses étapes ont été **sautées** (`if:` non satisfait), ou quand une étape avale son propre échec. Lire le résumé du run, pas la pastille                                                                                         |
| « le gel est posé »     | la chaîne est bloquée   | **vérifier la variable, pas le run** : `gh variable list` doit montrer `MERGE_FREEZE`. Le 2026-07-20, 5 runs verts d'affilée n'avaient rien posé (403 sur le PAT). Depuis, le pas `Verdict` fait échouer le job — mais le réflexe reste de regarder l'état |

Les vérifications qui coûtent dix secondes et évitent une fausse route :

```bash
git ls-remote origin <branche>          # la poussée a-t-elle vraiment atterri ?
gh pr view <n> --json state,mergedAt    # la PR est-elle vraiment mergée ?
gh variable list                        # MERGE_FREEZE est-il vraiment posé ?
gh run view <id> --log-failed           # qu'est-ce qui a VRAIMENT échoué ?
```

> Corollaire pour qui rédige le compte-rendu d'incident : ne jamais écrire « c'est rétabli »
> sur la foi d'un code de sortie. On l'écrit après avoir relu l'état.

---

## Détection

### `GET /api/health` — la sonde

```bash
curl -sL -o /dev/null -w '%{http_code}\n' https://www.na9ranal3ab.tn/api/health   # 200 ou 503
curl -sL https://www.na9ranal3ab.tn/api/health
# {"status":"ok","checks":{"database":"ok"},"push":"configured","commit":"4eb36f9","ts":"…"}
```

`push` (étude 40, lot 1) dit si les variables serveur du canal push sont posées sur le
déploiement qui répond. Il ne change **jamais** `status` ni le code HTTP : un `unconfigured`
n'est pas une panne du site, mais après un rollback vers un déploiement d'avant le
2026-11-13 le champ manque — c'est le signe que le code servi est antérieur aux gardes du push.

`www.na9ranal3ab.tn` est le **seul hôte qui répond 200** : le `.vercel.app` y redirige en 301
et l'apex en 308 (constat 2026-07-20, reconfirmé 2026-07-27). D'où le `-L` : sans lui, on lit
la redirection et on conclut à une panne qui n'existe pas.

⚠️ **Depuis un poste Windows**, ajouter `--ssl-no-revoke` : le `curl` de schannel échoue en
`HTTP 000` / exit 35 sur l'une des deux IP d'edge, prod parfaitement saine — un faux négatif
qui ressemble trait pour trait à une panne totale
([`docs/agents/poste-windows.md`](./agents/poste-windows.md)). Confirmer toujours dans un
navigateur ou sur le monitor avant de déclencher quoi que ce soit.

⚠️ Sur une page HTML (pas sur la sonde), il faut **aussi** un `-A` : le bot guard refuse les
User-Agent `curl/` en **403** ([`src/shared/lib/bot-guard.ts`](../src/shared/lib/bot-guard.ts)).
`curl -sL -A 'yahia-quest-arena-rollback-check' https://www.na9ranal3ab.tn` → 200. La sonde,
elle, est traitée **avant** le guard exprès, et répond à un client nu.

**200** si la base répond, **503** sinon — un monitor bête suffit, le code HTTP porte tout.
Elle répond deux questions qu'une page d'accueil en 200 ne répond pas :

- **la base est-elle vivante ?** L'app peut servir du HTML pendant que Postgres est parti :
  c'est exactement la panne qu'un rollback de code **ne répare pas** (§ « Si le rollback ne
  suffit pas »).
- **quel code tourne ?** `commit` est le SHA court du déploiement réellement servi — la
  vérification à faire **après** un rollback, où un 200 ne prouve rien (§ « Vérifier l'état,
  jamais le signal »).

La sonde est traitée **avant le bot guard** ([`src/server.ts`](../src/server.ts)) : les monitors
s'annoncent souvent en `python-requests`/`httpx`, que le guard refuse en 403, et un appel
périodique depuis une IP fixe est précisément ce que son plafond de rafale répond en 429. Les
deux produiraient une fausse panne. Un test épingle cet ordre.

### Le monitor externe — qui interroge la sonde

Un monitor **UptimeRobot** (type HTTP/S) appelle `https://www.na9ranal3ab.tn/api/health` toutes
les **5 minutes** et alerte par e-mail/push (constat 2026-07-27 : statut Up, 100 % sur 7 jours,
99,988 % sur 30 jours). C'est lui qui transforme « on s'en aperçoit quand quelqu'un ouvre le
site » en « alerte en 5 minutes » — et donc ce qui rend utile tout le reste de ce runbook :
un rollback en 30 secondes ne vaut rien si la panne est découverte le lendemain matin.

⚠️ **Un monitor qui détecte sans notifier ne sert à rien**, et ça ne se voit pas sur son tableau
de bord : un contact d'alerte déjà existant n'est **pas** coché par défaut sur un monitor. Le
bouton **Test Notification** est la seule preuve que l'alerte part réellement — à rejouer après
toute modification du monitor, du contact, ou de l'URL surveillée.

Viser `/api/health`, jamais une page HTML : la sonde est traitée avant le bot guard (voir
ci-dessus), elle vérifie la base, et son code HTTP porte déjà le verdict.

### Ce qui manque encore

**Sentry**, ou tout collecteur d'erreurs **côté client**. La sonde est serveur : un crash dans
le navigateur la laisse au vert pendant que l'élève voit une page blanche. C'est exactement la
forme de la panne du 2026-07-01 (un effet GA4 cassant le rendu client) — ni la sonde ni le
monitor ne l'auraient vue. `smoke:shell` en CI couvre cette classe **avant** le merge ; rien ne
la couvre encore **en production**.

---

## Objectifs de temps

| Étape                                       | Cible                                                           |
| ------------------------------------------- | --------------------------------------------------------------- |
| Détection                                   | sonde prête, **personne ne l'interroge** — voir « Détection »   |
| Décision → prod restaurée (levier 1)        | **< 5 min**                                                     |
| `main` == prod (levier 2, cycle CI complet) | **< 30 min**                                                    |
| Restauration base (levier 4)                | ~1 h, RPO ≈ 24 h ([runbook dédié](./backup-restore-runbook.md)) |

---

## Ce qui doit être configuré (une fois)

| Élément             | Où                  | Rôle                                                                                                                                                                                                                                                                                                                                                   | État                              |
| ------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `VERCEL_TOKEN`      | Secrets → Actions   | rollback scripté                                                                                                                                                                                                                                                                                                                                       | ✅ posé le 2026-07-27             |
| `VERCEL_PROJECT_ID` | Secrets → Actions   | idem (Vercel → Project Settings → Project ID)                                                                                                                                                                                                                                                                                                          | ✅ posé le 2026-07-27             |
| `VERCEL_ORG_ID`     | Secrets → Actions   | idem, scope équipe                                                                                                                                                                                                                                                                                                                                     | ✅ posé le 2026-07-27             |
| `GH_AUTOMATION_PAT` | Secrets → Actions   | doit porter la permission **`Variables`** (« Manage Actions repository variables ») en **Read and write** — sinon pas de gel. ⚠️ **Ne pas confondre avec « Agent variables »** (agents Copilot), qui ne donne AUCUN accès aux variables Actions : l'erreur coûte un `HTTP 403: Resource not accessible by personal access token` (constaté 2026-07-20) | ✅ existe (permission à vérifier) |
| `MERGE_FREEZE`      | Variables → Actions | le gel. Absente = normal                                                                                                                                                                                                                                                                                                                               | créée à la volée par le workflow  |
| `PROD_URL`          | Variables → Actions | facultatif, défaut `https://www.na9ranal3ab.tn` — seul hôte qui répond 200                                                                                                                                                                                                                                                                             | —                                 |

Sans les secrets Vercel, `rollback-prod.yml` **échoue avec le mode d'emploi du dashboard** : le
levier manuel reste disponible, mais il n'est plus mesuré en secondes.

---

## Exercice (à faire une fois, puis après tout changement de la chaîne)

Un runbook non répété est une fiction. Le cycle complet, hors incident :

1. `gh workflow run rollback-prod.yml -f mode=freeze-only -f reason="exercice"` — vérifier
   qu'une branche ordinaire poussée ouvre bien une PR **draft**, et qu'une branche `revert/…`
   s'ouvre bien ready et armée.
2. `gh workflow run rollback-prod.yml -f mode=unfreeze -f reason="fin d'exercice"` — vérifier
   que les PR éligibles se réarment, **et que `MERGE_FREEZE` est bien retombée à `0`**.
   ⚠️ **L'étape 2 fait partie de l'exercice, pas de la conclusion.** Le 2026-07-27, un exercice
   a laissé le gel posé à 15:08 UTC ; il a été découvert **trois heures plus tard**, parce
   qu'une PR verte refusait de merger. Rien n'alerte sur un gel oublié : la chaîne se contente
   de ne plus rien merger, silencieusement. Tant que le gel n'est pas opposable (voir §gel),
   la seule protection est de **finir l'exercice**.
3. Vérifier qu'un `checkpoint/*` récent existe et que `git show` affiche bien sa tête de schéma.
4. Le rollback Vercel lui-même se répète sur une fenêtre calme : repromouvoir le déploiement
   précédent, vérifier la prod, repromouvoir le courant.

L'exercice de restauration base a son propre rythme (mensuel) —
[`backup-restore-runbook.md`](./backup-restore-runbook.md).
