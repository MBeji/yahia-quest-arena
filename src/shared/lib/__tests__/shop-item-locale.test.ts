import { describe, expect, it } from "vitest";
import { localizeShopItem, shopItemTranslations } from "@/shared/lib/shop-item-locale";

// Valeurs de la migration 20261211100000 (stabilisation S5d) : l'article tel que la
// boutique le montre dans chacune des trois langues.
const potion = {
  code: "potion_xp_boost",
  name: "Potion XP ×2",
  description: "Double les XP gagnés pendant une quête.",
  translations: shopItemTranslations({
    name_en: "XP Potion ×2",
    name_ar: "جرعة الخبرة ×2",
    description_en: "Doubles the XP earned during one quest.",
    description_ar: "تضاعف نقاط الخبرة المكتسبة خلال مهمّة واحدة.",
  }),
};

describe("localizeShopItem — la boutique dans la langue de l'élève", () => {
  it.each([
    ["fr", "Potion XP ×2", "Double les XP gagnés pendant une quête."],
    ["en", "XP Potion ×2", "Doubles the XP earned during one quest."],
    ["ar", "جرعة الخبرة ×2", "تضاعف نقاط الخبرة المكتسبة خلال مهمّة واحدة."],
  ])("%s : nom et description traduits", (locale, name, description) => {
    const item = localizeShopItem(potion, locale);
    expect(item.name).toBe(name);
    expect(item.description).toBe(description);
    expect(item.code).toBe("potion_xp_boost");
  });

  it("retombe sur le français quand une traduction manque ou est vide", () => {
    const partial = {
      ...potion,
      translations: shopItemTranslations({ name_en: "  ", name_ar: null }),
    };
    expect(localizeShopItem(partial, "en").name).toBe("Potion XP ×2");
    expect(localizeShopItem(partial, "ar").name).toBe("Potion XP ×2");
    expect(localizeShopItem(partial, "ar").description).toBe(
      "Double les XP gagnés pendant une quête.",
    );
  });

  it("garde une description absente absente (le composant met son texte par défaut)", () => {
    const bare = { name: "X", description: null, translations: shopItemTranslations({}) };
    expect(localizeShopItem(bare, "ar").description).toBeNull();
  });
});
