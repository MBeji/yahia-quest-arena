import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import React from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => React.createElement("a", { href: to, className }, children),
}));

import { EmptyParcoursNotice } from "../components/empty-parcours-notice";

// S4d (2026-12-11) — un élève inscrit dans un parcours publié sans matière (`arabe`) voyait
// « Voies à conquérir » sur une grille vide. L'encart dit que la classe se prépare et ouvre
// les deux sorties réelles.
describe("EmptyParcoursNotice", () => {
  it("dit que le contenu arrive et mène aux extras et au programme", () => {
    const { container } = render(<EmptyParcoursNotice />);
    expect(screen.getByText(/Contenu bientôt disponible/)).toBeInTheDocument();
    expect(container.querySelector('a[href="/extras"]')).not.toBeNull();
    expect(container.querySelector('a[href="/programme"]')).not.toBeNull();
  });
});
