import type { ProgressTranslations } from "../progress.types";

export const frProgress: ProgressTranslations = {
  progress: {
    chapterStars: {
      tier1: "socle",
      tier2: "pratique",
      tier3: "boss",
      tier4: "élite",
      gaugeLabel: "{star} étoile(s) sur {total}",
      mastered: "Maîtrisé ✓",
      masteredWithNew: "Maîtrisé ✓ · ✨ {n} nouveauté(s)",
      rungCount: "{done}/{total}",
      legend: "Gagne l'étoile {star} en réussissant toutes les missions jusqu'à {tier}.",
      countedRule: "Une mission compte à partir de 60\u00A0%, en prenant ton temps.",
      none: "Aucune étoile pour l'instant",
      // Note de traduction : « acquise » et « à gagner » — jamais « perdue »,
      // « retard » ni « régression » (R-1). Une étoile ne redescend pas, donc la
      // langue n'a aucune raison de porter un verbe de perte.
    },
    newMissions: "✨ {n} nouvelle(s) mission(s)",
    newChapter: "✨ Nouveau chapitre",
    familyMissions: "Missions de la famille {done}/{total}",
    familyMissionsHint: "Elles rapportent des XP\u00A0; les étoiles restent celles du programme.",
    seal: {
      heading: "Sceaux de la matière",
      title: "Sceau {stars}",
      none: "Pas encore de sceau",
      earnedOn: "obtenu le {date}",
      next: "Prochain sceau {stars}\u00A0: {ready}/{total} chapitres prêts",
      nextWithNew:
        "Prochain sceau {stars}\u00A0: {ready}/{total} chapitres prêts (nouveaux\u00A0: {n})",
      rule: "Tu gagnes un sceau quand TOUS les chapitres de la matière ont l'étoile.",
    },
    effort: {
      heading: "Ton travail ici",
      missions: "Missions réussies\u00A0: {n}",
      xp: "{n} XP",
      chaptersStarted: "Chapitres commencés\u00A0: {started}",
      chaptersMastered: "Maîtrisés\u00A0: {mastered}",
    },
    celebration: {
      starTitle: "Étoile du chapitre\u00A0!",
      starTitlePlural: "{n} étoiles d'un coup\u00A0!",
      starBody: "Tu tiens l'étoile {star} de ce chapitre. Elle est à toi, définitivement.",
      starMastered: "Chapitre maîtrisé\u00A0: il ne te reste plus rien à y faire.",
      sealTitle: "Sceau {stars}",
      sealBody:
        "Tous les chapitres de cette matière portent l'étoile. C'est daté, et ça ne s'efface pas.",
      sealHint: "Touche pour revenir à ton résultat.",
    },
    anonPromise: "Connecte-toi pour garder tes étoiles.",
    noXp: {
      tooFast:
        "⏱️ Trop rapide — aucune XP. Prends le temps de lire et de comprendre chaque question.",
      leftWindow:
        "🚪 Trop de sorties de la fenêtre — aucune XP, et cette partie ne compte ni pour les étoiles ni pour valider le quiz. Reste sur la page de l'exercice du début à la fin.",
      underThreshold:
        "🎯 Sous {pct}\u00A0% — aucune XP. Répondre au hasard ne rapporte rien\u00A0: vise la compréhension.",
      notImproved:
        "✅ Déjà maîtrisé — pas de nouvelle XP. Bats ton meilleur score sur cet exercice pour en regagner.",
      fallback: "Aucune XP gagnée cette fois.",
    },
  },
};
