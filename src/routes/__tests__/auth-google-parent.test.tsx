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
const linkStudentByCode = vi.fn();
vi.mock("@/features/parent-report", () => ({
  linkStudentByCode: (input: unknown) => linkStudentByCode(input),
}));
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
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (m: string) => toastSuccess(m), error: (m: string) => toastError(m) },
}));
vi.mock("@/shared/lib/product-events", () => ({ trackProductEvent: vi.fn() }));

const signInWithOAuth = vi.fn();
const signUp = vi.fn();
const mockOnAuthStateChange = vi.fn();
vi.mock("@/shared/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithOAuth: (...a: unknown[]) => signInWithOAuth(...a),
      signUp: (...a: unknown[]) => signUp(...a),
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

const CODE = "1111-1111-1111-4111-8111-1111-1111-1111";
const LINK_CALL = { data: { studentCode: CODE, relationLabel: "parent" } };
const typeCode = (value: string) =>
  fireEvent.change(screen.getByLabelText(/Code alliance de l'élève/), { target: { value } });

const googleButton = () => screen.getByRole("button", { name: /Google/ });

/** Ouvre l'inscription, choisit un rôle au besoin, part chez Google : la page disparaît. */
async function leaveForGoogle(role?: "Parent" | "Élève", code?: string) {
  signInWithOAuth.mockClear();
  const { unmount } = render(<AuthPage />);
  if (role) fireEvent.click(screen.getByRole("button", { name: role }));
  if (code) typeCode(code);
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
    linkStudentByCode.mockResolvedValue({
      linked: true,
      student: { id: "s", displayName: "Lina" },
    });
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

/**
 * LE CODE TAPÉ À L'INSCRIPTION (2026-12-29) — « Entrez le code de votre enfant pour lier les comptes
 * maintenant » : la session n'existe qu'après Google, ou après le lien de confirmation. Il se perdait.
 */
describe("AuthPage — le code de l'enfant survit jusqu'à la session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/auth");
    mockSearch.mode = "signup";
    mockSearch.role = "parent";
    signInWithOAuth.mockResolvedValue({ error: null });
    signUp.mockResolvedValue({
      data: { user: { id: "u1", identities: [{ identity_id: "i" }] }, session: null },
      error: null,
    });
    declareParentRole.mockResolvedValue({ role: "parent" });
    linkStudentByCode.mockResolvedValue({
      linked: true,
      student: { id: "s", displayName: "Lina" },
    });
    mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  });

  /** Remplit et envoie le formulaire e-mail, puis quitte la page : le lien ouvre un autre onglet. */
  async function signUpByMail(email: string) {
    const { unmount } = render(<AuthPage />);
    fireEvent.change(screen.getByLabelText(/Prénom ou pseudo/), { target: { value: "Salma" } });
    typeCode(CODE);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: email } });
    fireEvent.change(screen.getByLabelText(/Mot de passe/), { target: { value: "motdepasse123" } });
    fireEvent.click(screen.getByRole("button", { name: /Créer mon compte/ }));
    expect(await screen.findByText(/Confirme ton e-mail/)).toBeInTheDocument();
    expect(linkStudentByCode).not.toHaveBeenCalled();
    unmount();
  }
  const confirmed = (email: string) => ({
    user: { ...sessionOf("email").user, email },
  });

  it("⭐ par Google : le rôle d'abord, puis l'enfant relié, puis on part", async () => {
    const order: string[] = [];
    declareParentRole.mockImplementation(async () => void order.push("rôle"));
    linkStudentByCode.mockImplementation(async () => {
      order.push("lien");
      return { linked: true, student: { id: "s", displayName: "Lina" } };
    });
    await leaveForGoogle(undefined, CODE);
    comeBack(sessionOf("google"));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
    expect(order).toEqual(["rôle", "lien"]);
    expect(linkStudentByCode).toHaveBeenCalledWith(LINK_CALL);
    expect(toastSuccess).toHaveBeenCalledWith("Compte lié à celui de Lina.");
  });

  it("⭐ par e-mail : relié au retour du lien de confirmation, avant de quitter la page", async () => {
    await signUpByMail("Parent@example.com");
    comeBack(confirmed("parent@example.com"));
    await waitFor(() => expect(linkStudentByCode).toHaveBeenCalledWith(LINK_CALL));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/dashboard", replace: true }),
    );
    expect(declareParentRole).not.toHaveBeenCalled();
  });

  it("⭐ un autre compte ouvert sur le même poste n'est relié à personne", async () => {
    await signUpByMail("parent@example.com");
    comeBack(confirmed("autre@example.com"));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
    expect(linkStudentByCode).not.toHaveBeenCalled();
  });

  it("un code faux se dit, et ne retient pas le parent", async () => {
    linkStudentByCode.mockRejectedValue(new Error("PARENT_LINK_ERROR:not_found"));
    await signUpByMail("parent@example.com");
    comeBack(confirmed("parent@example.com"));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it("sans code tapé, rien ne part", async () => {
    await leaveForGoogle();
    comeBack(sessionOf("google"));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
    expect(linkStudentByCode).not.toHaveBeenCalled();
  });
});
