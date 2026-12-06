import { createFileRoute, isNotFound, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useI18n, useT } from "@/lib/i18n";
import { getChapterLesson } from "@/features/quest";
import { hasPassedChapterQuiz } from "@/features/quest/anon-quiz-gate";
import { useAuth } from "@/features/auth";
// Import DIRECT, pas via le barrel : `@/features/ai` réexporte la console
// parent et le lecteur de quiz forgé, et cette route est PUBLIQUE — passer
// par le barrel les ferait entrer dans le chunk d'entrée, que tout visiteur
// télécharge (budget `index-`, +58 Ko mesurés).
import { ForgeEntry } from "@/features/ai/components/forge-entry";
// Même raison, même précaution : import direct du seul composant utilisé.
import { TutorChatPanel } from "@/features/tutor/components/tutor-chat-panel";
import { PageShell } from "@/components/ui/page-shell";
import { pageTitle } from "@/lib/i18n/head";
import { getShellLocale } from "@/lib/i18n/shell-locale";
import { LessonReader } from "@/features/quest/components/lesson-reader";
import { SITE_URL } from "@/shared/constants/site";
import { dropLastChapter, rememberLastChapter } from "@/shared/lib/anon-continuity";
import { parcoursName } from "@/shared/lib/parcours-locale";
import {
  breadcrumbJsonLd,
  isUuid,
  publicPageHead,
  seedOnServer,
} from "@/shared/lib/public-page-seo";
import { CatalogueNotFound } from "./-catalogue-not-found";
import { WaitingForNetwork, isWaitingForNetwork } from "@/components/ui/query-wait-state";

/**
 * Public course reader route — « Référence » register (chantier C8). Thin: fetches
 * the chapter (anon-capable) and hands it to <LessonReader/>. No auth guard — it
 * lives under the public `_public` coquille.
 */
export const Route = createFileRoute("/_public/chapitre/$chapterId")({
  // `validateSearch` écrit à la main, SANS zod : le validateur vit dans l'arbre
  // de routes, donc dans le chunk d'index — un `z.object()` ici y ferait entrer
  // zod tout entier. Motif de `forge` et de `quest.$exerciseId`.
  //
  // `?chat=1` vient de la bulle IA : elle amène l'élève ici POUR discuter, et le
  // panneau s'ouvre donc déplié au lieu de lui demander un second clic. C'est une
  // INTENTION — le panneau la prend, puis `dropChatIntent` la retire de l'URL.
  validateSearch: (search: Record<string, unknown>): { chat?: boolean } =>
    search.chat === 1 || search.chat === "1" || search.chat === true ? { chat: true } : {},
  // Rendu serveur de la page publique (`public-page-seo.ts`) : le loader ne tourne
  // utilement qu'au SSR, où il précharge la version ANONYME de la page et calcule
  // son <head> ; le composant la montre en `placeholderData` jusqu'à ce que sa
  // propre requête réponde. Derrière `import.meta.env.SSR`, ce code (et son
  // `<head>`) sort du bundle client — le loader y rend `null`.
  loader: ({ params }) => (import.meta.env.SSR ? seedChapitre(params.chapterId) : null),
  head: ({ loaderData }) =>
    loaderData?.head ?? { meta: [{ title: pageTitle((t) => t.public.reader.defaultSubject) }] },
  component: ChapitrePage,
  // Un chapitre qui n'existe pas : HTTP 404 dans la coquille publique (voir
  // `seedChapitre`), pas un écran d'erreur servi en 200.
  notFoundComponent: () => <CatalogueNotFound />,
});

/** SSR seulement : la leçon anonyme et le <head> qui la décrit (titre, description, JSON-LD). */
async function seedChapitre(chapterId: string) {
  // Deux « introuvable », un seul 404 : l'adresse n'a pas la forme d'un uuid (aucune
  // lecture), ou la lecture a réussi sans rien rendre (`getChapterLesson` lève
  // `notFound()`, que `seedOnServer` laisse passer). Une lecture en ÉCHEC, elle,
  // rend `null` : la page reste un 200 que le client recharge.
  if (!isUuid(chapterId)) throw notFound();
  const data = await seedOnServer("chapitre", async () => {
    const server = await import("@/features/quest/quest.lesson.server");
    return server.getChapterLesson({ data: { chapterId } });
  });
  if (!data) return null;
  const { chapter, parcours } = data;
  const subject = chapter.subjects as { name_fr?: string; content_language?: string } | null;
  const path = `/chapitre/${chapterId}`;
  // Le titre nomme le NIVEAU : « Les fractions — Mathématiques · 6ème année ». Sans
  // lui, le même chapitre enseigné à deux niveaux donnait deux pages au même titre.
  const where = [subject?.name_fr, parcours ? parcoursName(parcours, getShellLocale()) : null]
    .filter(Boolean)
    .join(" · ");
  const head = publicPageHead({
    title: where ? `${chapter.title} — ${where}` : chapter.title,
    description: chapter.description || chapter.summary || chapter.lesson_content || "",
    type: "article",
    path,
    contentLanguage: subject?.content_language,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "LearningResource",
        name: chapter.title,
        learningResourceType: "lesson",
        isAccessibleForFree: true,
        ...(subject?.content_language ? { inLanguage: subject.content_language } : {}),
        ...(subject?.name_fr ? { about: subject.name_fr } : {}),
        ...(parcours ? { educationalLevel: parcours.name_fr } : {}),
        url: `${SITE_URL}${path}`,
        publisher: { "@type": "Organization", name: "Na9ra Nal3ab" },
      },
      // Fil d'Ariane : niveau › matière › cours.
      breadcrumbJsonLd([
        ...(parcours ? [{ name: parcours.name_fr, path: `/niveau/${parcours.id}` }] : []),
        ...(subject?.name_fr
          ? [{ name: subject.name_fr, path: `/matiere/${chapter.subject_id}` }]
          : []),
        { name: chapter.title, path },
      ]),
    ],
  });
  return { data, head };
}

function ChapitrePage() {
  const { chapterId } = Route.useParams();
  const { chat: openChat } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user, loading: authLoading } = useAuth();

  /**
   * `?chat=1` est une INTENTION, pas un état : elle vaut une fois, et le panneau
   * la consomme. On la retire donc de l'URL dès qu'il l'a prise — sans quoi le
   * clic SUIVANT sur la bulle produirait une adresse identique, donc aucune
   * navigation, donc plus rien du tout (c'est la panne du 2026-08-27, un cran
   * plus loin). `resetScroll: false` parce que ce retrait ne déplace personne :
   * le panneau vient précisément d'amener l'élève jusqu'à lui.
   *
   * C'est le PANNEAU qui déclenche ce retrait, jamais un effet d'ici : tant que
   * la session n'est pas résolue il n'est pas monté, et une intention retirée
   * avant qu'il existe serait une intention perdue.
   */
  const dropChatIntent = useCallback(() => {
    void navigate({ search: {}, replace: true, resetScroll: false });
  }, [navigate]);
  const fetchLesson = useServerFn(getChapterLesson);
  const t = useT();
  const { locale } = useI18n();
  const seed = Route.useLoaderData();
  const { data, isLoading, isError, error, refetch, fetchStatus } = useQuery({
    queryKey: ["lesson", chapterId],
    queryFn: () => fetchLesson({ data: { chapterId } }),
    placeholderData: seed?.data,
    // Trois nouveaux essais ne feront pas exister un chapitre : « introuvable »
    // s'affiche tout de suite (les pannes gardent les essais par défaut).
    retry: (failures, err) => !isNotFound(err) && failures < 3,
  });

  // Anonymous pass state lives on the device (anon-quiz-gate, 30 days) — read it
  // after mount only, so SSR and the first client render agree.
  const [anonQuizPassed, setAnonQuizPassed] = useState(false);
  useEffect(() => {
    if (!user && data?.quizGated) setAnonQuizPassed(hasPassedChapterQuiz(chapterId));
  }, [user, data?.quizGated, chapterId]);

  // é38 lot 5 : l'APPAREIL d'un visiteur sans compte retient le chapitre qu'il lit (30 jours),
  // pour la carte « Reprendre » de l'accueil. Jamais pour un connecté, ni avant de savoir qui lit.
  // Et un chapitre disparu du catalogue est oublié : la carte ne ramène pas à une page introuvable.
  const lessonTitle = data?.chapter.id === chapterId ? data.chapter.title : null;
  const lessonLang = data?.chapter.subjects?.content_language ?? null;
  const gone = isError && isNotFound(error);
  useEffect(() => {
    if (gone) dropLastChapter(chapterId);
    else if (!authLoading && !user && lessonTitle) {
      rememberLastChapter({ id: chapterId, title: lessonTitle, lang: lessonLang });
    }
  }, [gone, authLoading, user, chapterId, lessonTitle, lessonLang]);

  // Navigation client vers un chapitre disparu : la fonction serveur a répondu
  // « introuvable » — proposer « réessayer » ne mènerait nulle part.
  if (gone) return <CatalogueNotFound />;

  if (isError) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <EmptyState
          icon={CloudOff}
          tone="error"
          title={t.errors.chapterLoadFailed}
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
    return <LoadingState label={t.common.loading} className="min-h-[60dvh]" />;
  }

  // While the chapter's comprehension quiz is still to pass for THIS visitor
  // (signed-in: server truth; anonymous: device memory), the reader's single
  // CTA targets the quiz — never a locked exercise (étude 15, audit §D-4).
  const quizPassed = user ? data.quizPassed === true : anonQuizPassed;
  const quizCta =
    data.quizGated && !quizPassed && data.quizExerciseId
      ? { exerciseId: data.quizExerciseId }
      : null;

  return (
    <>
      {/* Le chemin de retour vers le NIVEAU, dans le HTML du serveur : le lecteur
          renvoie à la matière, rien ne remontait d'un cran de plus — ni pour l'élève
          arrivé par un lien partagé, ni pour un robot qui suit les liens. */}
      {data.parcours && (
        <PageShell width="reading" className="pb-0 pt-4">
          <Link
            to="/niveau/$parcoursId"
            params={{ parcoursId: data.parcours.id }}
            className="text-sm font-medium text-muted-foreground transition hover:text-primary"
          >
            {parcoursName(data.parcours, locale)}
          </Link>
        </PageShell>
      )}
      <LessonReader
        chapterId={chapterId}
        chapter={data.chapter}
        allChapters={data.allChapters}
        practiceExerciseId={data.practiceExerciseId}
        quizCta={quizCta}
        isAuthenticated={!!user}
        authLoading={authLoading}
      />
      {/* La Forge, atteignable « depuis le hub d'un chapitre » (étude 29 §2.1).
          L'entrée est montée ici, dans la ROUTE, et non dans `LessonReader` :
          une feature n'en importe pas une autre, et c'est la route qui sait déjà
          qui regarde. Elle rend `null` pour un visiteur anonyme comme pour un
          élève dont la Forge n'est pas activée (R-1) — pas de bouton grisé, pas
          de « bientôt ». */}
      <PageShell width="reading" className="pb-8">
        <ForgeEntry chapterId={chapterId} authenticated={!!user} />
        {/* Le chat du tuteur (é11 lot 3, US-8). Monté ici pour la même raison
            que la Forge juste au-dessus : c'est la ROUTE qui sait qui regarde,
            et une feature n'en importe pas une autre. Un visiteur anonyme n'a
            pas de tuteur et n'en voit pas la trace (R-1) ; un élève dont la
            porte est fermée par une épreuve en cours lit POURQUOI, en une
            phrase — le panneau ne disparaît plus sans un mot. */}
        {user ? (
          <TutorChatPanel
            chapterId={chapterId}
            openIntent={openChat === true}
            onIntentHandled={dropChatIntent}
          />
        ) : null}
      </PageShell>
    </>
  );
}
