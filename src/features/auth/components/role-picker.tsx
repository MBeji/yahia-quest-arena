import { useT } from "@/lib/i18n";

export type SignupRole = "student" | "parent";

/**
 * « Je suis… élève / parent », en tête de l'inscription.
 *
 * AU-DESSUS du bouton Google, et pas dans le formulaire d'e-mail où il vivait : un parent appuyait sur
 * « Continuer avec Google » sans jamais avoir vu la question (constat du 2026-12-28).
 */
export function RolePicker({
  role,
  onChange,
}: {
  role: SignupRole;
  onChange: (role: SignupRole) => void;
}) {
  const t = useT();
  const choices: { id: SignupRole; label: string }[] = [
    { id: "student", label: t.auth.roleStudent },
    { id: "parent", label: t.auth.roleParent },
  ];
  return (
    <div
      role="group"
      aria-labelledby="auth-role-label"
      className="mt-6 rounded-xl border border-border/60 bg-background/30 p-3"
    >
      <div
        id="auth-role-label"
        className="mb-2 text-xs uppercase tracking-wider text-muted-foreground"
      >
        {t.auth.roleLabel}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={role === choice.id}
            onClick={() => onChange(choice.id)}
            className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition ${role === choice.id ? "bg-gold/15 text-gold border border-gold/40" : "bg-background/40 text-muted-foreground border border-border/50 hover:text-foreground"}`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
