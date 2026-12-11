/**
 * Traductions d'un article de boutique (migration 20261211100000, stabilisation S5d).
 * `name` / `description` restent la source française ; ces colonnes peuvent manquer
 * pour un article ajouté plus tard — on retombe alors sur le français, jamais sur du vide.
 */
export type ShopItemTranslations = {
  nameEn: string | null;
  nameAr: string | null;
  descriptionEn: string | null;
  descriptionAr: string | null;
};

/** Les quatre colonnes traduites d'une ligne `shop_items`, telles que le serveur les lit. */
export type ShopItemTranslationColumns = {
  name_en?: string | null;
  name_ar?: string | null;
  description_en?: string | null;
  description_ar?: string | null;
};

export function shopItemTranslations(row: ShopItemTranslationColumns): ShopItemTranslations {
  return {
    nameEn: row.name_en ?? null,
    nameAr: row.name_ar ?? null,
    descriptionEn: row.description_en ?? null,
    descriptionAr: row.description_ar ?? null,
  };
}

function pick(fr: string | null, en: string | null, ar: string | null, locale: string) {
  const localized = locale === "ar" ? ar : locale === "en" ? en : fr;
  return localized && localized.trim() !== "" ? localized : fr;
}

/**
 * L'article dans la langue de l'élève : `name` et `description` remplacés par leur
 * traduction quand elle existe. Le choix se fait côté CLIENT (comme `parcoursName`) :
 * le serveur ne connaît pas la langue de l'interface.
 */
export function localizeShopItem<
  T extends { name: string; description: string | null; translations: ShopItemTranslations },
>(item: T, locale: string): T {
  const { nameEn, nameAr, descriptionEn, descriptionAr } = item.translations;
  return {
    ...item,
    name: pick(item.name, nameEn, nameAr, locale) ?? item.name,
    description: pick(item.description, descriptionEn, descriptionAr, locale),
  };
}
