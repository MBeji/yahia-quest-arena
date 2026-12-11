import { isHeroClass } from "@/shared/constants/hero-identity";
import type { TranslationKeys } from "./types";

/**
 * Le libellé d'une classe de héros dans la langue de l'interface. `profiles.hero_class`
 * porte un CODE (`candidat`, `s_rank`…, étude 31 lot 7) : le rendre tel quel écrivait
 * « candidat » au classement, en arabe comme en français (relecture des écrans connectés,
 * S4c, 2026-12-11). Une valeur hors liste — ligne antérieure à la migration — reste telle quelle.
 */
export function heroClassLabel(t: TranslationKeys, heroClass: string): string {
  return isHeroClass(heroClass) ? t.dashboard.heroClasses[heroClass] : heroClass;
}
