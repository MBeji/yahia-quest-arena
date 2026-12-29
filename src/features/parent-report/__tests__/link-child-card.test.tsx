import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** L'arrivée d'un parent sans enfant relié : un message à envoyer, aucun code à trouver. */
const trackProductEvent = vi.fn();
vi.mock("@/shared/lib/product-events", () => ({
  trackProductEvent: (...a: unknown[]) => trackProductEvent(...a),
}));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => toastSuccess(m) } }));

import { I18nProvider } from "@/lib/i18n";
import { STORAGE_KEY as LOCALE_KEY } from "@/lib/i18n/context";
import { inviteCatalogs } from "@/lib/i18n/invite";
import { linkChildCatalogs } from "@/lib/i18n/link-child";
import { childInviteText } from "@/shared/lib/parent-invite";
import { LinkChildCard } from "../components/link-child-card";

const LINK = "https://www.na9ranal3ab.tn/parametrage";

function device(parts: { share?: unknown; writeText?: unknown }) {
  Object.defineProperty(navigator, "share", { value: parts.share, configurable: true });
  Object.defineProperty(navigator, "clipboard", {
    value: parts.writeText ? { writeText: parts.writeText } : undefined,
    configurable: true,
  });
}

const mount = () => {
  render(
    <I18nProvider>
      <LinkChildCard />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByTestId("link-child-send"));
};

describe("LinkChildCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(LOCALE_KEY, "fr");
  });
  afterEach(() => {
    device({});
    vi.restoreAllMocks();
  });

  it("⭐ un clic envoie le message, avec le lien du paramétrage de l'élève", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    device({ share });
    mount();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].text).toContain(LINK);
    await waitFor(() =>
      expect(trackProductEvent).toHaveBeenCalledWith("content_shared", {
        intent: "child",
        surface: "parent_home",
        method: "share",
      }),
    );
  });

  it("la copie, seul canal muet, se dit", async () => {
    vi.spyOn(window, "open").mockImplementation(() => {
      throw new Error("fenêtre refusée");
    });
    device({ writeText: vi.fn().mockResolvedValue(undefined) });
    mount();
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
  });

  it("une feuille de partage refermée ne compte pas comme un envoi", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("fermée", "AbortError"));
    device({ share });
    mount();
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(trackProductEvent).not.toHaveBeenCalled();
  });
});

describe("les textes tiennent leurs promesses, dans les trois langues", () => {
  it.each(["fr", "en", "ar"] as const)(
    "%s — le message et les étapes citent les boutons tels qu'ils s'affichent",
    (locale) => {
      const copy = linkChildCatalogs[locale];
      const studentButton = inviteCatalogs[locale].cta;
      expect(copy.text).toContain(studentButton);
      expect(copy.steps[1]).toContain(studentButton);
      expect(copy.steps[2]).toContain(copy.keepCta);
      expect(copy.text.match(/\{url\}/g)).toHaveLength(1);
      expect(childInviteText(copy.text).endsWith(LINK)).toBe(true);
    },
  );
});
