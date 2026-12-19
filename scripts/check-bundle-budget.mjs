import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const clientAssetsDir = join(process.cwd(), "dist", "client", "assets");

const BUDGETS = {
  // Chunk d'entrée — le seul que TOUT élève télécharge et parse, sur son appareil à lui.
  //
  // 450→456 KB (2026-09-09). Ce plafond n'avait pas bougé depuis sa pose, le 2026-06-01,
  // et c'était le seul de ce fichier sans une ligne pour dire pourquoi. Trois mois de
  // croissance y ont été absorbés en silence : mesuré sur `main` (0b4d272d) le jour du
  // relèvement, le chunk pesait **449,86 KB pour 450,00** — 139 octets de marge, 99,97 %
  // du plafond consommé. La PR qui a rougi n'a pas fait déborder le budget ; elle est
  // arrivée quand il n'y avait plus rien dedans.
  //
  // CE QU'ELLE AJOUTE, ET POURQUOI ÇA NE SE DÉCOUPE PAS. 270 octets :
  // `useExitOnRefusedSession` (#969), appelé par la frontière d'erreur racine. Le
  // découpage — la règle que `i18n-` impose avant tout relèvement — ne s'applique pas
  // ici : ce hook s'exécute au moment où l'application vient d'échouer, et c'est le pire
  // moment pour aller CHERCHER du code sur le réseau. Un import dynamique en ferait une
  // sortie de secours qui dépend de ce qui est déjà cassé.
  //
  // CE QUE CE RELÈVEMENT NE RÈGLE PAS. 5,8 KB de marge, et l'entrée continuera de
  // grossir. Le vrai correctif est le découpage du chunk d'entrée, pas un dix-septième
  // palier : la prochaine PR du chemin critique qui rougit ici devrait l'ouvrir plutôt
  // que relever encore. C'est écrit ici pour que ce soit visible AVANT d'y arriver, et
  // pas seulement dans le message de commit qui l'aura constaté.
  //
  // 2026-11-12 — LE DÉCOUPAGE EST FAIT (issue #1250) ; le plafond, lui, ne bouge pas.
  // Le 2026-11-11 `main` était à 455,70 KB : 0,30 de marge, et `react` 19.3 (+28 KB,
  // mesurés) restait écarté. Mesure par source map ce jour-là : 391 KB de bibliothèques
  // dans l'entrée pour 44 KB de code de l'application. Trois sorties, aucune
  // fonctionnalité retirée :
  //   - les souches de fonctions serveur qu'un import en tête de route publique y
  //     faisait entrer (#1251) — 455,70 → 454,42 ;
  //   - la page de réinitialisation du mot de passe, qu'un `export` de son composant
  //     empêchait de découper (#1253) — 454,46 → 445,90 ;
  //   - `sonner` (32,8 KB), monté en dur à la racine pour des notifications qui
  //     n'arrivent qu'après un geste : chargé après l'hydratation par
  //     `components/ui/lazy-toaster.tsx` — 445,90 → 413,02.
  // Ce qui reste est le socle : react-dom 171, le routeur TanStack ~93, query-core 32,
  // tailwind-merge 27, seroval 25. Deux règles tiennent ce terrain, et l'outil signale
  // la première à chaque build (« will not be code-split ») : un fichier de route
  // n'exporte pas son composant ; un `loader` importe sa fonction serveur à la demande.
  // Les 43 KB rendus ne sont pas un crédit à dépenser : une fois `react` 19.3 entré,
  // ramener ce plafond près du réel est le geste suivant.
  //
  // 2026-11-12, suite — LE SOCLE REACT A SON CHUNK, et le plafond est partagé en deux
  // sans monter d'un octet : 456 = 242 (`index-`) + 214 (`vendor-react-`).
  // Mesure par source map (docs/performance-audit.md §0-quater, rt-05) : `react` et
  // l'entrée de `react-dom` avaient été rangés par le bundler dans `vendor-dndkit`, que
  // l'entrée importait donc statiquement — 44 KB de glisser-déposer sur chaque page. Un
  // groupe prioritaire `vendor-react` (vite.config.ts) les en sort ; `motion` cesse du
  // même coup d'être tiré par l'entrée. Le moteur de son (`src/lib/sound`, chargé au
  // premier geste) sort aussi. Sur `main` du jour : 237,36 KB ici, 188,68 KB dans
  // `vendor-react-`, et sur la page d'accueil le JavaScript du premier rendu passe de
  // 305,0 à 250,3 KB brotli (`npm run perf:budget`, même commit avant/après).
  //
  // 2026-11-22 — UNE ROUTE DE PLUS (`/bilan`, le bilan et le programme du jour), et le partage
  // bouge d'UN KB sans que la somme monte d'un octet : 456 = 243 (`index-`) + 213
  // (`vendor-react-`). `main` du jour était à 241,91 KB — 0,09 de marge — et une route coûte
  // ici son entrée dans l'arbre des routes, son `head` et ses chunks dans la table de
  // préchargement : +0,51 KB mesurés (242,42), tout le reste de la fonctionnalité étant dans
  // des chunks paresseux (`bilan-`, `study-report-view-`, `study-plan-card-`, `i18n-study-`).
  // `vendor-react-` est à 188,68 KB : le KB vient de sa marge, pas d'un relèvement. La règle
  // d'au-dessus tient toujours — la prochaine route devra d'abord rendre de la place ici.
  //
  // 2026-12-19 — UN CORRECTIF DE SÉCURITÉ, PAS UNE FONCTIONNALITÉ : 456 = 244 + 212. L'avis
  // critique GHSA-p4f5-76q4-ffq7 impose vite 8.2.6, qui tire rolldown 1.2.15 → 1.2.19. Le même
  // code source sort plus lourd de quelques dizaines d'octets : 242,97 KB en local, 243,00 en CI,
  // pour 243. Le KB vient, comme le 2026-11-22, de la marge de `vendor-react-` (188,68 KB
  // mesurés) ; la somme ne monte pas d'un octet. La règle tient : une route ou un écran de plus
  // rend d'abord de la place ici.
  "index-": 244 * 1024,
  // `react` + `react-dom` + `scheduler`, et rien d'autre. 188,68 KB mesurés. La marge
  // (23 KB depuis le 2026-12-19, 24 avant) est la part du plafond commun que `index-` ne
  // prend pas ; `react` 19.3 en demande 28 (docs/dependency-maintenance.md) : il la
  // dépassera de 5 KB, et c'est à ce moment-là, chiffres en main, que la somme des deux
  // plafonds se rediscute — pas avant.
  "vendor-react-": 212 * 1024,
  // ---------------------------------------------------------------------------
  // Catalogues i18n. DEUX budgets depuis le 2026-08-26, parce que le catalogue
  // n'est plus monolithique :
  //   `i18n-`        le catalogue app-wide (fr/en/ar) — chargé par tout le monde ;
  //   `i18n-parent-` la surface parent — chargée avec /suivi et /parent-report.
  //
  // ## Pourquoi le plafond app-wide a BAISSÉ (208 → 184 KB)
  //
  // Le 2026-08-26 le chunk mesurait 207,65 KB pour 208,00 : 0,17 % de marge. La PR
  // #871 avait dû RETIRER deux de ses trois clés pour repasser le gate, et le
  // dix-septième relèvement était dû. Il n'a pas eu lieu. `parentReport.*` — que
  // l'entrée « 136→156 » désignait comme le premier candidat au découpage — est
  // sorti du catalogue, avec `parentDaily.*` qui sert les deux mêmes écrans :
  //
  //   avant   i18n 207,65 KB
  //   après   i18n 171,27 KB  +  i18n-parent 36,53 KB (chargé par les seuls parents)
  //
  // 36 KB rendus à chaque élève, et 12,7 KB de marge rendus au plafond app-wide.
  // Le mécanisme : `src/lib/i18n/parent/{fr,en,ar}.ts` (données pures, isolées par
  // `manualChunks`) + `useParentT()`, qui fusionne les deux catalogues — aucun
  // chemin de clé ne change côté écran. Détail : `src/lib/i18n/parent/index.ts`.
  //
  // ## Ce que la mesure a dit des DEUX AUTRES candidats
  //
  // Les entrées « 164→192 » et « 192→208 » ajoutaient `ai.*` et `tutor.*` à la liste
  // de ce qui justifierait le découpage. Le graphe d'imports, relu le 2026-08-26,
  // n'est d'accord que pour l'un des deux :
  //
  //   `tutor.*` (19,3 KB de source, fr+en+ar) — NON. Ses composants sont importés par `dashboard.tsx`,
  //     `quest.$exerciseId.tsx` et `chapitre.$chapterId.tsx` (route PUBLIQUE). Le
  //     sortir en chunk n'en ferait qu'une dépendance statique de plus du tableau de
  //     bord : les mêmes octets, dans un autre fichier. L'entrée « 192→208 » se
  //     trompait — la corriger ici plutôt que de la laisser induire un lot inutile.
  //
  //   `ai.*` (25,6 KB de source, fr+en+ar) — OUI, à deux clés près. Ses écrans (/forge, /console,
  //     /admin/ia, /parametrage) sont tous des routes paresseuses ; le seul
  //     consommateur monté par le dashboard et le lecteur de chapitre est
  //     `ForgeEntry`, et il n'utilise que `ai.forgeTitle` et `ai.forgeDesc`. Ces
  //     deux-là restent app-wide, les 116 autres partent (118 clés comptées dans
  //     `fr.ts` le 2026-08-26 — l'entrée « 164→192 » en annonçait 63, le namespace a
  //     doublé depuis). C'est le prochain lot.
  //
  // ## La règle, maintenant
  //
  // Une microcopy qui ne sert QU'À UNE SURFACE atteinte par des routes paresseuses
  // n'entre pas dans `TranslationKeys` : elle prend son catalogue et son budget, sur
  // le modèle de `parent/`. Relever `i18n-` reste permis, mais c'est devenu
  // l'exception qui doit dire pourquoi le découpage ne s'appliquait pas.
  //
  // ## Les seize paliers 80 → 208 KB, et ce que chacun a payé
  //
  // (La prose d'origine de chaque palier est dans `git log -p` sur ce fichier ; ce
  // qui reste utile ici, c'est la cadence — et elle est le vrai argument.)
  //    80→ 84  mentions légales + propriété intellectuelle trilingues
  //    84→ 88  badge bêta + canal de signalement de bug
  //    88→ 96  rapport famille actionnable + section « Espace Famille »
  //    96→100  namespace duels (étude 05)
  //   100→104  clés d'erreur de route (étude 14 lot 3, R-6)
  //   104→108  hub Arène + libellés de nav « Suivi parent » (étude 15 lot 5)
  //   108→116  funnel public (étude 15 lot 8) + drill-down lycée (étude 16 lot 3)
  //   116→118  mode rappel actif (étude 17 lot 4)
  //   118→120  lecteur « En vidéo » (étude 23 lot 2)
  //   120→128  parcours élève (étude 22)
  //   128→136  examen blanc, namespace `exam.*` (étude 02)
  //   136→156  suivi parental « jour par jour », ~110 clés ×3 — le plus gros d'un
  //            seul coup, et le premier à nommer le découpage comme le vrai correctif
  //   156→160  menu « Paramétrage » unique (`settings.*` + `adminHub.*`)
  //   160→164  suppression de compte (GAP-024) — 0,02 KB de dépassement
  //   164→192  mode IA « à la clé de la famille » (étude 29 lot 2), namespace `ai.*`
  //   192→208  tuteur « El Ostedh » (étude 11 lots 2-3), coaching + `tutor.chat.*`
  //   208→184  DÉCOUPAGE `parent/` (2026-08-26) — la baisse, pas un palier
  //   184→188  étude 31 « l'envie de revenir » : classes de héros et titres
  //            (l'en-tête du tableau de bord, R-22), huit types de missions du
  //            jour, carte « Ta semaine », podium de ligue, accueil.
  //            ⚠️ C'est l'exception que la règle ci-dessus exige de justifier, et
  //            elle se justifie par ce qui a été DÉCOUPÉ d'abord : les libellés de
  //            la collection de badges (13 badges × nom + condition × 3 langues,
  //            ~4,5 KB) sont partis dans `i18n-badges`, servis par la seule
  //            /boutique. Ce qui reste ici sert des surfaces APP-WIDE et non
  //            paresseuses — l'en-tête du héros, l'anneau du jour, les missions —
  //            donc le découpage ne s'y applique pas.
  //
  //   188→189  étude 39 (2026-11-01) : UNE clé, l'entrée « Test de niveau » de l'en-tête
  //            public (`public.header.placement`, trois langues, 0,03 KB de dépassement).
  //            C'est l'exception que la règle ci-dessus exige de justifier : l'en-tête est
  //            rendu sur chaque page publique, il n'est pas paresseux, donc le découpage ne
  //            s'applique pas à lui — et il s'applique à TOUT LE RESTE du test, parti dans
  //            `i18n-placement-` (entrée, passation, bilan, carte du Hall). Le relèvement
  //            est le plus petit palier possible, pas une marge pour la suite : é38 lots 2,
  //            4 et 5 restent devant le même mur, et le vrai correctif est toujours le
  //            découpage (candidat mesuré : `ai.*`, 116 clés, voir ci-dessus).
  //
  //   189→ fr 61 / en 54 / ar 73  DÉCOUPAGE PAR LOCALE (2026-10-31, H2-fe) — la baisse,
  //            pas un palier : chaque élève ne descend plus que SA langue (détail ci-dessous).
  //
  // Le chunk app-wide gzippe à ~61 KB : l'impact réseau est plus doux que le chiffre
  // brut, mais le coût de parse se paie plein, lui, et sur chaque appareil d'élève.
  //
  // ## 2026-10-31 (H2-fe) : `i18n-` devient TROIS chunks, un par locale
  //
  // Le chunk trilingue mesurait 187,71 KB (192 215 octets, 66 303 gz), importé
  // statiquement par index et préchargé sur chaque page — deux langues sur trois
  // inutiles à chaque élève. Seul `i18n-fr` (défaut produit, langue du premier rendu,
  // + la méta du document) reste dans le graphe statique ; `i18n-en` et `i18n-ar` sont
  // tirés par `import()` (`src/lib/i18n/catalogues.ts`) pour la seule locale persistée,
  // dès l'évaluation du module client. Mesuré sur ce commit :
  //
  //   avant   i18n     187,71 KB (chargé par tout le monde)
  //   après   i18n-fr   60,94 KB  +  i18n-en 54,20 KB / i18n-ar 72,73 KB (en différé,
  //                                   pour la locale du visiteur seulement)
  //
  // Élève FR : −129 812 octets bruts / −43 331 gz sur le chemin critique ; EN −74 310 ;
  // AR −55 336. Plafonds à ≈ +5 % de la mesure, comme l'app-wide avant eux. Si l'un
  // de `i18n-en-`/`i18n-ar-` réapparaît dans les imports STATIQUES d'index, le
  // découpage est cassé sans que rien ne rougisse : un module partagé entre les
  // fichiers de locale (relire `manualChunks` et `src/lib/i18n/meta.ts`).
  "i18n-fr-": 64 * 1024,
  "i18n-en-": 60 * 1024,
  "i18n-ar-": 76 * 1024,
  // Surface parent (`parentReport.*` + `parentDaily.*`), mesurée 36,52 KB le
  // 2026-08-26 ; plafond à +20 % parce que le suivi « jour par jour » est récent et
  // bouge encore. Ces octets ne descendent QUE chez les comptes parent — ils sont
  // tirés par l'import dynamique des routes /suivi et /parent-report. Si ce chunk
  // réapparaît un jour dans les imports STATIQUES du chunk index, le découpage est
  // cassé sans que rien ne rougisse : relire `manualChunks` dans `vite.config.ts`.
  //
  // ## 2026-11-13 : 44 → 46 KB, à la demande du propriétaire
  //
  // Les 20 % de marge se sont consommés en deux mois et demi (36,52 → 43,94 KB). Le
  // libellé « trop de demandes » du suivi par code (refus PT429 de la borne durable,
  // audit S-1) l'a fait déborder : 44 994 → 45 291 octets (+297 bruts, +110 gz), trois
  // langues. Sans lui, un parent refusé lisait « vérifiez le code » et retapait un
  // code juste. Nouveau plafond à ≈ +4 % de la mesure — la règle des catalogues
  // par locale ci-dessus, plus les 20 % d'une surface qui débutait.
  //
  // LE PROCHAIN LEVIER N'EST PAS UN RELÈVEMENT. Ce chunk porte les TROIS langues
  // (`parent/index.ts` les importe statiquement) alors qu'un parent n'en lit qu'une.
  // Mesuré le 2026-11-13 (esbuild, minifié UTF-8) : fr 14,7 Ko / 5,8 gz, en 13,3 / 5,2,
  // ar 17,3 / 6,2 — contre 45,3 / 14,6 servis aujourd'hui : ≈ 9 Ko gz rendus à chaque
  // parent. ÉCARTÉ ce jour-là, pour une raison qui tiendra tant que l'architecture
  // tient : l'hydratation ne rejoue NI `loader` NI `beforeLoad` (router-core,
  // `load-client.js` : seuls les chunks de composant sont attendus). Un catalogue tiré
  // à la demande ne serait donc pas là quand `/suivi`, rendue au serveur, s'hydrate. Il
  // faudrait le faire voyager dans les données du loader, le poser dans un contexte
  // sous les ~40 appels de `useParentT`, traiter à part la bascule de langue à chaud,
  // et reprendre une quinzaine de tests de composants — pour un gain qui ne touche
  // que les parents, sur des routes paresseuses. À rouvrir quand ce plafond rougira.
  "i18n-parent-": 46 * 1024,
  // Surface boutique : les libellés de la collection de badges (nom + condition,
  // 13 badges × 3 langues, é31 lot 2). Servis par la seule route /boutique, elle
  // aussi chargée dynamiquement. C'est la règle ci-dessus APPLIQUÉE plutôt que
  // contournée : sans ce découpage, `i18n-` réclamait son dix-septième
  // relèvement pour une microcopy qu'un élève sur dix verra.
  "i18n-badges-": 12 * 1024,
  // Surface progression : étoiles de chapitre, sceaux de matière, effort
  // (étude 34 R-17). Servis par le hub matière, puis par le QG et le suivi
  // parental aux lots 3 et 4 — toutes des routes chargées dynamiquement. Le
  // plafond est posé AVEC le chunk, à 16 KB, pour que les lots suivants aient
  // où grandir sans rouvrir la discussion du budget app-wide.
  "i18n-progress-": 16 * 1024,
  // Surface du guide intégré (2026-10-19) : une fiche d'aide par écran + la règle
  // d'or, en trois langues. Tirée par la fiche paresseuse et les routes qui
  // posent cartes de première visite et bulles « ? ». Plafond posé avec le chunk.
  "i18n-guide-": 40 * 1024,
  // Surface du test de niveau (étude 39) : l'entrée, la passation, le bilan, la carte du Hall,
  // en trois langues. Tirée par la route publique `/test-de-niveau` (paresseuse) et par la
  // carte du Hall en `lazy()` — jamais par le chunk index. Plafond posé avec le chunk.
  "i18n-placement-": 24 * 1024,
  // Surface du bilan et du programme du jour (2026-11-22) : niveau par matière, chapitres vus
  // en classe, programme — en trois langues, pour l'élève et son parent. Tirée par la carte du
  // tableau de bord en `lazy()`, par `/bilan` et par le suivi parental. Plafond posé avec le chunk.
  "i18n-study-": 12 * 1024,
  "vendor-supabase-": 240 * 1024,
  "vendor-motion-": 150 * 1024,
  // @dnd-kit (core+sortable+utilities) powering the B2 ordering/matching
  // boards — dedicated chunk (see vite.config codeSplitting).
  // 64→48 KB (2026-11-12) : `react` n'y est plus (voir `vendor-react-`) ; 43,22 KB mesurés.
  "vendor-dndkit-": 48 * 1024,
  // Dashboard route chunk. Bumped 30→32 KB for the flagship-concours banner
  // integration (the banner trio is lazy-loaded into its own chunk; only the
  // small lazy glue lands here). Heavy sections (radar/3D, badges/shop) stay lazy.
  //
  // 32→36 KB — étude 31 « l'envie de revenir ». L'écran gagne trois surfaces :
  // l'anneau du jour branché sur l'XP réel (lot 3), la carte « Ta semaine »
  // (lot 5) et la bannière d'événement (lot 8). Les DEUX cartes sont
  // `lazy()` — seule leur glu atterrit ici, comme pour les objectifs — et le
  // relèvement paie ce qui ne peut pas l'être : trois lectures, leur câblage et
  // l'en-tête du héros (cadre, palier, titre). Mesuré 34,00 KB ; plafond à +6 %.
  //
  // 36→37 KB — étude 39 (2026-11-01) : « Ton bilan de départ ». La carte est `lazy()` et
  // porte elle-même sa lecture et son catalogue (`i18n-placement`) ; seule sa glu d'import
  // dynamique atterrit ici (mesuré 36,36 KB pour 36,00). Le palier paie ce qui ne peut pas
  // être découpé davantage : le point d'accroche d'une carte de plus dans la zone progression.
  "dashboard-": 37 * 1024,
  // --- Vendor chunks that had NO budget until the 2026-08-10 perf/quality pass
  // (finding M1-fe). They were free to grow uncaught: every Radix primitive or
  // Lucide icon added anywhere in the app lands here, and nothing complained.
  // Ceilings are set ~15 % above the measured size at that date, so they catch a
  // real regression without tripping on ordinary churn.
  //
  // Radix primitives (measured 76.03 KB). Shared by every screen — it is on the
  // critical path, so growth here is felt everywhere.
  "vendor-radix-": 88 * 1024,
  // Lucide icons (measured 23.27 KB). Tree-shaken per import: a jump usually
  // means a barrel/namespace import (`import * as Icons`) slipped in.
  "vendor-icons-": 32 * 1024,
  // three.js landing scene (measured 856.85 KB). Lazy, desktop-only and
  // reduced-motion gated, so it never blocks first paint — but it is by far the
  // largest asset we ship, and it deserves a ceiling like everything else.
  "vendor-three-": 900 * 1024,
};

/**
 * ⚠️ Ici « kB » veut dire **KiB** (1024 octets) — les budgets ci-dessus aussi.
 * Le log de `vite build`, lui, compte en kB **décimaux** (1000 octets) : le même
 * chunk s'y affiche 2,34 % plus gros. Un `i18n-…js 175.38 kB` chez Vite est le
 * `171,27 kB` mesuré ici, et comparer les deux colonnes fait conclure à une
 * régression de 10 KB qui n'existe pas (perdu une reconstruction complète à ce
 * piège le 2026-08-26). Pour comparer un avant/après, lire **une seule** des deux
 * sources de bout en bout.
 */
function bytesToKb(bytes) {
  return (bytes / 1024).toFixed(2);
}

const BUDGET_PREFIXES = Object.keys(BUDGETS);

/**
 * Attribue un chunk à son budget LE PLUS SPÉCIFIQUE.
 *
 * Sans ça, `i18n-parent-<hash>.js` compterait aussi pour la clé `i18n-` — dont il
 * porte le préfixe — et comme on garde le plus GROS match, le jour où une surface
 * dépasserait le catalogue app-wide le budget `i18n-` mesurerait silencieusement
 * le mauvais fichier. Départager par longueur de hash est exclu : les hash Vite
 * contiennent des tirets (`vendor-radix-v7Qir-fi.js`). C'est donc le préfixe le
 * plus long qui gagne.
 */
function findLatestChunkSize(prefix) {
  const entries = readdirSync(clientAssetsDir).filter(
    (name) =>
      name.endsWith(".js") &&
      name.startsWith(prefix) &&
      !BUDGET_PREFIXES.some((other) => other.length > prefix.length && name.startsWith(other)),
  );
  if (entries.length === 0) return null;
  const sizes = entries.map((name) => ({
    name,
    size: statSync(join(clientAssetsDir, name)).size,
  }));
  sizes.sort((a, b) => b.size - a.size);
  return sizes[0];
}

/**
 * Chunks INTERDITS côté client — un préfixe qui ne doit exister dans aucun build.
 *
 * `schemas-` est zod (`zod/v4/classic/schemas.js`, 81 KB sur les 84 du chunk,
 * 23,6 KB gzip). Mesuré le 2026-10-31 : il était servi sur /auth, /parametrage,
 * /suivi et /parent-report, sans qu'un seul `parse` y tourne — le compilateur de
 * TanStack Start retire les validateurs du stub client, mais pas un schéma
 * construit au niveau module du fichier (`parent-report.server.ts`,
 * `insights/daily-report.ts`, `display-name.ts`). Ces schémas vivent depuis dans
 * des modules `*.schema(s).ts` que seuls les validateurs et les handlers
 * importent. Si zod devait un jour servir au client, ce serait `zod/mini`
 * (secouable), et une ligne ici dirait pourquoi.
 */
const FORBIDDEN_CHUNKS = {
  "schemas-": "zod ne doit jamais atteindre un chunk client (2026-10-31)",
};

let failed = false;

console.log("Bundle budget check:\n");
for (const [prefix, reason] of Object.entries(FORBIDDEN_CHUNKS)) {
  const present = readdirSync(clientAssetsDir).filter(
    (name) => name.endsWith(".js") && name.startsWith(prefix),
  );
  if (present.length === 0) {
    console.log(`- ${prefix}: absent => OK`);
    continue;
  }
  console.log(`- ${present.join(", ")}: forbidden chunk => FAIL (${reason})`);
  failed = true;
}
for (const [prefix, maxSize] of Object.entries(BUDGETS)) {
  const chunk = findLatestChunkSize(prefix);
  if (!chunk) {
    console.log(`- ${prefix}: skipped (chunk not found)`);
    continue;
  }

  const ok = chunk.size <= maxSize;
  const status = ok ? "OK" : "FAIL";
  console.log(
    `- ${chunk.name}: ${bytesToKb(chunk.size)} kB / budget ${bytesToKb(maxSize)} kB => ${status}`,
  );

  if (!ok) failed = true;
}

if (failed) {
  console.error("\nBundle budget check failed.");
  process.exit(1);
}

console.log("\nBundle budget check passed.");
