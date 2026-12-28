import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";

/**
 * LE PARENT QUI S'INSCRIT PAR GOOGLE (2026-12-28).
 *
 * Google ne transmet aucune métadonnée : le compte naît « élève » et le choix « Parent » était perdu
 * en route. La page le garde le temps de l'aller-retour, puis le pose avant de quitter l'écran.
 */
const mockNavigate = vi.fn();
const mockReplace = vi.fn();
const mockSearch: { mode: string; role?: "parent" } = { mode: "signup" };
const router = { history: { replace: mockReplace } };
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => ({
    ...opts,
    useSearch: () => mockSearch,
  }),
  useNavigate: () => mockNavigate,
  useRouter: () => router,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) =>
    React.createElement("a", { href: to }, children),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/features/parent-report", () => ({ linkStudentByCode: vi.fn() }));
const declareParentRole = vi.fn();
vi.mock("@/features/auth", () => ({
  bootstrapProfile: vi.fn(),
  declareParentRole: () => declareParentRole(),
}));
vi.mock("motion/react", () => ({
  motion: {
    div: ({ children, ...p }: { children?: React.ReactNode }) =>
      React.createElement("div", p, children),
  },
}));
vi.mock("@/shared/lib/motion", () => ({ useEntrance: () => ({}) }));
vi.mock("@/components/ui/language-switcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/shared/lib/product-events", () => ({ trackProductEvent: vi.fn() }));

const signInWithOAuth = vi.fn();
const mockOnAuthStateChange = vi.fn();
vi.mock("@/shared/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithOAuth: (...a: unknown[]) => signInWithOAuth(...a),
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: (...a: unknown[]) => mockOnAuthStateChange(...a),
    },
  },
}));

import { rememberReturnTo } from "@/shared/lib/return-to";
import { Route } from "../auth";

const AuthPage = (Route as unknown as { component: React.ComponentType }).component;

const sessionOf = (provider: string, at = new Date().toISOString()) => ({
  user: { id: "u1", identities: [{ provider, last_sign_in_at: at }] },
});

const googleButton = () => screen.getByRole("button", { name: /Google/ });

/** Ouvre l'inscription, choisit un rôle au besoin, part chez Google : la page disparaît. */
async function leaveForGoogle(role?: "Parent" | "Élève") {
  signInWithOAuth.mockClear();
  const { unmount } = render(<AuthPage />);
  if (role) fireEvent.click(screen.getByRole("button", { name: role }));
  fireEvent.click(googleButton());
  await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledTimes(1));
  unmount();
}

/** Google ramène sur `/auth` nu : la page est neuve, seul le stockage du navigateur a survécu. */
function comeBack(session: unknown) {
  mockSearch.mode = "login";
  delete mockSearch.role;
  mockOnAuthStateChange.mockClear();
  render(<AuthPage />);
  const listener = mockOnAuthStateChange.mock.calls[0][0] as (e: string, s: unknown) => unknown;
  return { listener, returned: listener("SIGNED_IN", session) };
}

describe("AuthPage — s'inscrire en parent par Google", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/auth");
    mockSearch.mode = "signup";
    delete mockSearch.role;
    signInWithOAuth.mockResolvedValue({ error: null });
    declareParentRole.mockResolvedValue({ role: "parent" });
    mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  });

  it("la question « Je suis… » se lit AVANT le bouton Google, et dit laquelle est choisie", () => {
    render(<AuthPage />);
    const parent = screen.getByRole("button", { name: "Parent" });
    expect(
      parent.compareDocumentPosition(googleButton()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(parent).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(parent);
    expect(parent).toHaveAttribute("aria-pressed", "true");
  });

  it("à la connexion, la question ne se pose pas", () => {
    mockSearch.mode = "login";
    render(<AuthPage />);
    expect(screen.queryByRole("button", { name: "Parent" })).not.toBeInTheDocument();
  });

  it("« Parent » puis Google : le compte devient parent AVANT de quitter la page", async () => {
    let settle: (v: unknown) => void = () => {};
    declareParentRole.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await leaveForGoogle("Parent");
    const { listener, returned } = comeBack(sessionOf("google"));

    expect(declareParentRole).toHaveBeenCalledTimes(1);
    // Rien n'est rendu à Supabase, qui attend ses écouteurs : une promesse ici bloquerait le jeton.
    expect(returned).toBeUndefined();
    // Un second signal arrive pendant l'appel : il ne part pas devant.
    listener("TOKEN_REFRESHED", sessionOf("google"));
    expect(mockNavigate).not.toHaveBeenCalled();

    settle({ role: "parent" });
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/dashboard", replace: true }),
    );
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(declareParentRole).toHaveBeenCalledTimes(1);
  });

  it("le lien « Créer mon compte parent » de l'accueil présélectionne le rôle", async () => {
    mockSearch.role = "parent";
    await leaveForGoogle();
    comeBack(sessionOf("google"));
    expect(declareParentRole).toHaveBeenCalledTimes(1);
  });

  it("un échec ne retient personne : la page repart vers le retour gardé", async () => {
    declareParentRole.mockRejectedValue(new Error("réseau"));
    rememberReturnTo("/suivi");
    await leaveForGoogle("Parent");
    comeBack(sessionOf("google"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/suivi"));
  });

  it("« Élève » puis Google : aucun appel, le compte est déjà ce qu'il doit être", async () => {
    await leaveForGoogle();
    comeBack(sessionOf("google"));
    expect(declareParentRole).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/dashboard", replace: true });
  });

  it("un départ « Parent » abandonné ne se rejoue pas sur un départ « Élève »", async () => {
    await leaveForGoogle("Parent");
    await leaveForGoogle("Élève");
    comeBack(sessionOf("google"));
    expect(declareParentRole).not.toHaveBeenCalled();
  });

  it.each([
    ["une connexion par e-mail faite ensuite dans le même onglet", sessionOf("email")],
    ["une session Google ancienne qui se rouvre", sessionOf("google", "2026-01-01T00:00:00.000Z")],
  ])("…ni sur %s", async (_cas, session) => {
    await leaveForGoogle("Parent");
    comeBack(session);
    expect(declareParentRole).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/dashboard", replace: true });
  });
});
