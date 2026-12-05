import type { BadgeTranslations } from "../badge.types";

export const frBadges: BadgeTranslations = {
  badgeCollection: {
    families: {
      debut: "Premiers pas",
      serie: "Séries",
      maitrise: "Maîtrise",
      arene: "Arène",
      saison: "Saison",
    },
    labels: {
      first_quest: { name: "Première quête", condition: "Terminer sa première mission" },
      level_10: { name: "Rang 10", condition: "Atteindre le niveau 10" },
      streak_7: { name: "Flamme de 7 jours", condition: "Tenir 7 jours consécutifs" },
      streak_30: { name: "Flamme légendaire", condition: "Tenir 30 jours consécutifs" },
      perfect_score: { name: "Score parfait", condition: "Obtenir 100\u00A0% sur une mission" },
      speed_demon: {
        name: "Démon de vitesse",
        condition: "Terminer une mission réussie en moins de 60 secondes",
      },
      math_blitz: {
        name: "Foudre de calcul",
        condition: "Obtenir 95\u00A0% ou plus sur une mission de mathématiques",
      },
      math_master: {
        name: "Maître des maths",
        condition: "Réussir 10 missions de mathématiques à 80\u00A0% ou plus",
      },
      polyglot: {
        name: "Polyglotte",
        condition: "Réussir une mission dans trois langues de contenu différentes",
      },
      boss_slayer: { name: "Tueur de boss", condition: "Franchir 10 étages de donjon au total" },
      collector: { name: "Collectionneur", condition: "Posséder 5 objets différents" },
      rich_kid: { name: "Riche héritier", condition: "Atteindre 500 pièces" },
      league_podium: {
        name: "Podium de ligue",
        condition: "Terminer une semaine de ligue en or, platine ou diamant",
      },
      event_rentree: {
        name: "Rentrée 2026",
        condition: "Relever le défi de la rentrée pendant sa fenêtre",
      },
      event_synthese: {
        name: "Devoirs de synthèse",
        condition: "Réussir 3 missions à 90\u00A0% pendant la quinzaine des devoirs de synthèse",
      },
      event_ramadan: {
        name: "Ramadan 1448",
        condition: "Jouer 3 missions pendant la quinzaine du Défi Ramadan",
      },
      event_revisions: {
        name: "Révisions de mai",
        condition: "Réussir 5 missions à 90\u00A0% pendant la quinzaine des révisions de mai",
      },
      // Étude 34 — les trois méta-badges des sceaux. La CONDITION est en clair
      // (é31 R-13) : un badge dont personne ne sait comment il tombe n'est pas
      // une reconnaissance, c'est une surprise.
      first_seal: {
        name: "Premier sceau",
        condition: "Obtenir son premier sceau de matière",
      },
      subject_elite: {
        name: "Matière d'élite",
        condition: "Obtenir le sceau ⭐⭐⭐⭐ d'une matière — tous ses chapitres maîtrisés",
      },
      parcours_covered: {
        name: "Classe couverte",
        condition: "Obtenir le sceau ⭐ de toutes les matières de sa classe",
      },
    },
    familyProgress: "{n}/{total}",
    locked: "À débloquer",
    collectionProgress: "Badges\u00A0: {n} sur {total}",
  },
};
