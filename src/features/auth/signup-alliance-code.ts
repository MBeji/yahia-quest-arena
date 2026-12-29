// LE CODE ALLIANCE TAPÉ À L'INSCRIPTION, GARDÉ JUSQU'AU LIEN DE CONFIRMATION.
//
// Le formulaire « Parent » propose de saisir le code de l'enfant « pour lier les comptes maintenant ».
// Lier exige une session ; or l'inscription par e-mail n'en ouvre aucune avant le clic dans le message
// de confirmation. Le code était donc perdu sans un mot, et le parent arrivait devant un suivi vide
// (constat du 2026-12-29).
//
// `localStorage`, parce que le lien de confirmation ouvre un autre onglet. Ce code ouvre le bilan d'un
// enfant : il est gardé avec l'ADRESSE qui l'a tapé et ne sert qu'à elle — un autre compte ouvert
// ensuite sur le même poste ne le reçoit pas —, une seule fois, et vingt-quatre heures au plus.
const STORAGE_KEY = "na9ra.signupAllianceCode.v1";
const TTL_MS = 24 * 60 * 60 * 1000;

/** Bornes du code, alignées sur le `.validator()` de `linkStudentByCode`. */
const MIN_LENGTH = 8;
const MAX_LENGTH = 64;

/** Le code tel qu'on peut l'envoyer, ou `null` si le champ est vide ou hors bornes. */
export function typedAllianceCode(raw: string): string | null {
  const code = raw.trim();
  return code.length >= MIN_LENGTH && code.length <= MAX_LENGTH ? code : null;
}

const sameAddress = (email: string) => email.trim().toLowerCase();

/** À appeler quand un e-mail de confirmation vient de partir. Sans code valable, efface l'ancien. */
export function keepSignupAllianceCode(email: string, raw: string, now: number): void {
  const code = typedAllianceCode(raw);
  try {
    if (code) {
      const kept = { code, email: sameAddress(email), at: now };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
    } else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Stockage refusé : le parent saisira le code depuis son suivi, comme avant.
  }
}

/** Le code gardé POUR CETTE ADRESSE, et on l'oublie ; `null` pour toute autre, ou s'il a expiré. */
export function takeSignupAllianceCode(email: string | undefined, now: number): string | null {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!stored || typeof stored !== "object") return null;
    const { code, email: owner, at } = stored as Record<string, unknown>;
    const expired = typeof at !== "number" || now - at > TTL_MS;
    const mine = email !== undefined && owner === sameAddress(email);
    if (expired || mine) window.localStorage.removeItem(STORAGE_KEY);
    return !expired && mine && typeof code === "string" ? typedAllianceCode(code) : null;
  } catch {
    return null;
  }
}
