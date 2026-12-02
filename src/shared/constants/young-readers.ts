/**
 * Les petits lecteurs — les quatre premières années de l'école de base (6-9 ans).
 *
 * Leur corpus est entièrement vocalisé (التشكيل التامّ, 2026-12-02) pour qu'un enfant
 * lise seul ; la vocalisation ne sert à rien si l'énoncé est écrit en 20 px dans la
 * face de l'interface. Ces niveaux reçoivent donc un énoncé « petit lecteur » : grand
 * corps, interligne qui laisse respirer les signes, face arrondie (`font-kids`).
 *
 * Décidé par le niveau de la MATIÈRE (`grades.slug`), pas par le profil de l'élève :
 * c'est le texte qui est écrit pour un enfant de 6 ans, quel que soit celui qui le lit.
 */
export const YOUNG_READER_GRADE_SLUGS = [
  "1ere-base",
  "2eme-base",
  "3eme-base",
  "4eme-base",
] as const;

/** Vrai pour une matière des quatre premières années de base. */
export function isYoungReaderGrade(gradeSlug: string | null | undefined): boolean {
  return (
    typeof gradeSlug === "string" &&
    (YOUNG_READER_GRADE_SLUGS as readonly string[]).includes(gradeSlug)
  );
}
