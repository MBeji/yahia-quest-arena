import { Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * Le tableau de bord d'un élève dont le parcours n'a encore AUCUNE matière (S4d, 2026-12-11).
 *
 * Cas réel : `arabe` est publié sans matière en production. Sans cet encart, la zone
 * « Explorer » montrait « Voies à conquérir » sur une grille vide, et « Continuer » répondait
 * « Termine d'abord une quête de matière » — une quête qui n'existe pas. L'encart dit la vérité
 * (la classe se prépare) et ouvre les deux sorties réelles : les extras, ou une autre classe
 * depuis le programme. Libellés existants, trois langues : aucune clé nouvelle.
 */
export default function EmptyParcoursNotice() {
  const t = useT();
  const link =
    "inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold transition";
  return (
    <div
      data-testid="dashboard-empty-parcours"
      className="rounded-2xl border border-dashed border-border bg-card p-6 text-center"
    >
      <Clock className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
      <p className="mt-2 font-display text-lg font-bold">{t.public.niveau.comingSoonTitle}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t.public.niveau.comingSoonDesc}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          to="/extras"
          className={`${link} bg-primary text-primary-foreground hover:opacity-90`}
        >
          {t.onboarding.celebrateExtrasCta}
        </Link>
        <Link to="/programme" className={`${link} border border-border hover:bg-secondary/50`}>
          {t.public.header.programme}
        </Link>
      </div>
    </div>
  );
}
