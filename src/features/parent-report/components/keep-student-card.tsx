import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link as LinkIcon } from "lucide-react";
import { toast } from "sonner";
import { useLinkChildT } from "@/lib/i18n/link-child";
import { useParentT } from "@/lib/i18n/parent";
import { parseStudentAllianceCode } from "../family-link";
import { parentCodeErrorLabel } from "../parent-code-errors";
import { getLinkedStudents, linkStudentByCode } from "../parent-report.server";

/**
 * LE LIEN REÇU SE RANGE EN UN CLIC (2026-12-29).
 *
 * Un parent CONNECTÉ qui ouvre `/suivi?code=…` — le lien que son enfant lui envoie — lit le bilan, et
 * rien d'autre : son compte restait sans enfant relié, et il fallait recopier le code à la main dans
 * son espace. La page garde son rôle (é38 R-14 : le lien vise CE bilan) ; elle propose en plus de le
 * garder. La route ne monte cette carte que pour un compte parent, bilan affiché.
 *
 * Tant qu'on ne sait pas quels enfants sont déjà reliés, rien : proposer d'ajouter un enfant déjà là
 * serait faux, et le relier de nouveau écraserait la relation que le parent avait nommée.
 */
export function KeepStudentCard({
  studentCode,
  onKept,
}: {
  studentCode: string;
  /** L'enfant est relié : la route emmène le parent dans son espace. */
  onKept: () => void;
}) {
  const t = useParentT();
  const copy = useLinkChildT();
  const queryClient = useQueryClient();
  const getStudents = useServerFn(getLinkedStudents);
  const link = useServerFn(linkStudentByCode);
  const { data } = useQuery({
    queryKey: ["parent-students", 1],
    queryFn: () => getStudents({ data: { page: 1, pageSize: 100 } }),
  });
  const mutation = useMutation({
    mutationFn: () => link({ data: { studentCode, relationLabel: "parent" } }),
    onSuccess: async (res) => {
      toast.success(
        t.parentReport.linkSuccess.replace(
          "{name}",
          res.student.displayName ?? t.parentReport.defaultStudentName,
        ),
      );
      await queryClient.invalidateQueries({ queryKey: ["parent-students"] });
      onKept();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? parentCodeErrorLabel(error.message, t) : t.parentReport.linkFailed,
      ),
  });

  const studentId = parseStudentAllianceCode(studentCode);
  if (!data || data.students.some((student) => student.id === studentId)) return null;

  return (
    <section
      data-testid="keep-student"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 print:hidden"
    >
      <p className="min-w-0 flex-1 basis-56 text-sm">{copy.keepBody}</p>
      <button
        type="button"
        data-testid="keep-student-cta"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
      >
        <LinkIcon className="h-4 w-4" aria-hidden="true" />
        {mutation.isPending ? t.parentReport.linking : copy.keepCta}
      </button>
    </section>
  );
}
