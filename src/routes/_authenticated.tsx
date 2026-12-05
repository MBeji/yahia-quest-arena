import {
  createFileRoute,
  Outlet,
  Link,
  useNavigate,
  useLocation,
  useMatches,
} from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  useAuth,
  useMyRole,
  shouldRedirectToOnboarding,
  hubRouteForRole,
  isDeliberateSignOut,
  useSignOutToHome,
  useProfileLocaleSync,
} from "@/features/auth";
import { getPendingBetaCount } from "@/features/subscription";
import { getOpenReportsCount } from "@/features/content-report";
import { BetaBadge, BugReportLauncher, getOpenBugsCount } from "@/features/bug-report";
import { AiLauncher } from "@/features/ai/components/ai-launcher";
import { useClaimPlacementSessions } from "@/features/placement";
import { ClipboardList, Shield } from "lucide-react";
import { useT } from "@/lib/i18n";
import { rememberReturnTo } from "@/shared/lib/return-to";
import { sessionEndedByServer } from "@/shared/integrations/supabase/session-end";
import { isImmersivePath, isStudentOnlyPath } from "@/shared/lib/screens";
import { NetworkBanner } from "@/components/ui/network-banner";
import { MAIN_CONTENT_ID, SkipToContent } from "@/components/ui/route-announcer";
import { SettingsMenu } from "@/components/ui/settings-menu";
import { GoldAmbient } from "@/components/visual/gold-ambient";
import { AccountHud } from "@/components/account-hud";
import { GuideButton } from "@/components/guide/guide-button";
import { CrownMark } from "@/components/brand-mark";
import { StudentTabBar } from "@/components/student-tab-bar";
import { TAB_BAR_CLEARANCE, studentNavItems } from "@/components/student-nav";
// é40 lot 3 (R-13) — importé pour son EFFET : le module retient `beforeinstallprompt`, que le
// navigateur n'émet qu'une fois par page, bien avant l'écran de résultat qui s'en servira.
import "@/shared/lib/install-signals";

const NAV_LINK =
  "flex min-h-11 items-center gap-1.5 rounded-md px-3 py-1.5 text-muted-foreground transition hover:bg-[color:var(--gold)]/10 hover:text-champagne";
const NAV_ACTIVE = { className: "text-[color:var(--gold)] bg-[color:var(--gold)]/12" };

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // L'écran RENDU, pas l'adresse visée. `useLocation` change dès qu'une navigation part : pendant
  // qu'un élève quitte cette coquille pour une page publique, elle est encore montée et lisait déjà
  // « /programme » — la garde d'accueil le rattrapait et le ramenait à l'assistant (constaté en
  // rejouant le bouton Retour, 2026-11-21). Les gardes de rôle lisent donc la route affichée.
  const renderedPath = useMatches({
    select: (matches) => matches[matches.length - 1]?.pathname.replace(/(.)\/$/, "$1"),
  });
  const guardPath = renderedPath ?? location.pathname;
  const t = useT();
  // La fenêtre « Signaler un bug » a deux portes (pastille dès `lg`, menu des réglages
  // en dessous) : son état vit ici, au-dessus des deux.
  const [bugReportOpen, setBugReportOpen] = useState(false);

  // User role + active parcours for conditional nav and the onboarding guard.
  // Shared with every /admin guard via useMyRole — see that hook for why a single
  // shared query definition is required (cache-key collision otherwise locked
  // admins out of their consoles).
  const { role: userRole, currentParcoursId, hasProfile, isLoaded: meLoaded } = useMyRole();

  // é31 lot 4 (R-17) — la langue d'interface descend dans le profil, pour que les
  // notifications du soir parlent celle de l'élève. Ici parce que c'est le seul
  // endroit qui sait à la fois qui est connecté et quelle langue est affichée.
  useProfileLocaleSync(Boolean(user) && hasProfile);

  // é39 R-16 — les tests de niveau passés sur l'appareil AVANT le compte lui sont rattachés à la
  // première connexion : le bilan de départ suit l'élève, il n'a rien à refaire. Ici parce que tout
  // chemin d'entrée (inscription, connexion, Google, lien de confirmation) finit dans cette coquille.
  useClaimPlacementSessions(Boolean(user) && !loading);

  // Pending beta-access requests count for the admin nav badge.
  const fetchBetaCount = useServerFn(getPendingBetaCount);
  const { data: betaCount } = useQuery({
    queryKey: ["beta-pending-count"],
    enabled: userRole === "admin",
    staleTime: 60_000,
    queryFn: () => fetchBetaCount(),
  });
  const pendingBeta = betaCount?.count ?? 0;

  // Open content-error reports count for the admin nav badge.
  const fetchReportsCount = useServerFn(getOpenReportsCount);
  const { data: reportsCount } = useQuery({
    queryKey: ["open-reports-count"],
    enabled: userRole === "admin",
    staleTime: 60_000,
    queryFn: () => fetchReportsCount(),
  });
  const openReports = reportsCount?.count ?? 0;

  // Open bug reports count for the admin nav badge.
  const fetchBugsCount = useServerFn(getOpenBugsCount);
  const { data: bugsCount } = useQuery({
    queryKey: ["open-bugs-count"],
    enabled: userRole === "admin",
    staleTime: 60_000,
    queryFn: () => fetchBugsCount(),
  });
  const openBugs = bugsCount?.count ?? 0;
  // Une seule pastille pour les trois files : l'entrée « Console » remplace six
  // liens, elle doit porter leur signal cumulé sans le détailler.
  const adminPending = pendingBeta + openReports + openBugs;

  // Redirect unauthenticated users via effect (not during render)
  //
  // é38 lot 1 (R-4) : un visiteur qui n'a JAMAIS eu de session ici et suit un lien vers un écran de
  // compte retrouve, une fois connecté, la page qu'il voulait. Celui qui vient de se DÉCONNECTER, non :
  // sur un poste partagé, la page du précédent n'est pas pour le suivant.
  const signOutToHome = useSignOutToHome();
  const hadUser = useRef(false);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (user) {
      hadUser.current = true;
      return;
    }
    if (!loading) {
      // Une déconnexion VOULUE mène à l'accueil (`useSignOutToHome`) : la garde ne lui dispute pas
      // la navigation (audit du 2026-11-21, N-7 · arbitrage Q-4).
      if (isDeliberateSignOut()) return;
      // Une session que le SERVEUR vient de terminer (révoquée, déconnectée depuis un autre
      // appareil, rafraîchissement refusé) n'a pas été quittée : elle est morte sous les doigts de
      // l'élève. `/auth` le dit, et la reconnexion ramène ici — même règle que
      // `useExitOnRefusedSession`, qui ne voyait que les refus arrivés jusqu'à un écran d'erreur.
      if (sessionEndedByServer()) {
        rememberReturnTo(location.pathname + location.searchStr, Date.now(), "expired");
      } else if (!hadUser.current) rememberReturnTo(location.pathname + location.searchStr);
      // `replace` : l'écran de compte demandé ne reste pas dans l'historique. Poussé, il piégeait
      // le bouton Retour — revenir dessus relançait la garde, qui repoussait `/auth` (audit du
      // 2026-11-21, N-3).
      const left = navigate({ to: "/auth", search: { mode: "login" }, replace: true });
      // Une session qui MEURT ne passait par aucune des deux déconnexions voulues : ce que le
      // compte avait servi restait en cache, et le compte SUIVANT sur ce poste le voyait le temps
      // d'une relecture. Après le départ, comme `useSignOutToHome` — pour que les écrans du compte
      // ne relancent pas leurs lectures sans session.
      if (hadUser.current) void Promise.resolve(left).then(() => queryClient.resetQueries());
    }
  }, [loading, user, navigate, queryClient, location.pathname, location.searchStr]);

  // Profile-first onboarding guard: a signed-in STUDENT with no active parcours is
  // sent to /onboarding. Gated on the profile query having loaded (no flash) and
  // the user not already being on /onboarding (no redirect loop). Parents and
  // admins never enrol in a parcours (onboarding is the student track picker), so
  // they must be exempt — otherwise a parent who signs in / links a child via
  // their code is trapped in the student onboarding loop and can never reach
  // /parent-report (their whole feature set is unreachable).
  useEffect(() => {
    if (!user || !meLoaded) return;
    // Une navigation est en vol (l'adresse a déjà bougé, l'écran rendu pas encore) : on attend
    // qu'elle aboutisse. Sans cela, l'écran encore rendu (/parcours) et la requête de l'adresse
    // visée (`?redirect=/parcours`) relançaient la garde à chaque tour, chaque fois avec un
    // `redirect` imbriqué d'un cran de plus — boucle infinie (« Maximum update depth exceeded »)
    // pour tout élève sans parcours hors du Hall (stabilisation S4, 2026-12-02).
    if (location.pathname.replace(/(.)\/$/, "$1") !== guardPath) return;
    if (
      shouldRedirectToOnboarding({
        hasProfile,
        role: userRole,
        currentParcoursId,
        pathname: guardPath,
      })
    ) {
      // `replace`, même raison que la garde de connexion : Retour ne doit pas ramener sur
      // l'écran qui renvoie ici.
      // L'écran demandé voyage avec l'élève : l'assistant l'y ramène une fois sa classe choisie
      // (`?redirect=`, que personne n'émettait — il finissait toujours au Hall ; N-11).
      if (guardPath === "/dashboard") navigate({ to: "/onboarding", replace: true });
      else {
        navigate({
          to: "/onboarding",
          search: { redirect: guardPath + location.searchStr },
          replace: true,
        });
      }
    }
  }, [
    user,
    meLoaded,
    hasProfile,
    userRole,
    currentParcoursId,
    guardPath,
    location.pathname,
    location.searchStr,
    navigate,
  ]);

  // Un PARENT n'a ni profil de jeu ni parcours : les écrans d'élève (Hall, Arène, quête, boutique…,
  // déclarés `eleve` dans le registre des écrans) le renvoient à son Suivi. Décidé ICI, sur le rôle
  // que la coquille connaît déjà : `/dashboard` l'attendait de toute la charge du tableau de bord, et
  // les autres écrans s'affichaient à un parent, sans onglets (audit du 2026-11-21, N-8). `replace` :
  // l'écran d'élève n'entre pas dans son historique.
  useEffect(() => {
    if (!user || userRole !== "parent" || !isStudentOnlyPath(guardPath)) return;
    navigate({ to: hubRouteForRole(userRole), replace: true });
  }, [user, userRole, guardPath, navigate]);

  if (loading) {
    return (
      <div className="app-shell grid min-h-[100dvh] place-items-center bg-black-deep">
        <div className="font-display text-sm uppercase tracking-widest text-champagne/70">
          {t.common.loading}
        </div>
      </div>
    );
  }
  if (!user) {
    return null;
  }

  // The primary STUDENT destinations — one list (`studentNavItems`), rendered inline in the
  // desktop top nav here and by the bottom tab bar (`StudentTabBar`), which the public
  // shell mounts too for a signed-in student.
  const primaryNav = studentNavItems(t);
  // The parent gets a dedicated, minimal shell (D-4 / audit §F-1): its ONLY
  // destination (Suivi) — never the game nav, never a crowded bottom bar.
  const isParent = userRole === "parent";
  const showPrimaryNav = !isParent;
  // Where "home" is for this user — the logo and the account chip both aim at it.
  const hub = hubRouteForRole(userRole);
  // Hide the bottom tab bar on immersive play/flow screens so it never overlaps
  // an in-screen sticky CTA (quiz submit, lesson nav, onboarding). The Dungeon
  // LOBBY is no longer immersive (D-4 / audit §E-1): the nav stays until a run
  // actually starts — consistent with duel matches, which already keep the nav.
  // Les écrans immersifs sont déclarés dans le registre des écrans (`shared/lib/screens.ts`).
  const immersive = isImmersivePath(location.pathname);

  return (
    <div className="app-shell relative min-h-[100dvh] bg-black-deep">
      <SkipToContent label={t.common.skipToContent} />
      <GoldAmbient />
      {/* z-30 (above <main>'s z-10): the header hosts inline pop-overs (language
          menu) that open over the page content. At equal z-index the later <main>
          painted on top and the dashboard grid intercepted the dropdown clicks. */}
      <header className="relative z-30 border-b border-[color:var(--gold)]/15 bg-surface-2 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* The logo goes to the user's OWN hub: a parent has no Heroes' Hall, and
              pointing them at /dashboard only to bounce them back to /parent-report
              made the header look like it looped. */}
          <Link to={hub} className="flex min-h-11 min-w-11 items-center gap-2">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[image:var(--gradient-gold)] shadow-gold">
              <CrownMark className="h-5 w-5 text-primary-foreground" />
            </div>
            {/* Masquée À L'ŒIL sous `sm`, jamais au lecteur d'écran : un `hidden` retirait
                aussi le nom du lien, qui n'était plus qu'une image muette sur téléphone. */}
            <span className="sr-only font-brand text-base font-bold tracking-wider sm:not-sr-only">
              Na9ra <span className="text-gradient-gold">Nal3ab</span>
            </span>
          </Link>
          <span className="hidden shrink-0 sm:inline-flex">
            <BetaBadge />
          </span>
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto sm:gap-2 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Primary destinations: inline on desktop; on mobile/tablet they
                live in the fixed bottom tab bar (rendered below the shell).
                Parents don't get the game nav — their shell is Suivi-only. */}
            <div className="hidden items-center gap-1 sm:gap-2 lg:flex">
              {showPrimaryNav &&
                primaryNav.map(({ to, Icon, label }) => (
                  <Link
                    key={to}
                    to={to}
                    className={NAV_LINK}
                    activeProps={NAV_ACTIVE}
                    aria-label={label}
                    title={label}
                  >
                    <Icon className="h-4 w-4 shrink-0" /> <span>{label}</span>
                  </Link>
                ))}
            </div>
            {isParent && (
              <Link
                to="/parent-report"
                className={NAV_LINK}
                activeProps={NAV_ACTIVE}
                aria-label={t.layout.parentReport}
                title={t.layout.parentReport}
              >
                {/* Parent shell: Suivi is the ONLY destination, so it stays
                    labelled at every width (audit §F-1: no icon-only nav). */}
                <ClipboardList className="h-4 w-4 shrink-0" /> <span>{t.layout.parentReport}</span>
              </Link>
            )}
            {userRole === "admin" && (
              // Les six consoles (+ « Économie », que rien ne liait) vivent
              // désormais dans le pôle /console. La pastille agrège leurs files
              // d'attente : l'admin garde le signal d'un coup d'œil, pour une
              // entrée au lieu de six.
              <Link
                to="/console"
                className={NAV_LINK}
                activeProps={NAV_ACTIVE}
                aria-label={t.layout.console}
                title={t.layout.console}
              >
                <Shield className="h-4 w-4 shrink-0" />{" "}
                <span className="hidden lg:inline">{t.layout.console}</span>
                {adminPending > 0 && (
                  <span className="ms-1 rounded-full bg-[image:var(--gradient-gold)] px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
                    {adminPending}
                  </span>
                )}
              </Link>
            )}
          </nav>
          {/* Compte + réglages, épinglés HORS de la nav scrollable. Langue, thème,
              son et déconnexion — quatre contrôles permanents — ont fondu dans UN
              engrenage : le cluster ne peut plus élargir le document sur un
              téléphone de 360 px (débordement iPhone 13), et le réglage reste à un
              tap. `min-w-0` : la puce AccountHud garde le droit de se tronquer. */}
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {/* « Aide » : le mode d'emploi de l'écran affiché, à un tap, partout —
                y compris pendant une quête ou un cours (écrans immersifs). */}
            <GuideButton />
            <AccountHud to={hub} />
            <SettingsMenu
              onSignOut={() => void signOutToHome(t.layout.logoutToast)}
              onReportBug={() => setBugReportOpen(true)}
            />
          </div>
        </div>
      </header>
      {/* é38 lot 4 — l'en-tête connecté défile avec la page : le bandeau, lui, reste. */}
      <NetworkBanner className="sticky top-0 z-20" />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={
          immersive || !showPrimaryNav
            ? "relative z-10 pb-[env(safe-area-inset-bottom)] outline-none"
            : `relative z-10 outline-none ${TAB_BAR_CLEARANCE}`
        }
      >
        <Outlet />
      </main>
      {/* Beta-phase bug report. Dès `lg` une pastille flottante, sauf sur les écrans
          immersifs (quête, cours, onboarding, examen) où elle recouvrirait un bouton
          collé en bas ; sous `lg` c'est une ligne du menu des réglages, sur tous les
          écrans — la fenêtre, elle, est toujours montée. */}
      <BugReportLauncher
        open={bugReportOpen}
        onOpenChange={setBugReportOpen}
        floating={!immersive}
      />
      {/* La bulle IA — permanente, y compris grisée (arbitrage du 2026-08-27,
          qui renverse R-1 d'é29). Elle se tait d'elle-même sur les épreuves
          notées : l'autre moitié de R-1 est une règle d'anti-triche, pas de
          découverte. `authenticated` vient de la ROUTE, comme pour la Forge —
          une feature n'importe pas `@/features/auth`. */}
      <AiLauncher authenticated />
      {/* Mobile/tablet bottom tab bar — primary navigation for touch. Hidden on
          desktop (lg) where the top nav carries the same destinations, on
          immersive screens to avoid overlapping their in-screen CTAs, and for
          parents (their Suivi-only shell lives in the top bar — D-4). */}
      {!immersive && showPrimaryNav && <StudentTabBar />}
    </div>
  );
}
