# Orchestrer un chantier à plusieurs sessions

> Écrit le 2026-12-11 à partir du chantier de stabilisation (2026-12-02 → 12-11 : huit axes, 21
> sessions en quatre vagues). Ce playbook dit comment une session **orchestratrice** conduit un
> chantier en lançant des sessions **filles** — ce qui a tenu, et ce qui a cassé quand on s'en est
> écarté. Le bilan du chantier lui-même est dans
> [`base-de-connaissances.md`](../base-de-connaissances.md) § 4 ; le travail à plusieurs sur une
> même file de PR est dans [`collaboration.md`](./collaboration.md).

## Quand orchestrer

Quand la commande couvre **plusieurs axes indépendants**, chacun jugeable par une mesure
(« stabiliser la plateforme », « auditer tout le corpus »). Pour un seul sujet, une seule session
suffit : l'orchestration ajoute un coût de lecture et de vérification qui ne se rembourse que si
les axes avancent réellement en parallèle.

## Le rôle de l'orchestratrice

- Elle **découpe** la commande en axes, et donne à chacun des **critères de sortie mesurables**
  (« zéro erreur d'exécution sur 24 h », « chaque matière a un taux mesuré »), jamais une
  intention (« améliorer la performance »).
- Elle **n'écrit pas le code des axes**. Elle écrit les briefs, lance, vérifie, clôture, et rend
  compte au propriétaire. Ce qu'elle pousse elle-même se limite à la synthèse (topo, revue).
- Elle **vérifie chaque livrable là où il agit** : sur `main`, dans le run, en production — pas
  dans le compte rendu de la session fille (`STATUS.md` § 8, L-10).
- Elle **porte les décisions** : ce que les axes renvoient au propriétaire arrive chez lui en une
  seule liste, avec une recommandation par point
  ([`base-de-connaissances.md`](../base-de-connaissances.md) § 7).

## Avant chaque vague : la lecture d'état

Un constat de la veille est périmé (`STATUS.md` § 8, L-1). Avant de lancer quoi que ce soit, lire :

1. le sommet de `main` dans les deux dépôts, et les PR ouvertes ;
2. les issues de gardes ouvertes et les runs rouges depuis la dernière vague ;
3. la production : erreurs d'exécution, dernière sauvegarde, dernier déploiement ;
4. le quota du compte qui paie les sessions (fenêtre de cinq heures et plafond hebdomadaire).

C'est cette lecture, et non le plan de la veille, qui décide de la vague : deux des quatre vagues
du chantier ont été réorientées par elle (des tests nocturnes morts depuis trois nuits ; 36 h sans
sauvegarde).

## Le brief

Une session fille ne sait que ce que le brief lui dit. Il tient en sept blocs :

```text
Titre : <Chantier> <Axe><lettre> — <la mission en une ligne>

1. Contexte        : la commande du propriétaire, la phase, ce qui est gelé.
2. À lire d'abord  : AGENTS.md, le rapport de l'axe (sa section « Reprise »), deux ou trois
                     fichiers nommés. Pas « toute la documentation ».
3. Faits à vérifier : ce que l'orchestratrice a constaté, daté, avec la commande qui le
                     re-constate. La session les vérifie avant de s'y fier.
4. Mission         : étapes ordonnées, chacune avec la PREUVE attendue (un run, une mesure,
                     un test qui échouait avant).
5. Hors périmètre  : ce qu'elle ne touche pas (autres axes, fonctionnalités, la prod en écriture).
6. Règles          : celles du § « Règles qui ont tenu » ci-dessous.
7. Clôture         : la trace à écrire (rapport d'axe, ligne au journal de STATUS.md), puis un
                     dernier message « <Axe> clôturable » avec PR, runs et restes.
```

Un brief qui ne peut pas remplir le bloc 4 n'est pas mûr : la mission n'est pas encore comprise.

## Dimensionner

- **Une mission = une session bornée = un livrable vérifiable.** Une session qui « continue
  l'axe » sans borne ne se clôture jamais. Mieux vaut une suite `R1`, `R1b`, `R1c`, chacune finie.
- **Deux sessions actives au plus.** Sept lancées ensemble ont épuisé le quota du compte en un
  jour ; onze avaient figé les déploiements un mois plus tôt (`STATUS.md` § 8, L-9).
- **Compter avant de lancer.** Mesuré sur le sondage de justesse : un lot de chapitres coûte
  environ 4 minutes et 200 000 jetons ; vingt lots dans une session consomment les deux tiers
  d'une fenêtre de cinq heures. Une vague se taille sur ce qui reste du quota, pas l'inverse.
- **Le coût par lot ne dit rien de la vitesse.** Mesuré le 2026-12-11 : un dollar dépensé par une
  session fille du palier le plus capable pèse environ un point de la fenêtre de cinq heures ;
  cinq filles (71 $) l'ont menée de 23 % à 100 %, et une session de justesse à quinze lots a
  dépensé 47 $ en 47 minutes. Une seule fille coûteuse à la fois.
- **La fenêtre est partagée.** Les autres sessions du compte — campagnes de contenu, usage du
  propriétaire — y puisent aussi. Lire l'utilisation sur une fille avant de lancer, et garder une
  marge : une saturation arrête tout le monde, propriétaire compris.
- **Un rappel peut ne jamais sonner.** Un réveil planifié qui tombe pendant une saturation n'est
  pas rejoué à la remise à zéro : le 2026-12-11, le contrôle du soir n'a été lu que dix-sept
  heures plus tard. Tout rappel dont dépend une preuve se double d'un second, posé après la
  remise à zéro (`STATUS.md` § 8, L-15).
- **Le palier de modèle suit la mission.** Le plus capable pour ce qui demande du jugement :
  audit, diagnostic d'une panne, arbitrage d'un désaccord, sécurité. Le palier intermédiaire pour
  appliquer une correction déjà spécifiée ou un balayage mécanique. Aucun modèle pour ce qu'un
  script sait faire ([`etude-ia-vs-deterministe.md`](./etude-ia-vs-deterministe.md)). Les
  identifiants de modèle ne s'écrivent que dans [`harness/models.json`](../../harness/models.json).
- **Étiqueter** chaque session (le chantier, l'axe, la vague) : c'est ce qui permet de les
  retrouver et de les compter trois semaines plus tard.

## Clôturer une session fille

Une session se clôture quand **tout** ceci est constaté par l'orchestratrice :

1. le livrable est sur `main` (lu dans le dépôt), et pour du contenu, **publié** (run
   `apply-content` vert, pas d'issue `content-drift`) ;
2. le déploiement ou la migration correspondante a eu lieu ;
3. la session n'a rien de non poussé et aucune PR ouverte ;
4. la trace est écrite : rapport d'axe à jour, ligne au journal de `STATUS.md`.

Alors seulement elle est archivée — et elle l'est sans attendre : une session finie qui reste
ouverte brouille le compte.

**L'exception qui a coûté trois nuits.** Quand l'effet d'un livrable ne se lit que **dans le
temps** — un nightly, un cron, une garde planifiée — le merge ne prouve rien. Avant de clôturer,
écrire qui lira le prochain passage et quand (un rappel planifié, une ligne « Reste à constater »
dans le rapport d'axe). Une session qui avait touché les tests nocturnes a été clôturée au merge ;
ils n'ont plus démarré pendant trois nuits (`STATUS.md` § 8, L-12).

## Règles qui ont tenu

- **La production est en lecture seule pour les sessions filles.** Une écriture hors chaîne
  (révoquer des sessions, supprimer un artefact) exige un ordre explicite du propriétaire ; c'est
  l'orchestratrice qui l'exécute et qui l'écrit au rapport ([`mode-run.md`](../mode-run.md) § 1.2).
- **« Continue » n'est pas une approbation.** Un acte destructif ou visible de l'extérieur attend
  une réponse qui le nomme.
- **Un refus ne se contourne pas.** Permission refusée, garde rouge, proxy qui bloque une
  suppression : on le rapporte, on ne cherche pas un autre chemin vers le même acte.
- **Le dépôt du moteur est public.** Rien d'exploitable dans un titre de PR, un message de commit
  ou un document : le détail d'un incident de données reste au dépôt privé.
- **Sonder la production avec retenue** : pas de boucle de requêtes, pas de compte créé, pas de
  test de charge. Les sondes automatiques reçoivent parfois le défi de sécurité de Vercel ; ce
  n'est pas une panne ([`mode-run.md`](../mode-run.md) § 2.1).
- **Une session n'attend pas l'orchestratrice pour finir proprement** : la règle du dépôt (une
  branche poussée est une PR à faire atterrir, `AGENTS.md`, Definition of Done 8) s'applique à
  chaque fille.

## Mettre en pause, reprendre

- **Pause** : dire aux sessions actives de finir proprement (pousser, écrire la trace, s'arrêter),
  attendre qu'elles n'aient plus rien de non poussé, les archiver. Un rappel planifié se
  **désactive**, il ne se supprime pas : sa consigne est l'état de reprise.
- **Reprise** : refaire la lecture d'état, puis prendre la première ligne de
  [`base-de-connaissances.md`](../base-de-connaissances.md) § 8. Chaque rapport d'axe porte une
  section « Reprise » écrite pour une session qui n'a rien lu.

## Rendre compte au propriétaire

En clair, sans jargon de session : ce qui est **fait et prouvé** (avec le numéro de PR), ce qui
est **cassé ou incertain** (dit comme tel), et ce qui **l'attend, lui** (une liste, une
recommandation par point). Une question n'est posée que si la réponse change la suite ; tout le
reste s'exécute.
