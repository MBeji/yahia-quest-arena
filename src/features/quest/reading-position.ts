/**
 * Où l'élève s'est arrêté dans un cours — ce que l'appareil retient, chapitre par chapitre.
 *
 * Un cours du bac fait jusqu'à trente écrans de téléphone : rouvert le lendemain, il repartait du
 * titre. On retient la SECTION en cours, pas un nombre de pixels : la hauteur d'une page dépend de
 * l'écran et de la taille du texte, une section non. Son titre est retenu avec son rang : si le
 * cours a été remanié entre-temps, la reprise se tait plutôt que de mener ailleurs.
 *
 * Trente jours, trente chapitres, rien n'est envoyé. La clé est effacée par une déconnexion voulue
 * (`account-memory.ts`) : sur un poste partagé, le suivant ne voit pas ce que lisait le précédent.
 */
import { readLocal, writeLocal } from "@/shared/lib/safe-storage";

export const READING_POSITION_KEY = "na9ra.reading.v1";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CHAPTERS = 30;

export type ReadingSection = { id: string; title: string };
type Entry = ReadingSection & { at: number };

function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const { id, title, at } = value as Record<string, unknown>;
  return typeof id === "string" && typeof title === "string" && typeof at === "number";
}

function readAll(now: number): Map<string, Entry> {
  try {
    const parsed: unknown = JSON.parse(readLocal(READING_POSITION_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return new Map();
    const entries = Object.entries(parsed).filter(
      (entry): entry is [string, Entry] =>
        isEntry(entry[1]) && entry[1].at <= now && now - entry[1].at <= TTL_MS,
    );
    return new Map(entries);
  } catch {
    return new Map();
  }
}

function writeAll(entries: Map<string, Entry>) {
  const recent = [...entries].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_CHAPTERS);
  writeLocal(READING_POSITION_KEY, JSON.stringify(Object.fromEntries(recent)));
}

/** La section où reprendre, ou `null` : jamais ouvert, terminé, oublié, ou cours remanié. */
export function readReadingPosition(
  chapterId: string,
  sections: readonly ReadingSection[],
  now = Date.now(),
): ReadingSection | null {
  const saved = readAll(now).get(chapterId);
  if (!saved) return null;
  return sections.find((s) => s.id === saved.id && s.title === saved.title) ?? null;
}

export function saveReadingPosition(
  chapterId: string,
  section: ReadingSection,
  now = Date.now(),
): void {
  const entries = readAll(now);
  entries.set(chapterId, { id: section.id, title: section.title, at: now });
  writeAll(entries);
}

/** Le cours est lu jusqu'au bout : il n'y a plus rien à reprendre. */
export function forgetReadingPosition(chapterId: string, now = Date.now()): void {
  const entries = readAll(now);
  if (entries.delete(chapterId)) writeAll(entries);
}
