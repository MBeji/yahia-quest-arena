/**
 * Catalogue i18n de « RELIER MON ENFANT » — chargé avec la carte, pas avec l'application. Pourquoi :
 * `../link-child.types.ts`. Trois langues d'un coup, comme `../invite` : le bouton paraît sur un
 * écran déjà affiché, il n'attend pas le réseau pour connaître son texte.
 */
import { useI18n } from "../hooks";
import type { LinkChildTranslations } from "../link-child.types";
import type { Locale } from "../types";
import { arLinkChild } from "./ar";
import { enLinkChild } from "./en";
import { frLinkChild } from "./fr";

export const linkChildCatalogs: Record<Locale, LinkChildTranslations> = {
  ar: arLinkChild,
  en: enLinkChild,
  fr: frLinkChild,
};

export function useLinkChildT(): LinkChildTranslations {
  return linkChildCatalogs[useI18n().locale];
}
