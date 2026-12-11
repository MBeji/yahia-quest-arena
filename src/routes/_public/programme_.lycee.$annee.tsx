import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { headCatalogue, pageTitle } from "@/lib/i18n/head";
import type { TranslationKeys } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useT } from "@/lib/i18n";
import { getParcours, lyceeYearOf, useParcoursInterest } from "@/features/dashboard";
import { useAuth } from "@/features/auth";
import {
  LyceeYearSections,
  type CatalogueParcours,
} from "@/features/dashboard/components/parcours-catalogue";
import { publicPageHead, seedOnServer } from "@/shared/lib/public-page-seo";
import { rememberCurrentPage } from "@/shared/lib/return-to";
import { CatalogueNotFound } from "./-catalogue-not-found";

/**
 * Public lycée year page — the sections of ONE secondary year (étude 16 D-5,
 * R-2: one tree level per screen; the catalogue's Lycée block links here).
 * Thin: fetches the same anon-capable `getParcours` catalogue (shared query
 * key) and hands the year's sections to <LyceeYearSections/>. The interest
 * counts are public (D-7); voting from here requires an account (→ /auth).
 * The `programme_` file-name segment opts OUT of nesting under `/programme`
 * (that route is a leaf, not a layout).
 */
const YEARS = ["2eme", "3eme", "bac"] as const;
type Year = (typeof YEARS)[number];

/**
 * Le nom de chaque année dans la description (française, celle que reçoit un robot sans
 * cookie — même règle que les autres pages publiques), à la typographie du glossaire.
 */
const YEAR_DESCRIPTION: Record<Year, string> = {
  "2eme": "2e année secondaire",
  "3eme": "3e année secondaire",
  bac: "Baccalauréat (4e année secondaire)",
};

/** Le nom de l'année dans la langue de la requête — le même que le titre de la page. */
const YEAR_TITLE: Record<Year, (t: TranslationKeys) => string> = {
  "2eme": (t) => t.lycee.year2,
  "3eme": (t) => t.lycee.year3,
  bac: (t) => t.lycee.yearBac,
};

export const Route = createFileRoute("/_public/programme_/lycee/$annee")({
  // Une année qui n'existe pas (`/programme/lycee/xyz`) : HTTP 404, tranché sans
  // lecture. Sinon, rendu serveur des sections de l'année (`public-page-seo.ts`) :
  // cette page partait du serveur avec « Chargement… » — or c'est par elle seule
  // que le catalogue mène aux 15 niveaux du lycée. Derrière `import.meta.env.SSR`,
  // le préchargement sort du bundle client.
  loader: ({ params }) => {
    if (!YEARS.includes(params.annee as Year)) throw notFound();
    return import.meta.env.SSR ? seedLycee() : null;
  },
  // Un titre et une description PAR ANNÉE : les trois pages portaient le même
  // « Lycée · Na9ra Nal3ab », sans description propre.
  head: ({ params }) => {
    if (!YEARS.includes(params.annee as Year)) {
      return { meta: [{ title: pageTitle((t) => t.public.cycles.lycee) }] };
    }
    const year = params.annee as Year;
    // Le titre suit la langue de la requête (stabilisation S5e) : « 2ème année secondaire »
    // en dur sortait en français ancien dans les trois langues.
    // L'année arabe nomme déjà le cycle (« السنة الثانية ثانوي ») : on ne le répète pas.
    const t = headCatalogue();
    const label = YEAR_TITLE[year](t);
    const cycle = t.public.cycles.lycee;
    return publicPageHead({
      title: label.includes(cycle) ? label : `${label} — ${cycle}`,
      description: `${YEAR_DESCRIPTION[year]} du lycée tunisien, section par section\u00A0: cours, résumés et exercices corrigés, gratuits et sans inscription.`,
      path: `/programme/lycee/${params.annee}`,
    });
  },
  component: LyceeYearPage,
  notFoundComponent: () => <CatalogueNotFound />,
});

/** SSR seulement : le catalogue anonyme des niveaux. `null` en cas de panne (le client recharge). */
function seedLycee() {
  return seedOnServer("programme-lycee", async () => {
    const server = await import("@/features/dashboard/dashboard.server");
    return server.getParcours();
  });
}

function LyceeYearPage() {
  const t = useT();
  const navigate = useNavigate();
  const { annee } = Route.useParams();
  const { user } = useAuth();
  const fetchParcours = useServerFn(getParcours);

  const seed = Route.useLoaderData();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["parcours", "catalogue"],
    queryFn: () => fetchParcours(),
    placeholderData: seed ?? undefined,
  });

  const interest = useParcoursInterest({
    canVote: user != null,
    // Comme les portes de l'en-tête : la page est retenue, le visiteur y revient une fois
    // connecté (il atterrissait au Hall — audit de navigation du 2026-11-21, N-11).
    onRequireAuth: () => {
      rememberCurrentPage();
      void navigate({ to: "/auth", search: { mode: "login" } });
    },
  });

  if (isError) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <EmptyState
          icon={CloudOff}
          tone="error"
          title={t.errors.programmeLoadFailed}
          action={
            <Button variant="outline" onClick={() => refetch()}>
              {t.common.retry}
            </Button>
          }
        />
      </div>
    );
  }

  if (isLoading || !data) {
    return <LoadingState label={t.common.loading} className="min-h-[60dvh]" />;
  }

  const rows = data.parcours as CatalogueParcours[];
  const sections = rows.filter(
    (p) =>
      p.theme_id === "ecole-tn" &&
      p.grade_selectable !== false &&
      lyceeYearOf(p.grade_slug) === annee,
  );

  return <LyceeYearSections year={annee as Year} sections={sections} interest={interest} />;
}
