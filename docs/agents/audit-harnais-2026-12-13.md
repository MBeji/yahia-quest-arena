# Audit du harnais et des prompts — 2026-12-13

> Commande du propriétaire : appliquer au projet l'article « Unhobbling agent harnesses »
> (Anthropic, 2026-12-08), puis lancer les deux audits qu'il cite. Ce rapport est celui de
> `/claude-api harness-audit` et de `/claude-api prompt-audit`, joués en session cloud sur
> les deux dépôts. `/doctor prompt-audit` n'a pas été joué : c'est une commande du CLI
> Claude Code, que la session ne lance pas.
>
> **This audit did not run your code or prompts, so it has not measured what any change does
> on your project. Test each change before you rely on it.**

## Hypothèses

- **Périmètre.**
  - Moteur : `AGENTS.md`, `CLAUDE.md`, `.claude/skills/*`, les quatre workflows qui lancent
    `claude-code-action`, et la couche IA de l'app (`src/shared/integrations/ai/`,
    `src/features/tutor/`, `src/features/ai/`, `src/shared/constants/ai.ts`).
  - Corpus : `CLAUDE.md`, les 43 skills et `content-audit.yml`.
- **Modèles cibles.**
  - Fichiers d'instructions : le modèle des sessions interactives.
  - Gardes CI : `claude-sonnet-5-5`, depuis `harness/models.json`.
  - App : `claude-sonnet-5` (rich) et `claude-haiku-4-5` (fast), les défauts que l'app
    propose aux familles. La couche IA appelle aussi d'autres fournisseurs
    (`openai-compatible`) ; seules les routes Anthropic ont été auditées.
- **Ce qui n'a pas été lu.** Aucun journal ni transcript n'a été lu : `ai_usage_events` est
  en base de production, et les gardes n'exposent pas la sortie de l'agent. Les constats
  reposent sur le code.
- Env, credential and key files, coding agents' settings files and MCP server entries were not
  audited, and any search match in them was discarded, so check any setting or model ID kept
  only there.

## En bref

Le harnais était déjà largement aligné sur l'article. Les consignes donnent l'objectif, la
raison et le critère de fin. Un seul audit final porte sur le contenu, après le travail. Il
n'y a aucune incantation (« double-check », « step by step », majuscules sans raison). Les
étapes que le code sait faire sont déjà des scripts (étude IA → déterministe).

Trois constats comptent :

1. **Une réponse coupée passait pour un succès.** Depuis `claude-sonnet-5` et
   `claude-opus-5`, un appel qui ne dit rien de `thinking` réfléchit, et `max_tokens` borne
   la réflexion et la réponse ensemble. Les plafonds de l'app ont été calibrés sans
   réflexion : `forge_solve` 300, `reformulate` 400, `explain` 700, `open_answer` 32.
   L'adaptateur rendait le texte tronqué comme un succès. **Corrigé** (H-1). Le réglage
   lui-même revient au propriétaire (H-2).
2. **Les gardes ne voyaient pas leurs limites** (tours, durée du job). **Corrigé** dans la
   PR #1477 (G-1).
3. **Les modèles proposés aux familles ont une génération de retard**, et le tarif de
   `claude-sonnet-5` est faux (H-3, H-4). C'est une décision produit, proposée et non
   appliquée.

Comptes :

- `harness-audit` : 2 constats appliqués (H-1, G-1), 3 à mesurer ou à trancher (H-2, H-4,
  G-2), 1 conservé (G-3).
- `prompt-audit` : 1 fait périmé (H-3). Les instructions et les prompts de l'app sont
  propres.

## Constats

### H-1 — Une réponse coupée au plafond était rendue comme un succès

| Champ             | Contenu                                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emplacement       | `src/shared/integrations/ai/anthropic.server.ts`, `generate`                                                                                                                                                                          |
| Constat           | `stop_reason: "max_tokens"` n'était pas lu. Seul `refusal` l'était.                                                                                                                                                                   |
| Hypothèse du code | Le modèle ne réfléchit pas quand on ne le lui demande pas.                                                                                                                                                                            |
| Calibré pour      | Les modèles d'avant `claude-sonnet-5` : jusqu'à Sonnet 4.6, omettre `thinking` coupait la réflexion.                                                                                                                                  |
| Confiance         | Haute. Le guide de migration vers Claude Sonnet 5 le classe **[BLOCKS]**.                                                                                                                                                             |
| Action            | `add`, appliquée. La réponse coupée devient `AI_OUTPUT_REJECTED`, détail `max_tokens`, comptée comme rebut (R-13). L'appelant suit son repli habituel. `verify` est exempté, puisque la moindre réponse y prouve la clé. Test ajouté. |
| Hors correctif    | Le chemin `stream` (chat du tuteur). Le texte est déjà affiché à l'élève quand la coupure arrive, donc la conduite à tenir est un choix produit. À trancher avec H-2.                                                                 |

### H-2 — Plafonds de sortie calibrés sans réflexion (à trancher)

| Champ       | Contenu                                                                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emplacement | `src/shared/constants/ai.ts`, `AI_MAX_TOKENS`. Aucun appel ne règle `thinking` ni `effort`.                                                                                |
| Constat     | Sur le palier `rich` (`claude-sonnet-5` par défaut), la réflexion adaptative consomme le même plafond que la réponse.                                                      |
| Confiance   | Haute sur le mécanisme. L'ampleur n'est pas mesurée.                                                                                                                       |
| Action      | `measure`. Une fois H-1 en production, compter dans `ai_usage_events` les rebuts `max_tokens` par surface et par modèle. Le propriétaire choisit ensuite entre deux voies. |

Les deux voies possibles :

- **Envoyer `thinking: {type: "disabled"}` sur les surfaces courtes.** Accepté par
  `claude-sonnet-5` et `claude-opus-5` à effort `high` ou moins. Refusé (erreur 400) par
  `claude-sonnet-5-5` et `claude-opus-5-5`, qui exigent `effort: "low"` à la place.
- **Relever les plafonds.** R-10 les déclare non négociables, d'où la décision du
  propriétaire.

### H-3 — Tarif périmé de `claude-sonnet-5`

| Champ       | Contenu                                                                                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emplacement | `src/shared/constants/ai.ts`, `AI_MODEL_PRICES`                                                                                                                                                                |
| Constat     | La grille dit 3 $ / 15 $ par million de tokens (entrée / sortie). Le tarif documenté est 2 $ / 10 $, cache lu à 0,20 $.                                                                                        |
| Confiance   | Haute.                                                                                                                                                                                                         |
| Action      | `rewrite`, proposée seulement. L'écart surestime la dépense, donc il se trompe du côté sûr (RISK-2). Selon la règle de la grille, une ligne corrigée n'avance pas `AI_MODEL_PRICES_AS_OF` sans relevé complet. |

### H-4 — Modèles curés d'une génération en retard (décision produit)

| Champ       | Contenu                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emplacement | `AI_CURATED_MODELS.anthropic` et `AI_DEFAULT_MODELS.anthropic`                                                                                                    |
| Constat     | La liste propose `claude-opus-5`, `claude-sonnet-5` et `claude-haiku-4-5`. Les modèles actuels sont `claude-opus-5-5`, `claude-sonnet-5-5` et `claude-haiku-5-5`. |
| Effet       | Une famille qui saisit un identifiant actuel tombe sur le tarif de repli, ce qui coupe son budget à environ 4 %.                                                  |
| Confiance   | Moyenne.                                                                                                                                                          |
| Action      | `flag`. Ajouter ces modèles demande leur tarif (un test l'exige) et la décision H-2 : sur ces trois modèles la réflexion ne se coupe pas, seul `effort` la règle. |

Tarifs documentés au 2026-11-03, entrée / sortie par million de tokens :

| Modèle              | Tarif                                                |
| ------------------- | ---------------------------------------------------- |
| `claude-opus-5-5`   | 4 $ / 20 $                                           |
| `claude-sonnet-5-5` | 2 $ / 10 $                                           |
| `claude-haiku-5-5`  | 0,10 $ / 0,50 $ (prompts de moins de 100 000 tokens) |

### G-1 — Les gardes ne voyaient pas leurs limites

- **Emplacement** : `regression-guard.yml`, `report-triage.yml`, `upgrade-guard.yml`, et
  `content-audit.yml` au dépôt privé.
- **Confiance** : moyenne.
- **Action** : `add`, appliquée (PR #1477 et #1091).
- **Preuve** : le run 48777440782 de la garde de régression s'est arrêté à 41 tours sans
  rien laisser. Le journal de décisions en garde la trace (2026-12-13).

### G-2 — Plafonds de tours des gardes (à mesurer)

- **Valeurs** : `--max-turns` 40 et 60, `timeout-minutes` 30 à 60.
- **Classe** : valeurs à mesurer. L'audit n'en propose pas de nouvelles.
- **Seule mesure connue** : 23 et 24 tours pour un balayage vert, sur l'ancien modèle.
- **À relever après le passage à `claude-sonnet-5-5`** : la distribution des tours par
  garde, et chaque run qui atteint le plafond, compté « plafonné » et non « échoué ».

### G-3 — Double résolution de la Forge (conservée)

`src/features/ai/forge.server.ts` fait résoudre chaque question une seconde fois, à
l'aveugle, sans voir la clé déclarée. Ce n'est pas une relecture rituelle. C'est la
vérification du critère écrit : la clé d'un quiz d'enfant est juste. Le coût est assumé
dans le code, avec un échantillonnage à 20 % possible. Liste à conserver, item 5.

## Ce que `prompt-audit` n'a pas retenu, et pourquoi

| Ce que la recherche a trouvé                 | Pourquoi ce n'est pas un défaut                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| « step by step » dans le tuteur              | Le registre visuel-verbal demande une explication pas à pas **pour l'élève**. C'est une sortie, pas un échafaudage de raisonnement.              |
| `Maximum N mots` dans le tuteur              | Contrainte de format par tranche d'âge, vérifiée en code (`validator.ts`, `TOO_LONG`).                                                           |
| `RÈGLES ABSOLUES`, `JAMAIS`                  | Chaque règle est une contrainte réelle, avec sa raison : langue, clé officielle, injection de prompt.                                            |
| Sous-agents de `campagne` et `content-audit` | Un auteur par chapitre (au plus 4) et un auditeur par matière : des pièces indépendantes, découpées par contexte. C'est le cas où déléguer paie. |
| « re-vérifie » dans `content-ingest` (R-7)   | Contrôle contre la source, avec un protocole chiffré. Un critère, pas un rituel.                                                                 |

## Plan de vérification

1. **H-1** : après le merge, compter une semaine de rebuts `max_tokens` dans
   `ai_usage_events`, par surface et par modèle. C'est la mesure qui décide H-2.
2. **G-1 et G-2** : suivre les prochains runs des quatre gardes. Relever les tours
   consommés, les runs plafonnés, et ce qu'ils laissent derrière eux (issue, PR, journal).
3. Rejouer les deux audits à chaque nouvelle génération de modèle, et à chaque changement
   des gardes ou de la couche IA.
