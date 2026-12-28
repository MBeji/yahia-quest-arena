---
name: status-resonde
description: >-
  Re-sonde STATUS.md contre la réalité (dernière PR de main, PR et issues ouvertes, études du
  dépôt privé) et corrige par une PR ce qui a dérivé, rien d'autre. À jouer chaque semaine
  (routine), quand une issue « status-perime » est ouverte, ou quand on demande si le topo est
  à jour.
---

# Re-sonder STATUS.md

`STATUS.md` dit où en est le projet. Il décroche de `main` sans que rien ne rougisse : seule
`status-freshness-watch.yml` le voit, à partir de 25 PR d'écart, et elle ne corrige pas. Ce skill
corrige.

**Règle unique : un statut se constate, il ne se déduit pas.** Chaque chiffre écrit vient d'une
commande passée aujourd'hui. Ce qui n'a pas pu être constaté se dit dans le rapport.

## 0. Peut-on livrer ?

```bash
git push --dry-run origin HEAD:refs/heads/claude/status-resonde-essai
```

Un refus 403 veut dire que le dépôt n'est pas dans les sources de la session. L'attacher en écriture
(`add_repo`, accès `push`) ; sans cet outil, **s'arrêter là** : dire au propriétaire d'ajouter le
dépôt aux sources de la routine, et ne pas dépenser une lecture complète qui ne donnera pas de PR.

À jouer **avant** `npm install` : une fois husky en place, même un essai à blanc rejoue `verify`
(3 minutes).

## 1. Constater

```bash
git fetch origin main && git log --oneline -40 origin/main
gh api 'repos/MBeji/yahia-quest-arena/pulls?state=open&per_page=100' --jq '.[] | "#\(.number) \(.title)"'
gh api 'repos/MBeji/yahia-quest-arena/issues?state=open&per_page=100' \
  --jq '.[] | select(.pull_request | not) | "#\(.number) \(.title)"'
```

En session cloud, `gh` ne sert que l'API REST : `gh pr` et `gh issue` y sont refusés. Pour les
études, attacher `MBeji/yahia-quest-content` (`add_repo`, lecture) et lire `FableEtudes/README.md`.

## 2. Comparer

| Où dans STATUS.md            | Ce qui doit être vrai                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| En-tête                      | le numéro entre les marqueurs `status-sync:main-pr` (un seul dans le fichier) et la date de l'instantané                                                            |
| § 4 Études                   | chaque statut est celui de l'index privé                                                                                                                            |
| § 6 Feuille de route         | les lots livrés depuis le dernier passage y sont cités ; § 6.4 liste les issues réellement ouvertes                                                                 |
| § 6.2 Ce qui attend l'humain | une ligne n'y reste que si elle cite un mur de [`zero-intervention.md`](../../../docs/agents/zero-intervention.md) — et chaque mur se re-teste avant d'être recopié |

La scorecard § 1bis se relève en production, pas ici : si ses dates sont anciennes, le dire.

## 3. Livrer

- **Rien n'a dérivé** : aucune PR, un rapport de trois lignes, terminé.
- **Quelque chose a dérivé** : corriger seulement ce qui est faux, daté du jour, sur
  `claude/status-resonde-<AAAA-MM-JJ>` ; commit `docs(status): re-sonde du <date> — <ce qui avait
dérivé>` ; push ; suivre la PR jusqu'au merge réel (`docs/passation.md` § 7).

Jamais : toucher au code, aux migrations ou aux workflows ; merger à la main ; réécrire une décision.

Finir par une phrase : ce qui a dérivé, ou « rien n'a dérivé », et ce qui n'a pas pu être constaté.
