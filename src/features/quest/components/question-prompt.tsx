import { RichField } from "@/components/ui/svg-figure";

/**
 * L'énoncé d'une question dans le lecteur d'exercice.
 *
 * Deux registres :
 *  - **courant** — le titre de carte de toujours (`font-display`, 20-24 px) ;
 *  - **petit lecteur** (`youngReader`, 1ʳᵉ-4ᵉ de base, `isYoungReaderGrade`) — l'enfant de
 *    6 à 9 ans lit SEUL un texte entièrement vocalisé : grand corps (28 → 36 px), face
 *    arrondie `font-kids`, interligne large pour que fatḥa, kasra et shadda ne se
 *    chevauchent pas d'une ligne à l'autre, aucun interlettrage négatif (il casse la
 *    liaison des lettres arabes). Posé dans une bulle chaleureuse et colorée : un
 *    énoncé qui donne envie, pas une consigne d'examen. Couleurs prises aux tokens qui
 *    restent VIVES dans les deux thèmes (`flame`, `rarity-legendary`, `rarity-epic`) :
 *    en clair, `gold`/`primary`/`neon-magenta` sont tous le même teal — la bulle aurait
 *    été monochrome.
 *
 * La bulle est décorative ; l'énoncé reste un `h2` (le titre de la carte), et
 * l'étoile est masquée aux lecteurs d'écran.
 */
export function QuestionPrompt({ raw, youngReader }: { raw: string; youngReader: boolean }) {
  if (!youngReader) {
    return (
      <RichField raw={raw} as="h2" className="font-display text-xl font-semibold sm:text-2xl" />
    );
  }
  return (
    <div
      data-young-reader
      className="relative rounded-[2rem] border-2 border-flame/50 bg-gradient-to-br from-rarity-legendary/30 via-flame/15 to-rarity-epic/20 px-5 pb-4 pt-5 shadow-md sm:px-7 sm:pb-5 sm:pt-6"
    >
      <span
        aria-hidden="true"
        className="absolute -top-4 start-5 flex h-9 w-9 select-none items-center justify-center rounded-full border-2 border-flame/50 bg-surface-3 text-lg shadow-sm"
      >
        ⭐
      </span>
      <RichField
        raw={raw}
        as="h2"
        className="font-kids text-[1.75rem] font-bold leading-[2.1] tracking-normal text-foreground sm:text-[2.25rem]"
      />
    </div>
  );
}
