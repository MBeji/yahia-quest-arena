import type { TranslationKeys } from "@/lib/i18n/types";

// Les messages d'erreur d'authentification, sortis de `routes/auth.tsx` (2026-11-03) : la route
// était à 728 lignes de code pour un plafond de 750, et ces fonctions pures n'ont rien à y faire.

/** `AuthError.code` when supabase-js exposes one (it is absent on plain Errors). */
function authCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
}

/** GoTrue refuses an unconfirmed sign-in with « Email not confirmed ». */
export function isEmailNotConfirmed(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return msg.includes("email not confirmed") || authCode(err) === "email_not_confirmed";
}

/**
 * La requête n'est JAMAIS arrivée au service Auth : réseau coupé, DNS, connexion rompue.
 *
 * auth-js range ces pannes sous `AuthRetryableFetchError` avec un statut 0 ; un `fetch` qui lève
 * hors d'auth-js donne un `TypeError`. Un 502/503/504 porte le même nom mais un vrai statut : là le
 * service a répondu, ce n'est pas le réseau de l'élève — il garde le message générique.
 */
export function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const { name, status } = (err ?? {}) as { name?: unknown; status?: unknown };
  return name === "AuthRetryableFetchError" && (status === 0 || status === undefined);
}

/**
 * Au-delà, on cesse d'attendre le service Auth et on rend la main au formulaire.
 *
 * auth-js ne borne pas ses requêtes : sur un réseau mobile qui a perdu la connexion sans le dire,
 * `signInWithPassword` peut pendre des minutes, et le bouton « Se connecter » reste grisé tout ce
 * temps — un écran figé dont seul un rechargement sort (stabilisation 2026-12, S1). Vingt secondes
 * laissent aboutir une connexion lente ; passé ce délai l'élève lit « pas de réseau » et peut
 * réessayer. Même principe que `withAuthTimeout` (`auth-attacher.ts`), côté formulaire.
 */
export const AUTH_FORM_TIMEOUT_MS = 20_000;

/**
 * Borne un appel au service Auth lancé depuis un formulaire. Le dépassement lève un `TypeError`,
 * que `friendlyAuthError` lit comme une panne de réseau.
 */
export async function boundedAuthCall<T>(
  call: PromiseLike<T>,
  timeoutMs: number = AUTH_FORM_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      call,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new TypeError("auth call timed out")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Map a raw Supabase auth error to a localized, user-actionable message. */
export function friendlyAuthError(t: TranslationKeys, err: unknown): string {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  const code = authCode(err);
  // Réseau coupé (le mobile, d'abord) : « erreur d'authentification » ferait douter l'élève de son
  // mot de passe, alors qu'il n'a qu'à réessayer quand le réseau revient.
  if (isNetworkFailure(err)) return t.errors.offline;
  // Un lien d'e-mail (confirmation, réinitialisation) déjà utilisé ou périmé revient sur /auth avec
  // « Email link is invalid or has expired ». Faute de ligne ici, l'écran affichait ce texte anglais
  // tel quel, sous l'étiquette « Google » (stabilisation 2026-12, S1).
  if (code === "otp_expired" || msg.includes("invalid or has expired"))
    return t.auth.resetInvalidTitle;
  if (msg.includes("invalid login")) return t.auth.errorInvalidLogin;
  if (isEmailNotConfirmed(err)) return t.auth.errorEmailNotConfirmed;
  if (msg.includes("user already registered") || code === "user_already_exists")
    return t.auth.errorAccountExists;
  // A mailer failure is not a credentials problem: the account exists, only the mail
  // never left. Answering « authentication error » sends the user back to a form that
  // will then tell them the account already exists — the dead end this branch closes.
  if (msg.includes("error sending")) return t.auth.errorMailerDown;
  // GoTrue's per-address cooldown reads « For security purposes, you can only request
  // this after N seconds » — neither « rate limit » nor « too many » appears in it.
  if (
    msg.includes("rate limit") ||
    msg.includes("too many") ||
    msg.includes("for security purposes") ||
    code === "over_email_send_rate_limit"
  )
    return t.auth.errorRateLimit;
  if (msg.includes("password")) return t.auth.passwordTooShort;
  if (msg.includes("signup_disabled") || code === "signup_disabled")
    return t.auth.errorSignupDisabled;
  return t.auth.errorGeneric;
}

/** Seconds GoTrue asks us to wait, parsed from its cooldown message. */
export function cooldownFromError(err: unknown): number {
  const m = err instanceof Error ? /after (\d+) seconds?/i.exec(err.message) : null;
  return m ? Number(m[1]) : 0;
}
