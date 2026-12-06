import { createFileRoute, isNotFound, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SubjectHubSkeleton } from "@/features/quest/components/subject-hub-skeleton";
import { useT } from "@/lib/i18n";
import { getSubject, getSubjectParcours } from "@/features/quest";
import { useAuth } from "@/features/auth";
import { SubjectHub } from "@/features/quest/components/subject-hub";
import { PageShell } from "@/components/ui/page-shell";
import { pageTitle } from "@/lib/i18n/head";
import { getShellLocale } from "@/lib/i18n/shell-locale";
import { parcoursName } from "@/shared/lib/parcours-locale";
import { isRtlText } from "@/shared/lib/utils";
import {
  breadcrumbJsonLd,
  itemListJsonLd,
  publicPageHead,
  seedOnServer,
} from "@/shared/lib/public-page-seo";
import { CatalogueNotFound } from "./-catalogue-not-found";
import { WaitingForNetwork, isWaitingForNetwork } from "@/components/ui/query-wait-state";

/**
 * Public subject page — « Référence » register (chantier C8). Thin: fetches the
 * subject (anon-capable) and hands it to <SubjectHub/>. No auth guard (under the
 * public `_public` coquille).
 */
export const Route = createFileRoute("/_public/matiere/$subjectId")({
  // Rendu serveur de la page publique (`public-page-seo.ts`) : le loader ne tourne
  // utilement qu'au SSR, où il précharge la version ANONYME de la page et calcule
  // son <head> ; le composant la montre en `placeholderData` jusqu'à ce que sa
  // propre requête réponde. Derrière `import.meta.env.SSR`, ce code (et son
  // `<head>`) sort du bundle client — le loader y rend `null`.
  loader: ({ params }) => (import.meta.env.SSR ? seedMatiere(params.subjectId) : null),
  head: ({ loaderData }) =>
    loaderData?.head ?? { meta: [{ title: pageTitle((t) => t.public.titles.subject) }] },
  component: MatierePage,
  // Une matière qui n'existe pas : HTTP 404 dans la coquille publique (voir
  // `seedMatiere`), pas un écran d'erreur servi en 200.
  notFoundComponent: () => <CatalogueNotFound />,
});

/** SSR seulement : le sommaire anonyme de la matière et son <head>. */
async function seedMatiere(subjectId: string) {
  const data = await seedOnServer("matiere", async () => {
    const server = await import("@/features/quest/quest.server");
    return server.getSubject({ data: { subjectId } });
  });
  // Matière absente : `getSubject` a levé `notFound()`, que `seedOnServer` laisse
  // passer — la page répond 404. `null` ici = lecture en panne → 200, le client recharge.
  if (!data) return null;
  const { subject, chapters } = data;
  // Le niveau : `getSubject` ne le rend JAMAIS à l'anonyme (sa RPC lui est refusée),
  // donc jamais au rendu serveur — lecture directe, d'appoint (`null` si elle échoue).
  const parcours =
    data.parcours ??
    (await seedOnServer("matiere-niveau", async () => {
      const server = await import("@/features/quest/quest.lesson.server");
      return server.getSubjectParcours({ data: { subjectId } });
    }));
  const path = `/matiere/${subjectId}`;
  const chapterTitles = chapters.map((c) => c.title).join(" · ");
  // Le titre nomme le NIVEAU : 88 pages de matière sur 129 partageaient le leur
  // (« English » × 21, « الرياضيات » × 9) tant qu'il manquait.
  // L'onglet dans la langue de la requête ; le JSON-LD reste en français, la langue
  // que reçoit un robot (sans cookie).
  const named = (name: string) => (parcours ? `${subject.name_fr} — ${name}` : subject.name_fr);
  const head = publicPageHead({
    title: named(parcours ? parcoursName(parcours, getShellLocale()) : ""),
    description:
      subject.description || `Cours, résumés et exercices corrigés, gratuits : ${chapterTitles}`,
    path,
    contentLanguage: subject.content_language,
    jsonLd: [
      // Fil d'Ariane : niveau › matière.
      breadcrumbJsonLd([
        ...(parcours ? [{ name: parcours.name_fr, path: `/niveau/${parcours.id}` }] : []),
        { name: subject.name_fr, path },
      ]),
      // Les cours de la matière, dans l'ordre du programme.
      ...(chapters.length > 0
        ? [
            itemListJsonLd(
              named(parcours?.name_fr ?? ""),
              chapters.map((c) => ({ name: c.title, path: `/chapitre/${c.id}` })),
            ),
          ]
        : []),
    ],
  });
  return { data, parcours, head };
}

function MatierePage() {
  const { subjectId } = Route.useParams();
  const { user } = useAuth();
  const fetchSubject = useServerFn(getSubject);
  const t = useT();
  const seed = Route.useLoaderData();
  const { data, isLoading, isError, error, refetch, fetchStatus } = useQuery({
    queryKey: ["subject", subjectId],
    queryFn: () => fetchSubject({ data: { subjectId } }),
    placeholderData: seed?.data,
    // Trois nouveaux essais ne feront pas exister une matière (même règle que le cours).
    retry: (failures, err) => !isNotFound(err) && failures < 3,
  });
  // Le niveau du visiteur SANS compte : `getSubject` ne le lui rend pas (voir
  // `seedMatiere`). Sans cette lecture, le lien de retour vers le niveau
  // n'existait que pour un élève connecté — ni pour un visiteur, ni pour un robot.
  const fetchParcours = useServerFn(getSubjectParcours);
  const { data: anonParcours } = useQuery({
    queryKey: ["subject-parcours", subjectId],
    queryFn: () => fetchParcours({ data: { subjectId } }),
    placeholderData: seed?.parcours,
    enabled: !!data && !data.parcours,
    staleTime: Infinity,
  });

  // Navigation client vers une matière qui n'existe pas : « introuvable », pas
  // « réessayer » — un nouvel essai ne mènerait nulle part.
  if (isError && isNotFound(error)) return <CatalogueNotFound />;

  if (isError) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <EmptyState
          icon={CloudOff}
          tone="error"
          title={t.errors.subjectLoadFailed}
          action={
            <Button variant="outline" onClick={() => refetch()}>
              {t.common.retry}
            </Button>
          }
        />
      </div>
    );
  }

  // é38 lot 4 (R-9) : sans réseau la lecture est en PAUSE, pas en cours — le dire,
  // au lieu d'un chargement qui ne finira pas. Elle repart seule à son retour.
  if (isWaitingForNetwork({ fetchStatus, data })) {
    return <WaitingForNetwork onRetry={() => refetch()} />;
  }

  if (isLoading || !data) {
    return <SubjectHubSkeleton />;
  }

  return (
    <>
      <SubjectHub
        subject={data.subject}
        chapters={data.chapters}
        exercises={data.exercises}
        progress={data.progress}
        quizPassedByChapter={data.quizPassedByChapter}
        parcours={data.parcours ?? anonParcours ?? null}
        recall={data.recall}
        isAuthenticated={!!user}
        unrestricted={data.viewer.unrestricted}
      />
      {/* Le sommaire, en LIENS : le hub replie ses chapitres et ne rend le lien d'un
          cours que dans l'accordéon ouvert — un seul sur N dans le HTML du serveur
          (constat du 2026-11-12). Ici chaque cours est à un clic de sa matière, pour
          l'élève qui cherche un chapitre comme pour un robot sans JavaScript. */}
      {data.chapters.length > 1 && (
        <PageShell className="pt-0">
          <nav aria-labelledby="matiere-sommaire">
            <h2
              id="matiere-sommaire"
              className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
            >
              {t.public.reader.toc}
            </h2>
            {/* `dir` sur la LISTE, d'après les titres : une matière en arabe se lit de
                droite à gauche, colonnes comprises (le n° 1 à droite). */}
            <ol
              dir={data.chapters.some((chapter) => isRtlText(chapter.title)) ? "rtl" : "ltr"}
              className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2"
            >
              {data.chapters.map((chapter, index) => (
                <li key={chapter.id}>
                  <Link
                    to="/chapitre/$chapterId"
                    params={{ chapterId: chapter.id }}
                    className="text-sm text-muted-foreground transition hover:text-primary hover:underline"
                  >
                    <span className="tabular-nums">{index + 1}.</span> {chapter.title}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
        </PageShell>
      )}
    </>
  );
}
