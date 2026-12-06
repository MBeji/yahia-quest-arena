import { isNotFound } from "@tanstack/react-router";
import { BRAND } from "@/lib/i18n/head";
import { getShellLocale } from "@/lib/i18n/shell-locale";
import { SITE_URL } from "@/shared/constants/site";
import { logger } from "@/shared/lib/logger";

/**
 * Ce que voit un moteur de recherche (ou l'aperçu d'un lien partagé) d'une page
 * publique du catalogue.
 *
 * Constat du 2026-11-11, sondé en production : les ~2 000 pages de cours, de
 * matière, de niveau et d'entraînement partaient du serveur avec « Chargement… »
 * pour seul texte, le MÊME titre (« Cours · Na9ra Nal3ab ») et la MÊME
 * description. Google voyait donc des milliers de pages identiques, et un lien
 * collé dans WhatsApp n'annonçait jamais le chapitre. Deux outils ici :
 *
 *  - {@link seedOnServer} précharge, PENDANT LE RENDU SERVEUR SEULEMENT, la donnée
 *    publique d'une page ; la route la passe à React Query en `placeholderData`.
 *  - {@link publicPageMeta} en tire titre, description et carte Open Graph.
 */

/** Une description utile tient dans l'extrait de Google (~155 caractères). */
export const META_DESCRIPTION_MAX = 160;

/**
 * Charge la donnée publique d'une page pendant le rendu serveur, et seulement là.
 *
 * - **Serveur** : la requête d'une page HTML ne porte jamais d'en-tête
 *   `Authorization` (le jeton vit côté client, `auth-attacher`), donc
 *   `optionalSupabaseAuth` répond TOUJOURS en anonyme — le HTML ne contient que
 *   ce que n'importe quel visiteur peut lire.
 * - **Client** : `null`, sans appel. En navigation client la route garde son
 *   chargement d'avant ; à l'hydratation elle relit la valeur du serveur.
 * - **Panne** : `null` et une ligne de journal. Une page qui n'a pas pu être
 *   préchargée retombe sur le chargement client, elle ne casse jamais le rendu.
 * - **Lenteur** : au-delà de {@link SEED_TIMEOUT_MS}, `null` aussi — le serveur
 *   n'attend pas une base qui ne répond pas (rt-09).
 * - **Introuvable** : un `notFound()` levé par `load` TRAVERSE — ce n'est pas une
 *   panne, c'est une réponse. Le routeur en fait un HTTP 404 (constat du
 *   2026-11-12 : `/chapitre/<id inconnu>` répondait 200 avec un écran d'erreur,
 *   ce que Google appelle un « soft 404 »). La règle qui sépare les deux : seule
 *   une lecture qui a RÉUSSI et n'a rien trouvé lève `notFound()` ; une lecture en
 *   échec lève une erreur ordinaire, donc reste une panne, donc reste un 200 que
 *   le client recharge.
 *
 * ⚠️ Dans `load`, la fonction serveur s'importe À LA DEMANDE (`await import(…)`),
 * jamais en tête de la route. Le `loader` d'une route vit dans le chunk d'entrée,
 * que tout visiteur télécharge (seul son composant est découpé) : un import
 * statique y embarque les souches de TOUTES les fonctions serveur du fichier visé
 * — un `createServerFn(…)` au niveau module ne s'élimine pas. Mesuré le
 * 2026-11-11 : quatre routes, +1,9 Ko sur `index-`, budget dépassé. Importée
 * dans la fonction SSR, elle disparaît du bundle client avec elle.
 */
/**
 * Borne de l'attente du préchargement (rt-09). Base injoignable, `postgrest-js`
 * rejoue une panne réseau trois fois (1 s, 2 s, 4 s) : le premier octet d'une
 * page publique attendait 7 s. Au-delà de ce délai le serveur rend le squelette
 * et le client charge — exactement le chemin d'une panne. Une lecture saine
 * répond en quelques dizaines de millisecondes : 1,5 s ne coupe que le pathologique.
 */
export const SEED_TIMEOUT_MS = 1500;

const SEED_TIMED_OUT = Symbol("seed-timed-out");

/**
 * Un préchargement manqué rend le squelette : la page est juste pour CE visiteur, pas pour
 * les suivants. La marque empêche le CDN de la resservir (`public-cache.ts`, sommaires
 * publics, 2026-11-13) ; `server.ts` la retire avant que la réponse ne parte.
 */
async function markResponseDegraded(): Promise<void> {
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const { DEGRADED_RESPONSE_HEADER } = await import("@/shared/lib/public-cache");
    setResponseHeader(DEGRADED_RESPONSE_HEADER, "1");
  } catch {
    // Hors contexte de requête (tests) : rien à marquer.
  }
}

export async function seedOnServer<T>(
  label: string,
  load: () => Promise<T>,
  timeoutMs: number = SEED_TIMEOUT_MS,
): Promise<T | null> {
  if (!import.meta.env.SSR) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const loading = load();
    // Si le délai gagne, la lecture continue seule : son éventuel rejet ne doit
    // pas devenir un rejet non géré.
    loading.catch(() => undefined);
    const timedOut = new Promise<typeof SEED_TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(SEED_TIMED_OUT), timeoutMs);
    });
    const result = await Promise.race([loading, timedOut]);
    if (result === SEED_TIMED_OUT) {
      logger.warn("public page SSR seed timed out — falling back to client fetch", {
        label,
        timeoutMs,
      });
      await markResponseDegraded();
      return null;
    }
    return result;
  } catch (error) {
    if (isNotFound(error)) throw error;
    logger.warn("public page SSR seed failed — falling back to client fetch", { label, error });
    await markResponseDegraded();
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Un identifiant d'URL a-t-il la FORME d'un uuid ? Les chapitres et les exercices
 * sont adressés par uuid : `/chapitre/pas-un-uuid` ne peut désigner aucune page,
 * et la route le sait sans interroger la base (la fonction serveur, elle, le
 * refuserait par une erreur de validation — indiscernable d'une panne).
 */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * Texte brut d'un champ de contenu (markdown léger, éventuellement du HTML ou des
 * directives `:::`), réduit à une phrase de description : sans balisage, sans
 * retours à la ligne, coupé au dernier mot avant `max` avec une ellipse.
 */
export function plainExcerpt(
  source: string | null | undefined,
  max = META_DESCRIPTION_MAX,
): string {
  if (!source) return "";
  const text = source
    .replace(/<[^>]*>/g, " ")
    .replace(/^:::.*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~|$\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

type MetaTag =
  { title: string } | { name: string; content: string } | { property: string; content: string };

type JsonLdScript = { type: "application/ld+json"; children: string };

export type PublicPageHead = { meta: MetaTag[]; scripts?: JsonLdScript[] };

/**
 * JSON-LD sérialisé pour un `<script>` : `<` échappé en `\u003c`, de sorte qu'un
 * titre de contenu contenant `</script>` ne puisse jamais fermer la balise.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Un maillon : ce qu'on lit, et où il mène (chemin relatif au site). */
export type PageLink = { name: string; path: string };

/**
 * Le fil d'Ariane d'une page, en `BreadcrumbList` schema.org — ce que Google
 * affiche à la place de l'URL brute (`…/chapitre/2bd52d30-…` ne dit rien à
 * personne ; « 7ème année › Mathématiques » dit où l'on est). Du plus large au
 * plus précis, la page elle-même en dernier.
 */
export function breadcrumbJsonLd(trail: PageLink[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((link, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: link.name,
      item: `${SITE_URL}${link.path}`,
    })),
  };
}

/** Une liste ordonnée de pages (les cours d'une matière), en `ItemList` schema.org. */
export function itemListJsonLd(name: string, items: PageLink[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((link, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: link.name,
      url: `${SITE_URL}${link.path}`,
    })),
  };
}

/**
 * `og:locale` d'une langue de CONTENU. Un cours d'arabe partagé sur Facebook ou
 * WhatsApp est un contenu arabe, quelle que soit la langue d'interface du
 * visiteur. Les valeurs sont celles que Facebook reconnaît (il n'a ni `ar_TN` ni
 * `fr_TN`) ; une langue inconnue ne déclare rien plutôt que de mentir.
 */
const OG_LOCALE_BY_LANGUAGE: Record<string, string> = {
  fr: "fr_FR",
  ar: "ar_AR",
  en: "en_US",
};

export type PublicPageMetaInput = {
  /** Le nom propre de la page, sans le nom du site (il est ajouté). */
  title: string;
  /** Une phrase ; vide → la description par défaut de la racine reste en place. */
  description?: string;
  /** `article` pour une leçon ; `website` (défaut) pour un sommaire. */
  type?: "website" | "article";
  /** Chemin relatif au site, pour `og:url`. */
  path: string;
  /** Langue du CONTENU (`subjects.content_language`), pour `og:locale`. */
  contentLanguage?: string | null;
  /** Données structurées schema.org — un `<script type="application/ld+json">` par objet. */
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
};

/**
 * Le suffixe de marque des titres d'onglet du site public, tel qu'un robot le reçoit
 * (sans cookie, donc en français). `publicPageHead` l'écrit dans la langue de la
 * requête (« نقرا نلعب » en arabe).
 */
export const SITE_TITLE_SUFFIX = " · Na9ra Nal3ab";

/**
 * Le `<head>` propre à une page publique. TanStack Router fait gagner la route la
 * plus profonde pour un même `name`/`property` : ces balises remplacent donc
 * celles, génériques, de la racine, sans les dupliquer.
 */
export function publicPageHead(input: PublicPageMetaInput): PublicPageHead {
  const fullTitle = `${input.title} · ${BRAND[getShellLocale()]}`;
  const description = plainExcerpt(input.description);
  const meta: MetaTag[] = [
    { title: fullTitle },
    { property: "og:title", content: fullTitle },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:url", content: `${SITE_URL}${input.path}` },
  ];
  if (description) {
    meta.push(
      { name: "description", content: description },
      { property: "og:description", content: description },
    );
  }
  const ogLocale = input.contentLanguage ? OG_LOCALE_BY_LANGUAGE[input.contentLanguage] : undefined;
  if (ogLocale) meta.push({ property: "og:locale", content: ogLocale });
  if (!input.jsonLd) return { meta };
  const documents = Array.isArray(input.jsonLd) ? input.jsonLd : [input.jsonLd];
  return {
    meta,
    scripts: documents.map((data) => ({
      type: "application/ld+json",
      children: serializeJsonLd(data),
    })),
  };
}
