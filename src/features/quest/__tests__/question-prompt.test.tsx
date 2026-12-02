import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { QuestionPrompt } from "../components/question-prompt";

/**
 * L'énoncé « petit lecteur » (1ʳᵉ-4ᵉ de base) : ce que ce test protège, c'est que
 * l'enfant de 6 ans reçoive un énoncé GRAND, dans la face arrondie, avec un interligne
 * qui laisse respirer la vocalisation — et que tous les autres niveaux gardent le
 * titre de carte de toujours.
 */
describe("QuestionPrompt", () => {
  const PROMPT = "كَمْ يُسَاوِي 3 + 4؟";

  it("garde l'énoncé courant hors des quatre premières années", () => {
    const { container } = render(<QuestionPrompt raw={PROMPT} youngReader={false} />);
    const h2 = screen.getByRole("heading", { level: 2 });
    expect(h2.className).toContain("font-display");
    expect(h2.className).not.toContain("font-kids");
    expect(container.querySelector("[data-young-reader]")).toBeNull();
  });

  it("donne aux petits un grand énoncé, arrondi, à l'interligne large, dans une bulle", () => {
    const { container } = render(<QuestionPrompt raw={PROMPT} youngReader />);
    const h2 = screen.getByRole("heading", { level: 2, name: PROMPT });
    expect(h2.className).toContain("font-kids");
    expect(h2.className).toMatch(/text-\[1\.75rem\]/);
    expect(h2.className).toMatch(/sm:text-\[2\.25rem\]/);
    expect(h2.className).toMatch(/leading-\[2(\.\d+)?\]/);
    // L'interlettrage négatif des titres casserait la liaison des lettres arabes.
    expect(h2.className).toContain("tracking-normal");
    expect(h2.getAttribute("dir")).toBe("rtl");
    expect(container.querySelector("[data-young-reader]")).not.toBeNull();
  });

  it("garde la décoration hors de l'arbre d'accessibilité : l'énoncé reste le seul titre", () => {
    render(<QuestionPrompt raw={PROMPT} youngReader />);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByText("⭐").getAttribute("aria-hidden")).toBe("true");
  });
});
