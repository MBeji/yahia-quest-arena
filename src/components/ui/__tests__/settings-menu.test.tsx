import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import React from "react";

// Le menu n'a besoin que de <Link> — stub identique à celui des specs voisines.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    onClick,
  }: {
    children: React.ReactNode;
    to: string;
    onClick?: () => void;
  }) => React.createElement("a", { href: to, onClick }, children),
}));

import { I18nProvider } from "@/lib/i18n";
import { SettingsMenu } from "../settings-menu";

const renderMenu = (props: { onSignOut?: () => void; onReportBug?: () => void } = {}) =>
  render(
    <I18nProvider>
      <SettingsMenu {...props} />
    </I18nProvider>,
  );

const open = async () => userEvent.click(screen.getByTestId("settings-trigger"));

describe("SettingsMenu — le point d'entrée unique des réglages", () => {
  it("est fermé au départ : il ne prend qu'un bouton dans le header", () => {
    renderMenu();
    expect(screen.getByTestId("settings-trigger")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-menu")).toBeNull();
  });

  it("réunit les quatre bascules instantanées que trois pop-over portaient séparément", async () => {
    renderMenu();
    await open();
    // Thème (2 choix) + langue (3 choix) — ex-ThemeSwitcher et ex-LanguageSwitcher.
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    // Son : effets + musique — ex-SoundSwitcher.
    expect(screen.getAllByRole("switch")).toHaveLength(2);
  });

  // Audit d'affichage (#1228) : `menuitemradio` dans un `role="menu"` qui contenait
  // aussi des interrupteurs et un lien — contrat ARIA rompu dans le panneau, rôle
  // orphelin sur `/parametrage` où les mêmes contrôles vivent hors de tout menu.
  it("est un panneau nommé, pas un menu : deux groupes de choix nommés par leur intitulé", async () => {
    renderMenu();
    await open();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByTestId("settings-menu")).toHaveAttribute("role", "group");
    expect(screen.getByTestId("settings-trigger")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("settings-trigger")).not.toHaveAttribute("aria-haspopup");

    const groups = screen.getAllByRole("radiogroup");
    expect(groups).toHaveLength(2);
    for (const group of groups) expect(group).toHaveAccessibleName();
  });

  // Audit #1228 (`accessible-names-label-in-name`, WCAG 2.5.3) : un `aria-label`
  // « العربية » remplaçait le « AR » affiché — la commande vocale ne le trouvait pas.
  it("le nom de chaque choix contient son texte visible", async () => {
    renderMenu();
    await open();
    expect(screen.getByRole("radio", { name: /^AR العربية$/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^FR Français$/ })).toBeInTheDocument();
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).not.toHaveAttribute("aria-label");
    }
  });

  it("chaque groupe n'offre qu'un arrêt de tabulation, et les flèches déplacent le choix", async () => {
    renderMenu();
    await open();
    const [, localeGroup] = screen.getAllByRole("radiogroup");
    const radios = Array.from(localeGroup.querySelectorAll<HTMLElement>('[role="radio"]'));
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);

    const start = radios.findIndex((r) => r.getAttribute("aria-checked") === "true");
    radios[start].focus();
    // Bas/haut : indépendants du sens d'écriture (gauche/droite s'inversent en arabe).
    await userEvent.keyboard("{ArrowDown}");
    const next = (start + 1) % radios.length;
    const current = () => Array.from(localeGroup.querySelectorAll<HTMLElement>('[role="radio"]'));
    // Changer de langue charge un catalogue : le choix se pose au rendu suivant.
    await waitFor(() => expect(current()[next]).toHaveAttribute("aria-checked", "true"));
    expect(current()[next]).toHaveFocus();
    expect(current().filter((r) => r.tabIndex === 0)).toHaveLength(1);

    // …et dans l'autre sens : on revient au point de départ (et à la langue de départ).
    await userEvent.keyboard("{ArrowUp}");
    await waitFor(() => expect(current()[start]).toHaveAttribute("aria-checked", "true"));
  });

  it("sans onSignOut (coquille publique), aucun bloc compte", async () => {
    renderMenu();
    await open();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: /déconnexion|sign out/i })).toBeNull();
    // …mais les réglages rapides, eux, sont bien là.
    expect(screen.getAllByRole("switch")).toHaveLength(2);
  });

  it("avec onSignOut (coquille connectée), il mène à la page-pôle et déconnecte", async () => {
    const onSignOut = vi.fn();
    renderMenu({ onSignOut });
    await open();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/parametrage");

    await userEvent.click(screen.getByRole("button", { name: /déconnexion|sign out/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    // Le menu se referme : il ne doit pas rester ouvert par-dessus l'écran suivant.
    expect(screen.queryByTestId("settings-menu")).toBeNull();
  });

  it("Échap referme — le menu porte des interrupteurs, il ne piège pas le clavier", async () => {
    renderMenu();
    await open();
    expect(screen.getByTestId("settings-menu")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByTestId("settings-menu")).toBeNull();
  });
});

// 2026-11-14 — sur téléphone, la pastille flottante « Signaler un bug » recouvrait le
// contenu (deux boutons empilés au-dessus de la barre d'onglets). Sa porte y est
// désormais une ligne de ce menu ; dès `lg`, la pastille revient et la ligne s'efface.
describe("SettingsMenu — « Signaler un bug » sous `lg`", () => {
  it("n'existe pas sans `onReportBug` : la coquille publique n'a pas de signalement", async () => {
    renderMenu();
    await open();
    expect(screen.queryByTestId("settings-report-bug")).toBeNull();
  });

  it("appelle la coquille et referme le panneau — la fenêtre s'ouvre à sa place", async () => {
    const onReportBug = vi.fn();
    renderMenu({ onSignOut: vi.fn(), onReportBug });
    await open();
    await userEvent.click(screen.getByTestId("settings-report-bug"));
    expect(onReportBug).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("settings-menu")).toBeNull());
  });

  it("s'efface dès `lg`, où la pastille flottante reprend la main", async () => {
    renderMenu({ onReportBug: vi.fn() });
    await open();
    expect(screen.getByTestId("settings-report-bug").parentElement).toHaveClass("lg:hidden");
  });
});
