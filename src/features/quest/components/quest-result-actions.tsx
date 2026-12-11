import { Link } from "@tanstack/react-router";
import { useI18n, useT } from "@/lib/i18n";

const SECONDARY =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-background/50 px-5 py-2.5 text-sm font-semibold hover:bg-background/80";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-[image:var(--gradient-gold)] px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-gold hover:scale-105";

/** Action buttons shown on the quest results screen. */
export function QuestResultActions({
  subjectId,
  nextExerciseId,
  onReplay,
}: {
  subjectId: string | null;
  nextExerciseId: string | null;
  onReplay: () => void;
}) {
  const t = useT();
  // Sous une matière en arabe, l'écran de résultat est posé de droite à gauche même quand
  // l'interface est en français ou en anglais (C-8). La flèche suivait ce `dir` hérité
  // (`rtl:-scale-x-100`) et pointait vers l'ARRIÈRE sous « Next quest » : relevé sur les
  // captures des écrans connectés (S4c, 2026-12-11). Elle suit la langue de l'INTERFACE.
  const { locale } = useI18n();
  const uiRtl = locale === "ar";
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      <Link to="/dashboard" className={SECONDARY}>
        {t.common.backToHall}
      </Link>
      {subjectId && (
        <Link to="/matiere/$subjectId" params={{ subjectId }} className={SECONDARY}>
          {t.quest.backToSubject}
        </Link>
      )}
      <button onClick={onReplay} className={SECONDARY}>
        {t.quest.replayQuest}
      </button>
      {nextExerciseId && (
        <Link
          to="/quest/$exerciseId"
          params={{ exerciseId: nextExerciseId }}
          className={PRIMARY}
          dir={uiRtl ? "rtl" : "ltr"}
        >
          {t.quest.nextQuest}{" "}
          {/* rtl-ok: la flèche est CHOISIE par la langue de l'interface — un miroir CSS suivrait
              le dir hérité de la matière, c'est précisément le défaut corrigé ici. */}
          <span aria-hidden="true" data-testid="next-quest-arrow">
            {uiRtl ? "←" : "→"}
          </span>
        </Link>
      )}
    </div>
  );
}
