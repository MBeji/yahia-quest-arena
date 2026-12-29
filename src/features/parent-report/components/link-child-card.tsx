import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { useLinkChildT } from "@/lib/i18n/link-child";
import { childInviteText } from "@/shared/lib/parent-invite";
import { trackProductEvent } from "@/shared/lib/product-events";
import { shareText } from "@/shared/lib/share-text";

/**
 * L'ARRIVÉE D'UN PARENT SANS ENFANT RELIÉ (2026-12-29).
 *
 * Son accueil était un champ « Code alliance » — un code de 32 caractères qu'il n'a pas, rangé dans le
 * compte de son enfant. Relevé du jour : 9 parents confirmés depuis novembre, aucun relié. Ici le
 * parent n'a rien à trouver : il envoie un message tout prêt, son enfant répond par le geste qui
 * existe déjà (« Inviter mon parent »), et le lien reçu se range en un clic (`KeepStudentCard`).
 *
 * Même geste de partage que l'élève (`share-text.ts`) : le parent choisit le destinataire dans SON
 * application, aucun numéro n'est demandé, rien n'atteint nos serveurs.
 */
export function LinkChildCard({ className = "" }: { className?: string }) {
  const copy = useLinkChildT();

  async function send() {
    const method = await shareText(childInviteText(copy.text));
    if (method === "none") return;
    trackProductEvent("content_shared", { intent: "child", surface: "parent_home", method });
    // La copie est le seul canal muet : sans ce mot, le parent ignore qu'il a un message à coller.
    if (method === "copy") toast.success(copy.copied);
  }

  return (
    <section
      data-testid="link-child"
      aria-labelledby="link-child-title"
      className={`rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 sm:p-5 ${className}`}
    >
      <h2 id="link-child-title" className="font-display text-lg font-bold">
        {copy.title}
      </h2>
      <ol className="mt-3 space-y-2 text-sm">
        {copy.steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
            >
              {index + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        data-testid="link-child-send"
        onClick={() => void send()}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
        {copy.cta}
      </button>
      <p className="mt-3 text-xs text-muted-foreground">{copy.noAccount}</p>
    </section>
  );
}
