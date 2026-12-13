# `docs/agents/` — playbooks opérationnels

> Ce que sait une session **expérimentée** de ce dépôt et qui ne se déduit d'aucun autre fichier :
> les pièges du poste, la façon de travailler à plusieurs agents en parallèle, la conduite d'une
> campagne de contenu. Créé par l'**étude 25 (D-7)** pour que ce savoir vive **dans le dépôt** —
> lisible par n'importe quelle tête d'exécution et par n'importe quel humain — au lieu de rester
> dans le cache privé d'un outil ou dans la tête de celui qui l'a appris.

| Playbook                                                         | Quand le lire                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`zero-intervention.md`](./zero-intervention.md)                 | **À lire en premier.** Ce que la session fait elle-même, ce qui remonte au propriétaire, et les murs qu'aucun harness ne lève                                                                                    |
| [`poste-windows.md`](./poste-windows.md)                         | Une commande se comporte bizarrement en local (chemins git, `jq`, `/tmp`, symlinks, `node_modules`)                                                                                                              |
| [`collaboration.md`](./collaboration.md)                         | Avant de prendre un lot, et dès qu'une PR est en `needs-rebase`, dupliquée ou « bloquée »                                                                                                                        |
| [`orchestration-de-chantier.md`](./orchestration-de-chantier.md) | Avant de conduire un chantier à plusieurs sessions (une orchestratrice, des sessions filles) : briefs, taille des vagues, clôture, pause                                                                         |
| [`campagnes-contenu.md`](./campagnes-contenu.md)                 | Avant de lancer une session de transcription ou de génération de contenu                                                                                                                                         |
| [`gardes.md`](./gardes.md)                                       | Avant de toucher un workflow de garde CI, ou pour en porter un sur un autre fournisseur                                                                                                                          |
| [`pieges-du-code.md`](./pieges-du-code.md)                       | Le gate local est vert mais la CI rougit, ou une API tierce répond « OK » sans rien faire                                                                                                                        |
| [`pgtap-en-local.md`](./pgtap-en-local.md)                       | Avant de toucher à `supabase/migrations/**` ou `supabase/tests/**` — la suite complète en une commande (`npm run db:test:local`, 48 s en session cloud) au lieu de 5-8 min de CI                                 |
| [`audit-harnais-2026-12-13.md`](./audit-harnais-2026-12-13.md)   | Avant de toucher à la couche IA de l'app ou aux prompts des gardes : rapport des audits `harness-audit` et `prompt-audit`, constats ouverts et mesures à faire                                                   |
| [`etude-ia-vs-deterministe.md`](./etude-ia-vs-deterministe.md)   | **Étude close** (6/6 lots, 2026-07-25) : quelles surfaces IA du dépôt ont été remplacées par des scripts déterministes, lot par lot                                                                              |
| [`etude-cloud-first.md`](./etude-cloud-first.md)                 | **Étude ouverte** (2026-09-04) : travailler depuis le téléphone et le web sans poste — ce que le cloud fait déjà (mesuré), le seul réglage qui débloque le reste, où vont les documents, et les murs qui restent |

**Piège transverse à connaître avant d'écrire une RPC** : `src/shared/integrations/supabase/types.ts`
est **généré depuis une base réelle**, jamais depuis `supabase/migrations/**`. Une fonction créée
par une migration non encore appliquée n'est donc pas typée — `supabase.rpc('<nom>')` fait rougir
`typecheck`, et le fichier est bloqué à l'édition manuelle (`guard-generated.mjs`, à raison). Ce
fut longtemps réputé sans parade, d'où la livraison en deux PR (migration, puis code après
`supabase gen types`). Ça ne l'est plus : le module `@supabase/postgres-meta` — celui que le CLI
fait tourner dans son conteneur — s'installe hors dépôt et génère les types depuis le **cluster
local** où la chaîne vient d'être rejouée, sans Docker ni jeton prod. Recette, et les trois
écarts à régler dans la base de génération (pas dans le fichier) :
[`pgtap-en-local.md`](./pgtap-en-local.md#le-même-cluster-type-aussi-les-rpc--sans-docker-sans-jeton-prod).
La DoD §7 reste entière : elle porte sur l'ordre **d'application** en prod, pas sur le nombre de PR.
**Depuis le 2026-09-13, la recette est un script** : `npm run db:gen-types` rejoue la chaîne (+ pgTAP),
prépare la base de génération (sans pgTAP, extensions rangées, `graphql_public` posé) et
réécrit `types.ts` ; et `npm run db:check-types` (dans `verify`) **rougit** dès qu'un objet
`public` de la chaîne manque aux types — ou qu'un fantôme hors chaîne y traîne.

**Le ref à passer à `--project-id` est celui de la PROD : `fasrenmmrkqjoobrztbp`** — source de
vérité [`scripts/shared/prod-targets.mjs`](../../scripts/shared/prod-targets.mjs)
(`PROD_SUPABASE_REF`) ; le projet TEST/e2e est `pqegdnwdtbjtplcthxyp`
([`scripts/db/push-prod.mjs`](../../scripts/db/push-prod.mjs)), à ne jamais confondre. Il n'est
en revanche **jamais** à lire dans `supabase/config.toml` : le `project_id` de ce fichier est un
identifiant purement **local** (préfixe des conteneurs `supabase start`), et il a porté jusqu'au
2026-08-17 un ref mort du scaffolding initial qui ne correspondait à aucun projet du compte. Le
CLI répond alors `Unauthorized` — un message qui accuse le jeton alors que c'est le ref qui est
faux : le piège a déjà coûté une session (2026-08-16).

**Règle de maintenance** (AGENTS.md § Multi-agent collaboration) : un savoir projet découvert en
session finit **ici, dans `STATUS.md` ou dans l'étude concernée** — pas seulement dans la mémoire
d'un outil. Ces fichiers sont normatifs sur leur sujet ; en cas de conflit, `AGENTS.md` gagne.
