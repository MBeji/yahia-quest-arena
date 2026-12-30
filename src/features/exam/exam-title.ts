/** Le titre d'un examen dans la langue de l'interface, le français à défaut de traduction. */
export function examTitle(
  exam: { titleFr: string; titleEn: string | null; titleAr: string | null },
  locale: string,
): string {
  return (locale === "ar" ? exam.titleAr : locale === "en" ? exam.titleEn : null) || exam.titleFr;
}
