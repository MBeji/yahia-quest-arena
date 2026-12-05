# Stabilisation 2026-12 — axe S1 : fiabilité & connexion

> Rapport d'axe du chantier « stabilisation & passage en mode run » (décision du 2026-12-02,
> `docs/journal-decisions.md`). Périmètre : authentification, session, réseau, modes dégradés,
> navigateurs intégrés, classe de panne du 2026-12-02. **État : corrections livrées dans une
> seule PR (#1402)** — ce qui reste est au § 6, le point de reprise au § 7.

## 1. Méthode

1. **Mesurer d'abord** : table `client_errors` de production (lecture seule), journaux du
   service Auth et de la passerelle Supabase (24 h de rétention), relecture des audits
   antérieurs (`audit-global-2026-09-12`, `audit-securite-2026-11-12`,
   `audit-navigation-2026-11-21`, `pieges-du-code`).
2. **Reproduire dans un vrai navigateur** : Chromium piloté, horloge de l'appareil décalée,
   service Auth joué par interception réseau, serveur local réel pour les server fns.
3. **Corriger avec la garde** : chaque correction a son test unitaire co-localisé, et les
   parcours ont une spec e2e (`e2e/public/connexion-fiabilite.spec.ts`, bureau + mobile, FR + AR).
4. Gravité : P0 = on ne peut pas entrer ou jouer / perte de donnée · P1 = défaut visible qui
   entame la confiance · P2 = mineur · P3 = cosmétique.

## 2. Les 103 « Unauthorized: Invalid token »

### Ce que la mesure dit

| Mesure (30 jours, prod)                                        | Valeur                              |
| -------------------------------------------------------------- | ----------------------------------- |
| Lignes `token-attach` « Invalid token »                        | 103, sur 13 jours                   |
| Lignes « No authorization header »                             | 5, sur 2 jours                      |
| Appareils distincts (agent utilisateur)                        | 2 — un poste de bureau : 101 lignes |
| Lignes où l'appareil CROYAIT le jeton valide (`ttl_s` > 60)    | 21 sur 23 mesurées                  |
| `ttl_s` au moment du refus, session active                     | 3 188 à 3 458 s                     |
| Jeton réellement envoyé (journal de la passerelle, 2026-12-01) | expiré depuis 22 min                |

Un jeton vit 3 600 s. Un appareil qui lui en prête encore ~3 450 au moment où le serveur le
refuse pour expiration a une **horloge en retard d'environ une heure** (fuseau mal réglé).

### Le mécanisme

Le service Auth rend `expires_at`, un instant absolu lu sur **son** horloge. auth-js le
compare ensuite à `Date.now()` — l'horloge de **l'appareil** — partout où il décide :
`getSession()`, le ticker d'`autoRefreshToken`, la reprise au retour d'onglet. Avec une heure
de retard, l'appareil croit le jeton bon pendant une heure entière après sa mort : chaque
chargement de page part avec un jeton que le serveur refuse.

Le rattrapage posé en août (#914, #931) guérissait en ~1 s **quand une reprise avait lieu**.
Mais il vit en mémoire : un rechargement le perd, et une reprise suspendue (requête démontée,
onglet non focalisé) ne le consomme pas. Le 2026-12-01, le poste concerné est resté 13 min 30
sans jeton valide (17:56:56 → 18:10:33 UTC), deux rechargements compris.

### Ce que l'élève voyait

Tableau de bord en « Impossible de charger… », en-tête sans série ni XP (les lectures directes
du profil recevaient 401), puis guérison à la reprise suivante — ou pas, selon l'écran.

### Reproduction et preuve du correctif (Chromium, horloge −1 h, jeton mort depuis 22 min)

|                                                         | Avant             | Après                         |
| ------------------------------------------------------- | ----------------- | ----------------------------- |
| Refus « Invalid token » au chargement                   | 5 à 6             | **0**                         |
| Rafraîchissements                                       | 2 (à 2 s d'écart) | 1, **avant** le premier appel |
| Durée de vie crue par l'appareil après rafraîchissement | 2 h               | 1 h (la vraie)                |

### Corrections

- **F1 — l'expiration se compte sur l'horloge de l'appareil.** `expires_at = maintenant
(appareil) + expires_in` pour toute session rendue par le service Auth (`device-clock.ts`,
  appliqué par `auth-fetch.ts`, chargé à la demande par `client.ts`). Vaut pour une horloge en
  retard comme en avance (où tout jeton neuf paraissait déjà périmé).
- **F2 — plus de second rafraîchissement forcé** : le refus d'un jeton déjà remplacé — lecture
  retardataire, ou reprise parallèle partie pendant le rafraîchissement — n'arme plus le forçage
  (`auth-attacher.ts`). La spec e2e a attrapé une première version trop naïve de cette garde.
- **F3 — la mesure qui manquait** : chaque ligne de `client_errors` porte désormais
  `payload.clock_skew_s` (positif = l'appareil retarde), calculé par le serveur.

**Restes assumés** (rattrapés par le chemin réactif existant) : une session déjà stockée avec
l'instant du serveur, jusqu'à son prochain rafraîchissement ; la première heure après une
connexion Google (la session arrive dans le fragment d'URL, pas par `fetch`) ; une horloge
corrigée en cours de session.

## 3. Constats

| Id  | Gravité | Constat                                                                                                                | Preuve                                      | Correction                                          | État        |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------- | ----------- |
| F1  | P1      | Horloge de l'appareil décalée ⇒ jeton mort envoyé pendant une heure                                                    | § 2                                         | `device-clock.ts`, `auth-fetch.ts`                  | livré       |
| F2  | P2      | Deux rafraîchissements forcés par guérison                                                                             | journal Auth : deux `refresh_token` à 2,1 s | `auth-attacher.ts`                                  | livré       |
| F3  | P2      | La télémétrie ne mesurait pas l'horloge : trois mois d'hypothèse                                                       | `ttl_s` seul                                | `client-log.server.ts`                              | livré       |
| F4  | P1      | Lien d'e-mail expiré : « Google : Email link is invalid or has expired », en anglais                                   | `auth.tsx`, reproduit en navigateur         | `auth-errors.ts`                                    | livré       |
| F5  | P2      | Réseau coupé à la connexion : « Erreur d'authentification »                                                            | reproduit en navigateur                     | `auth-errors.ts` → `errors.offline`                 | livré       |
| F5b | P2      | Connexion / inscription sans délai d'attente : bouton figé si le service Auth ne répond jamais                         | `auth.tsx` `handleSubmit`                   | —                                                   | reste (§ 6) |
| F6  | P1      | `/api/health` vert pendant une panne du service Auth (seule une lecture anonyme était sondée)                          | `health.ts`                                 | `checks.auth`, 503 si Auth ne répond pas            | livré       |
| F7  | P1      | Classe de panne du 2026-12-02 : pas de garde contre un DDL long (§ 5)                                                  | § 5                                         | `db:check-locks` dans `verify` ; `sql-lock-scan.ts` | livré       |
| F8  | P2      | Aucun test avec les vrais agents Facebook / Instagram / Messenger / WhatsApp                                           | `bot-guard.test.ts`                         | test unitaire + e2e (stockage refusé)               | livré       |
| F9  | P2      | Une session qui meurt ne vidait pas le cache React Query                                                               | `_authenticated.tsx`                        | `resetQueries()` après le départ                    | livré       |
| F10 | P1      | Session terminée par le serveur (révocation, autre appareil) : retour à la connexion sans message, page quittée perdue | reproduit en navigateur                     | `session-end.ts`, garde de `_authenticated`         | livré       |
| F11 | P2      | Mémoires d'appareil non rattachées au compte, visibles après un changement de compte                                   | lecture du code                             | `account-memory.ts` (§ 3 bis)                       | livré       |
| F12 | P2      | « Déconnexion » révoque la session sur TOUS les appareils (portée `global` par défaut)                                 | `use-sign-out-to-home.ts`                   | décision à prendre (§ 6)                            | à arbitrer  |
| F13 | P3      | 403 / 429 de la garde anti-robots en texte brut anglais                                                                | `bot-guard.ts`                              | —                                                   | listé       |
| F14 | P3      | Cache du service worker jamais évincé ; 404 d'un fichier disparu servie `immutable`                                    | `public/sw.js`, `vercel-routes.mjs`         | —                                                   | listé       |

Vérifié **sans défaut** : les navigateurs intégrés ne sont pas refusés ; un stockage local
refusé ne casse ni la visite ni la connexion (session en mémoire d'onglet) ; le service worker
ne met en cache ni le HTML ni les appels serveur ; un fichier de route disparu après un
déploiement déclenche un rechargement (TanStack Router) ; les soumissions en file
(`nn:outbox:v1`) survivent à la fin de session.

### 3 bis. Mémoires de l'appareil et changement de compte (F11) — décision clé par clé

| Mémoire                                                            | Qui la voyait après un changement de compte           | Décision                                                                             |
| ------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Brouillons de quête (`nn:quest-draft:v1:…`)                        | le suivant, sur la même quête : réponses déjà cochées | oubliés à la déconnexion voulue                                                      |
| Tests de niveau retenus (`na9ra.placement.v1`) et leurs brouillons | « ton dernier résultat » du précédent                 | oubliés à la déconnexion voulue                                                      |
| Code de suivi (`xp-scholars-suivi-code`)                           | quiconque ouvre `/suivi` sur ce poste                 | **inchangé** : choix explicite d'un parent sans compte, avec son « oublier ce code » |
| File des soumissions (`nn:outbox:v1`)                              | personne (rejouée sous sa session serveur d'origine)  | **inchangée** : une réponse validée ne se perd pas                                   |
| Cache React Query                                                  | le suivant, le temps d'une relecture                  | vidé aussi quand la session MEURT (F9)                                               |

La règle : **le geste décide, pas la fin de session.** Une session qui expire n'emporte ni
brouillon ni test — l'élève se reconnecte et retrouve sa quête. Le test de niveau d'un visiteur
sans compte n'est touché par rien avant sa connexion, où il se rattache (études 38-39).

## 4. Critères de sortie

| Critère                                                                                  | État                       | Preuve                                                                                                            |
| ---------------------------------------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Cause des « Invalid token » reproduite, corrigée, testée                                 | tenu (à confirmer en prod) | § 2 ; `device-clock.test.ts`, `auth-fetch.test.ts`, e2e « horloge »                                               |
| Plus de signature d'erreur client inexpliquée                                            | en cours                   | `clock_skew_s` tranchera les lignes résiduelles après déploiement                                                 |
| Matrice des parcours d'authentification verte, en CI ou nightly                          | partiel                    | 48 tests verts (bureau + mobile × FR + AR) sur service Auth joué, dans le nightly ; palier `authed` réel à lancer |
| Un navigateur intégré charge le site et se connecte                                      | tenu                       | e2e « navigateur intégré » × 4 agents réels, stockage refusé                                                      |
| Chaque mode dégradé affiche un message traduit, sans page blanche ni perte de soumission | partiel                    | Auth 503, réseau coupé, session révoquée : tenus ; F5b reste                                                      |
| Classe de panne du 2026-12-02 fermée par une garde, post-mortem écrit                    | tenu côté dépôt            | `db:check-locks`, `sql-lock-scan.ts`, § 5 ; le `lock_timeout` des chemins d'application est à l'axe Exploitation  |

WebKit n'est pas installé dans l'environnement de la session : la matrice tourne sur
Chromium (bureau et émulation Pixel 7).

## 5. Post-mortem sans blâme — panne du 2026-12-02

- **Ce qui s'est passé.** De 11:10 à 11:22 UTC, `/api/health` a rendu 503 et les pages
  connectées « Could not query the database for the schema cache ».
- **Cause.** Chaque `sql/content/<sujet>.sql` commençait par un `DROP` puis `ADD CONSTRAINT`
  sur `public.exercises`. Appliqué en une seule transaction, il tenait un verrou
  ACCESS EXCLUSIVE jusqu'à la fin du sujet ; le rechargement du cache de schéma de PostgREST,
  déclenché par ce même DDL, attendait derrière. Le défaut était ancien : il ne se voyait que
  lorsque l'application du contenu croisait du trafic.
- **Correction.** #1389 (11:32 UTC) : la contrainte n'est plus touchée que si sa définition
  diffère.
- **Ce qui manquait** (relevé du 2026-12-02) : aucun `lock_timeout` sur l'application du
  contenu ni des migrations ; aucun contrôle des DDL dangereux dans les migrations (52 créent
  un index, aucune `CONCURRENTLY`) ; le test de #1389 ne regardait que le premier `ALTER` du
  bloc. Les tâches `pg_cron` ne font aucun DDL et les deux `REFRESH MATERIALIZED VIEW` sont
  `CONCURRENTLY`.
- **Ce qui empêche le retour.**
  1. `npm run db:check-locks`, dans `verify` : toute migration horodatée après le 2026-12-05
     qui fait un DDL bloquant sur une table chaude doit poser `SET LOCAL lock_timeout` (elle
     échoue vite au lieu de faire attendre l'API) ; une réécriture de table ou un `REFRESH`
     non concurrent exige une dérogation écrite `-- lock-ok: <raison>`.
  2. `sql-lock-scan.ts` : les tests des quatre builders de SQL de contenu refusent tout DDL
     hors de la garde de #1389.
  3. **Hors de ce dépôt** : poser `lock_timeout` dans l'application du contenu (dépôt privé)
     et dans `db-migrate-prod` (axe Exploitation).
- **Non établi depuis ce dépôt** : comment la panne a été détectée, quel lancement l'a
  causée, combien d'élèves ont été touchés.

## 6. Ce qui reste, et à qui

- **Cet axe** : F5b (délai d'attente sur les formulaires de connexion) ; le palier `authed`
  réel par `e2e-auth.yml` ; la vérification en prod après déploiement (§ 7).
- **Axe Exploitation** : seuils de `client-errors-watch` (aucun comptage par appareil ; avec
  `clock_skew_s`, un seuil « refus avec horloge juste » devient possible), son vert quand le
  secret manque, l'alerte de saturation de `client_errors`, `lock_timeout` des deux chemins
  d'application, rétention d'une heure des journaux d'exécution.
- **Axe Langue** : formulation définitive du message de lien expiré (réutilise
  `auth.resetInvalidTitle`) et de la panne réseau à la connexion (`errors.offline`).
- **À arbitrer (F12)** : « Déconnexion » doit-elle fermer la session de ce seul appareil ?
  Aujourd'hui elle les ferme toutes ; depuis F10, l'autre appareil le dit proprement.
- **Budget du bundle d'entrée** : le chunk `index` est à ~242,9 kB en CI pour 243 (le build de
  CI pèse 0,23 kB de plus qu'un build local à variables factices). Les soins de cet axe sont
  chargés à la demande pour cette raison ; toute addition par un autre lot devra retirer autant.

## 7. Point de reprise

1. Suivre #1402 jusqu'au merge, puis vérifier en prod : `/api/health` rend `checks.auth` ;
   les nouvelles lignes de `client_errors` portent `payload.clock_skew_s` ; le poste concerné
   ne produit plus de rafale « Invalid token » (au plus une, celle qui précède son premier
   rafraîchissement après déploiement).
2. Lancer `e2e-auth.yml` sur la branche pour le palier `authed` réel.
3. F5b : borner `signInWithPassword` / `signUp` / `resetPasswordForEmail` dans `auth.tsx`
   (même principe que `withAuthTimeout` d'`auth-attacher.ts`), message `errors.offline`.

## 8. Routines de run proposées

| Quoi                                             | Cadence                  | Garde                                                           |
| ------------------------------------------------ | ------------------------ | --------------------------------------------------------------- |
| Refus d'authentification, par cause              | à chaque relevé de garde | `client_errors` : `clock_skew_s` proche de 0 ⇒ refus inexpliqué |
| Disponibilité de la connexion                    | continue                 | `/api/health` : `checks.auth` et `checks.database`              |
| Parcours d'authentification                      | nightly                  | `e2e/public/connexion-fiabilite.spec.ts`, `e2e/authed/*`        |
| Navigateurs intégrés                             | à chaque PR              | `bot-guard.test.ts` (agents réels)                              |
| Verrous lourds en migration ou en SQL de contenu | à chaque PR              | `db:check-locks`, `sql-lock-scan.ts`                            |
| Montée de version de `@supabase/supabase-js`     | à chaque montée          | `auth-fetch.test.ts`, `device-clock.test.ts`, e2e « horloge »   |
