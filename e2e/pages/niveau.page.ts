import { type Page, type Locator } from "@playwright/test";

/**
 * Page d'un niveau (`/niveau/$parcoursId`) — publique, mais un élève CONNECTÉ y trouve
 * « Choisir ce parcours » (`setCurrentParcours` → tableau de bord) : c'est l'inscription
 * à un parcours que joue la matrice (S4c). Un niveau sans matière montre l'encart vide
 * et aucun bouton.
 */
export class NiveauPage {
  constructor(private readonly page: Page) {}

  get choose(): Locator {
    return this.page.getByTestId("niveau-choose");
  }
  /** L'encart « bientôt » d'un niveau qui n'a encore aucune matière. */
  get empty(): Locator {
    return this.page.getByTestId("niveau-empty");
  }
  get heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }
  /** Les matières du niveau. */
  get subjectLinks(): Locator {
    return this.page.locator('main a[href^="/matiere/"]');
  }

  async goto(parcoursId: string): Promise<void> {
    await this.page.goto(`/niveau/${parcoursId}`);
  }
}
