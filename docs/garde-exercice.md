# Garde d'exercice — copie neutralisée, sorties de fenêtre comptées

> Besoin du propriétaire (2026-11-29) : un élève copiait l'énoncé d'un exercice dans un
> assistant IA, ou ouvrait une autre fenêtre pour y chercher la réponse, puis revenait la saisir.
> Ce document dit ce que la garde fait, ce qu'elle ne peut pas faire, et où vit chaque morceau.

## Ce qu'un site peut faire — et ce qu'il ne peut pas

Un navigateur ne permet **pas** d'interdire l'ouverture d'une autre fenêtre, d'un autre onglet
ou d'une autre application. Il ne voit pas un téléphone posé à côté de l'écran, et ne bloque pas
une capture d'écran. La garde ne prétend rien de tout cela. Elle fait cinq choses :

1. **Rendre la copie coûteuse.** Pendant une partie, copier, couper, coller, le menu contextuel,
   le glisser-déposer, l'impression et les raccourcis associés (`Ctrl/⌘ + P/S/U`, `Ctrl/⌘ + A`
   hors d'un champ de saisie) sont neutralisés ; la zone de jeu n'est pas sélectionnable (les
   champs de saisie le restent) et disparaît de l'impression.
2. **Masquer la question hors de la fenêtre.** Dès que la fenêtre perd le focus ou que l'onglet
   est masqué, l'énoncé et les choix sont cachés : deux fenêtres côte à côte ne se lisent plus en
   même temps. Le contenu reste monté — rien de la saisie en cours n'est perdu.
3. **Compter les sorties, et le dire.** Une absence d'au moins `GUARD_MIN_AWAY_MS` (3 s) est une
   _sortie comptée_ ; la touche « Impr. écran » en est une aussi. Au retour, l'élève lit ce que la
   sortie coûte et reprend lui-même. Le compte vit **dans la session, au serveur** : un
   rechargement ne le remet pas à zéro.
4. **Voir aussi le départ de page.** Taper une autre adresse dans le même onglet, ou fermer
   l'onglet, détruit la page : aucun « retour » ne s'y produit. Tant que la fenêtre est quittée,
   l'appareil retient donc « partie + instant du départ » (`GUARD_AWAY_KEY`, une seule clé,
   jamais envoyée) ; la page qui rouvre la **même** partie compte la sortie, à partir de
   `GUARD_MIN_PAGE_LEAVE_MS` (10 s — un simple rechargement, même lent, ne coûte rien).
5. **Imposer le plein écran.** Un navigateur n'accorde le plein écran qu'à un geste : il est
   demandé au **premier clic ou à la première touche** de la partie, puis gardé. En sortir
   (Échap, F11, bouton du navigateur) **masque la question et compte une sortie** ; un bouton
   du masque y ramène. Si la fenêtre est déjà quittée, cette absence est comptée à son
   retour — jamais deux fois. Là où l'API n'existe pas (**Safari sur iPhone**) ou est refusée,
   la garde vit sans plein écran : on ne bloque jamais un élève pour son appareil. En fin de
   partie, l'écran redevient normal.

## La sanction

À partir de `GUARD_NO_REWARD_DEPARTURES` (3) sorties comptées, la partie **ne compte plus** :

- **ni XP ni pièces** — exactement comme une partie « trop rapide ». C'est
  `submit_exercise_attempt` qui en décide, en lisant `exercise_sessions.focus_losses` ; le
  résultat porte `leftWindow` et `focusLosses`, et l'écran de résultat en donne la raison
  (`noXpReason`) ;
- **ni étoile de chapitre** — `mission_is_counted` exclut la tentative (20261129130000) ;
- **ni quiz de compréhension franchi** — `chapter_quiz_cleared` l'exclut aussi, et son miroir
  client (`quizPassedByChapter`, `quest.server.ts`) avec lui.

Les sorties sont gelées sur la tentative (`attempts.focus_losses`, recopiées de la session par
un déclencheur à l'insertion) : c'est ce qui permet aux deux définitions ci-dessus — et au
parent — de les lire.

Ce que la sanction ne touche **pas** : le score, la correction, la boucle de révision, et ce qui
est **déjà inscrit** au grand livre des étoiles (R-6, [`etoiles-et-sceaux.md`](./etoiles-et-sceaux.md)) :
la garde retient un gain, elle n'en reprend aucun.

## Le parent le voit

Chaque ligne d'exercice du suivi quotidien (parent connecté ou lien de suivi par code) porte,
quand il y en a eu, « **3 sortie(s) de fenêtre** » — un fait, sans couleur
d'alerte ni verdict. C'est le seul levier contre ce qu'aucun navigateur ne voit : un téléphone
posé à côté. Source : `_student_daily_report_json` (`focusLosses`), rendu par
`daily-activity.tsx`.

## Où vit chaque morceau

| Morceau                                               | Fichier                                                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Écoute du document, compte local, seuils              | `src/shared/lib/exercise-guard.ts` (`useExerciseGuard`)                                                               |
| Zone gardée, masque, avis de retour                   | `src/components/game/exercise-guard.tsx` (`ExerciseGuardZone`, `GuardedQuestionZone`)                                 |
| Libellés (langue du contenu, FR / EN / AR)            | `src/shared/lib/quest-labels.ts` (`guard*`)                                                                           |
| Déclaration d'une sortie                              | `src/features/quest/quest.guard.server.ts` (`reportSessionDeparture`)                                                 |
| Compte au serveur, borne d'horloge, porte de sanction | `supabase/migrations/20261129100000_exercise_guard_departures.sql`                                                    |
| Preuve SQL                                            | `supabase/tests/110_exercise_guard_departures.test.sql`                                                               |
| Étoiles, quiz, suivi parental                         | `supabase/migrations/20261129130000_exercise_guard_stars_and_parent.sql`, preuve `supabase/tests/117_…`               |
| Seuils                                                | `src/shared/constants/gamification.ts` (`GUARD_MIN_AWAY_MS`, `GUARD_MIN_PAGE_LEAVE_MS`, `GUARD_NO_REWARD_DEPARTURES`) |

## Périmètre

| Écran                                                              | Copie neutralisée, question masquée, sortie dite | Compte au serveur, sanction |
| ------------------------------------------------------------------ | ------------------------------------------------ | --------------------------- |
| Lecteur d'exercice (missions, boss, quiz de compréhension, Rappel) | oui, plein écran compris                         | oui — 3 sorties             |
| Registre sans compte (`/exercice`)                                 | oui                                              | non — rien à perdre         |
| Donjon, examen blanc, duel, test de niveau                         | oui, plein écran compris (`GuardedQuestionZone`) | non — décidé ainsi          |

- **Hors garde** : le compte de test (rôle `admin`), outil du test humain ; et la correction de
  fin de partie, où les réponses sont déjà données.
- **Le filet** : `src/components/game/__tests__/exercise-guard-coverage.test.ts` échoue dès qu'un
  fichier rend `<QuestionInput>` sans être servi dans une zone gardée (ou exempté avec sa raison).
  Un nouvel écran de question ne peut plus oublier la garde.
- **Décision du propriétaire (2026-11-29)** : pas de sanction sur le donjon, l'examen blanc ni
  le duel. Ces écrans gardent la friction (copie neutralisée, question masquée, plein écran,
  sortie dite) ; seul le lecteur d'exercice retire XP, pièces, étoile et quiz.

## Honnêteté sur la portée

Le navigateur **déclare** ses sorties : un client modifié peut se taire. Ce n'est pas une
frontière de sécurité — la seule qui en soit une reste la clé de correction, qui ne quitte jamais
le serveur. La garde est une friction honnête pour l'élève qui utilise l'application telle qu'elle
est servie. Côté serveur, deux garanties tiennent quand même :

- `exercise_sessions` n'est inscriptible que par ses RPC `SECURITY DEFINER` : un élève ne remet
  pas son compteur à zéro ;
- `record_session_departure` ne crédite jamais plus de secondes d'absence qu'il ne s'en est
  écoulé depuis l'ouverture de la partie.

Faux positifs connus, d'où le seuil de 3 s et les deux sorties tolérées : un appel entrant sur
téléphone, un clic sur la barre d'adresse, une boîte de dialogue du système ; et, pour le départ
de page, une partie laissée ouverte puis reprise plus tard (batterie vide, onglet fermé) — elle
compte une sortie, ce qui ne coûte rien à elle seule.
