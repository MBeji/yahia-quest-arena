/**
 * LA BOÎTE NOIRE DES REFUS D'AUTH, ENFIN LUE — étude #938, premier lot.
 *
 * `client_errors` existe depuis la migration `20260831140000` et personne ne la
 * lisait : ses seuls consommateurs dans tout le dépôt étaient son propre writer
 * (`client-log.server.ts`), son test, et deux mentions en documentation. Aucun
 * workflow, aucun script, aucune garde. C'est le mode de panne que le dépôt de
 * corpus documente à propos de `report-triage.yml`, « mort 26 jours en criant
 * dans un onglet que personne n'ouvrait » — sauf qu'ici il n'y avait même pas
 * d'onglet. Entre le 2026-08-18 et le 2026-08-31 la même panne d'authentification
 * a couru treize jours en produisant des lignes que rien ne relevait.
 *
 * Ce script est la moitié DÉTECTION. Il ne juge pas et n'écrit rien : il rend un
 * document JSON, et c'est `client-errors-watch.yml` qui décide d'ouvrir une issue.
 *
 * ── CE QU'IL MESURE, ET POURQUOI PAS AUTRE CHOSE ────────────────────────────
 *
 * • Une **fenêtre glissante**, jamais un total. Un refus d'auth isolé est
 *   routinier — toute session finit par expirer. C'est la RAFALE qui est un
 *   incident. Un compteur cumulé, lui, franchit n'importe quel seuil avec le
 *   temps et n'apprend plus rien à personne.
 *
 * • Une **ventilation par `stage` et par `err_message`**. La table des refus
 *   (`auth-refusals.ts`) donne le vocabulaire exact à agréger : un message y est
 *   écrit UNE fois, donc les regrouper rend des classes, pas du bruit.
 *
 * • Le signal le plus intéressant de tous : un refus déclaré
 *   `recovery: "fresh-token"` **qui se répète malgré la reprise**. Le contrat de
 *   `auth-refusals.ts` dit qu'un jeton neuf le guérit ; s'il revient en rafale,
 *   c'est le contrat qui est faux, pas la session de l'élève. C'est exactement la
 *   forme de #931 (`NO_HEADER` sans prédicat de reprise) et de #914.
 *
 * • Et depuis le 2026-09-04, **les soumissions de mission qui n'aboutissent
 *   pas** — le seul de ces comptes qui parle de TRAVAIL D'ÉLÈVE et pas de
 *   sessions. Il a son seuil, bien plus bas que les deux autres. Motif : le
 *   2026-09-03, un élève a fait ses exercices, validé, et le suivi parental du
 *   lendemain n'en montrait aucun ; cette garde a répondu « 0 refus dans la
 *   fenêtre » et disait vrai — `reportClientError` n'était alors appelé que
 *   derrière un refus d'auth, donc la panne n'écrivait rien. Le classement des
 *   stages vit dans `client-error-stages.ts`, lu des deux côtés.
 *
 * • ⚠️ Ce compteur a compté faux du 2026-09-04 au 2026-09-20, et les DEUX
 *   raisons tenaient à un défaut qui ne prévient pas : une valeur par défaut
 *   sûre chez elle, devenue une mesure ici.
 *     1. Le lecteur d'exercices est unique, les deux registres passaient par le
 *        même stage `quest-submit` : une correction ANONYME — ni session, ni
 *        tentative, ni XP — entrait dans le compteur du travail d'élève. D'où
 *        `public-submit`.
 *     2. `secondsUntilExpiry(undefined)` rend `0`, et `Number(null)` aussi :
 *        une ligne sans jeton se rangeait sous « jeton expiré ». D'où `ttl_s`
 *        nul à l'écriture, et `sansSession` compté à part ici.
 *   L'issue #1070 en est sortie, lue comme trois missions d'élève effacées.
 *   Les lignes ÉCRITES avant le 2026-09-20 gardent l'ambiguïté : rien ne permet
 *   de les reclasser après coup.
 *
 * • Le filtrage de la fenêtre est fait **côté serveur** (`.gte("created_at", …)`),
 *   jamais en local après une lecture bornée. Piège mesuré sur ce dépôt : les
 *   100 runs les plus récents ne couvraient qu'1 h 13, donc une fenêtre filtrée
 *   après coup aurait rendu « 0 » d'un air parfaitement vert.
 *
 * ── CE QU'IL NE FAIT PAS ────────────────────────────────────────────────────
 *
 * SELECT-only par construction, comme `export-reports.mjs` : il n'émet jamais
 * qu'une lecture. `client_errors` est en RLS **sans policy** et ses privilèges
 * sont `REVOKE`d — seule la service-role key y lit, d'où le secret exigé.
 *
 * Usage :
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/reports/export-client-errors.mjs
 *   … --window-hours 24 --out /tmp/client-errors.json
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { AUTH_REFUSALS } from "../../src/shared/integrations/supabase/auth-refusals.ts";
import {
  CLIENT_ERROR_STAGES,
  UNRECOVERED_SUBMISSION_STAGES,
} from "../../src/shared/lib/client-error-stages.ts";
import { prodTargetReason } from "../shared/prod-targets.mjs";
import { transientHint, withTransientRetry } from "../shared/supabase-transient.mjs";

/** Fenêtre par défaut : un jour. Le cron passe plus souvent, les fenêtres se recouvrent. */
export const DEFAULT_WINDOW_HOURS = 24;

/**
 * Combien de refus, dans la fenêtre, font un INCIDENT plutôt qu'une journée normale.
 *
 * ⚠️ C'est une hypothèse de départ, pas une mesure — personne n'a encore lu une
 * semaine de cette table. Elle est posée haut À DESSEIN : une garde qui crie le
 * premier jour est une garde qu'on apprend à ne plus lire, et le dépôt en a déjà
 * fait les frais. Elle se corrigera sur données réelles, et le rapport porte
 * toujours les comptes bruts pour qu'on puisse la corriger en connaissance.
 */
export const SEUILS = {
  /** Rafale, tous stages confondus. */
  totalParFenetre: 25,
  /**
   * Un refus « guérissable par un jeton neuf » qui revient malgré la reprise.
   * Seuil plus bas que le total : c'est le contrat de `auth-refusals.ts` qui se
   * démentirait, et ça vaut d'être regardé bien avant une rafale ordinaire.
   */
  freshTokenParFenetre: 10,
  /**
   * Des soumissions qui n'aboutissent pas et que RIEN ne reprend derrière
   * (`UNRECOVERED_SUBMISSION_STAGES`).
   *
   * ⚠️ Le seuil le plus bas des trois, et ce n'est pas un réglage timide : les
   * deux autres comptent des sessions refusées, celui-ci compte du TRAVAIL
   * D'ÉLÈVE qui n'est pas arrivé. Trois missions perdues dans une fenêtre de
   * 8 h, c'est déjà une soirée de travail effacée pour quelqu'un — le
   * 2026-09-03 en a été une, et elle est passée sous les deux autres seuils
   * sans rien déclencher parce que rien n'écrivait ces lignes.
   */
  soumissionParFenetre: 3,
  /**
   * Des refus d'auth sur un appareil dont l'horloge est JUSTE (|`clock_skew_s`| ≤
   * `HORLOGE_JUSTE_S`, mesure du serveur depuis #1402). Depuis #1402 une expiration se
   * compte sur l'horloge de l'appareil : un appareil à l'heure ne devrait plus être
   * refusé. Ce refus-là n'a plus d'excuse d'horloge — c'est le serveur ou le client qui
   * se trompe. Seuil bas, `token-attach` COMPRIS (R1b, 2026-12-06 : il échappait au
   * seuil bas et 58 refus en dix jours sont passés sous la rafale de 25).
   */
  refusHorlogeJusteParFenetre: 3,
  /**
   * Un même appareil refusé plusieurs JOURS distincts sur sept : le refus chronique
   * qu'aucune fenêtre de 8 h ne voit (constaté : un appareil refusé six jours sur dix,
   * jamais au-dessus d'un seuil par fenêtre).
   */
  joursRefusParAppareil: 3,
  /**
   * Plafond d'écriture de `client_errors` (trigger `client_errors_enforce_cap`) : au-delà,
   * la ligne est IGNORÉE en silence. Une garde qui lit une table saturée sous-compte
   * sans le savoir : la saturation est elle-même une alerte.
   */
  plafondMinute: 30,
  plafondJour: 1000,
  /** Part du plafond journalier à partir de laquelle on prévient (avant de perdre des lignes). */
  alerteJourRatio: 0.9,
};

/** |écart d'horloge| en secondes sous lequel un appareil est « à l'heure ». */
export const HORLOGE_JUSTE_S = 60;

const MESSAGES_AUTH = Object.values(AUTH_REFUSALS).map((r) => r.message);

/** Un refus d'AUTH : un stage d'auth, ou un message d'`auth-refusals.ts`, quel que soit le stage. */
export function estRefusAuth(row) {
  const stage = CLIENT_ERROR_STAGES[String(row.stage ?? "")];
  if (stage?.concern === "auth") return true;
  return MESSAGES_AUTH.some((m) => String(row.err_message ?? "").includes(m));
}

/** L'écart d'horloge mesuré par le serveur, ou `null` s'il manque (lignes d'avant #1402). */
export function ecartHorloge(row) {
  const p = row.payload;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const v = p.clock_skew_s;
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Un identifiant d'appareil APPROCHÉ, jamais réversible : l'empreinte de l'user-agent.
 * Le rapport finit dans une issue d'un dépôt PUBLIC — jamais l'user-agent en clair.
 * Deux appareils du même modèle se confondent : le compte par appareil est un plancher.
 */
export function empreinteAppareil(row) {
  if (!row.user_agent) return "(inconnu)";
  return createHash("sha256").update(String(row.user_agent)).digest("hex").slice(0, 8);
}

/** Les messages que le serveur écrit pour un refus qu'un jeton neuf est censé guérir. */
export const MESSAGES_FRESH_TOKEN = Object.values(AUTH_REFUSALS)
  .filter((r) => r.recovery === "fresh-token")
  .map((r) => r.message);

/**
 * Refuse de lire autre chose que la PRODUCTION.
 *
 * Même posture que `export-reports.mjs`, et pour la même raison vécue : pointé
 * sur le projet TEST, ce script rend un rapport parfaitement bien formé de la
 * mauvaise base. Rien n'échoue, rien n'avertit — la garde devient aveugle aux
 * vrais élèves tout en ayant l'air de travailler. Un fichier vide se remarque ;
 * un fichier plausible, non.
 *
 * @param {string} url
 * @returns {string}
 */
export function assertProdClientErrorSource(url) {
  if (prodTargetReason(url) === "supabase") return url;
  throw new Error(
    `[client-errors] Refus de lire « ${url} » : ce script ne lit QUE la production. ` +
      "Un rapport bien formé de la mauvaise base est pire qu'une erreur — il rend la garde " +
      "aveugle sans que rien ne le dise.",
  );
}

/**
 * Agrège les lignes de la fenêtre en un document lisible par un humain pressé.
 *
 * Pure : aucune I/O, donc testable sans base. C'est ici que vit la seule logique
 * qui mérite un test.
 *
 * @param {Array<Record<string, unknown>>} rows
 * @param {{ windowHours: number, since: string, generatedAt: string }} meta
 */
export function buildClientErrorReport(rows, meta, semaine = null) {
  const parStage = compter(rows, (r) => String(r.stage ?? "(inconnu)"));
  const parMessage = compter(rows, (r) => String(r.err_message ?? "(vide)"));

  // Le signal du contrat : un refus que `auth-refusals.ts` déclare guérissable
  // par un jeton neuf, et qui revient quand même.
  const freshToken = rows.filter((r) =>
    MESSAGES_FRESH_TOKEN.some((m) => String(r.err_message ?? "").includes(m)),
  );

  // Les grandeurs que `reportClientError` emporte pour départager les
  // hypothèses (#914 : horloge de l'appareil vs retour de veille).
  //
  // ⚠️ UN NUL N'EST PAS UN ZÉRO. `Number(null)` vaut 0 et `Number.isFinite(0)`
  // est vrai : ne filtrer que sur la finitude faisait entrer CHAQUE ligne sans
  // session dans `jetonExpire` (0 ≤ 0), donc sous « jeton que l'appareil se
  // savait expiré ». Une ligne sans jeton ne mesure aucune horloge — elle se
  // compte à part, elle ne se range pas dans un camp.
  const sansSession = rows.filter((r) => r.ttl_s === null || r.ttl_s === undefined).length;
  const ttl = rows
    .filter((r) => r.ttl_s !== null && r.ttl_s !== undefined)
    .map((r) => Number(r.ttl_s))
    .filter((n) => Number.isFinite(n));
  const jetonValideRefuse = ttl.filter((s) => s > 60).length;
  const jetonExpire = ttl.filter((s) => s <= 0).length;
  const retourDeVeille = rows.filter((r) => Number(r.last_hidden_ms) > 60_000).length;

  // Le travail d'élève qui n'est pas arrivé, et que rien ne reprend derrière.
  // Le stage suffit à le dire (`client-error-stages.ts`) : c'est la table qui
  // classe, pas une liste de chaînes retapée ici.
  //
  // ⚠️ Il ne suffisait PAS jusqu'au 2026-09-20 : le lecteur d'exercices est
  // unique et les deux registres passaient par le même `quest-submit`, si bien
  // qu'une correction anonyme — sans session, sans tentative, sans rien à
  // perdre — comptait comme une mission d'élève effacée. D'où le stage
  // `public-submit`, et la règle qui le tient : ce compteur ne prend que ce
  // qu'un élève CONNECTÉ perd.
  const soumissionsPerdues = rows.filter((r) =>
    UNRECOVERED_SUBMISSION_STAGES.includes(String(r.stage ?? "")),
  );

  const alertes = [];
  if (rows.length >= SEUILS.totalParFenetre) {
    alertes.push(
      `${rows.length} refus en ${meta.windowHours} h (seuil ${SEUILS.totalParFenetre}) — une rafale, pas des expirations isolées.`,
    );
  }
  if (freshToken.length >= SEUILS.freshTokenParFenetre) {
    alertes.push(
      `${freshToken.length} refus déclarés \`recovery: "fresh-token"\` se répètent MALGRÉ la reprise ` +
        `(seuil ${SEUILS.freshTokenParFenetre}) — c'est le contrat d'\`auth-refusals.ts\` qui se dément, pas la session de l'élève.`,
    );
  }
  if (soumissionsPerdues.length >= SEUILS.soumissionParFenetre) {
    alertes.push(
      `${soumissionsPerdues.length} soumissions de mission n'ont PAS abouti en ${meta.windowHours} h ` +
        `(seuil ${SEUILS.soumissionParFenetre}) — du travail d'élève qui n'est pas enregistré, ` +
        "donc invisible dans sa progression comme dans le suivi parental.",
    );
  }

  // Refus d'auth à horloge juste : le serveur a mesuré l'écart, il est petit, et le refus
  // est venu quand même.
  const refusHorlogeJuste = rows.filter((r) => {
    if (!estRefusAuth(r)) return false;
    const e = ecartHorloge(r);
    return e !== null && Math.abs(e) <= HORLOGE_JUSTE_S;
  });
  if (refusHorlogeJuste.length >= SEUILS.refusHorlogeJusteParFenetre) {
    alertes.push(
      `${refusHorlogeJuste.length} refus d'auth sur des appareils À L'HEURE (|écart| ≤ ${HORLOGE_JUSTE_S} s) ` +
        `en ${meta.windowHours} h (seuil ${SEUILS.refusHorlogeJusteParFenetre}) — plus d'excuse d'horloge : ` +
        "c'est le serveur ou le client qui se trompe.",
    );
  }

  // Saturation du plafond d'écriture : un pic à 30 lignes dans une minute veut dire que des
  // lignes suivantes ont pu être IGNORÉES ; le compte de la fenêtre est alors un plancher.
  const parMinute = compter(rows, (r) => String(r.created_at ?? "").slice(0, 16));
  const picMinute = Math.max(0, ...Object.values(parMinute));
  if (picMinute >= SEUILS.plafondMinute) {
    alertes.push(
      `Plafond d'écriture atteint : ${picMinute} lignes dans une même minute (plafond ${SEUILS.plafondMinute}) — ` +
        "des erreurs suivantes ont été ignorées par la base, les comptes de cette issue sont des PLANCHERS.",
    );
  }

  let chronique = null;
  if (semaine) {
    const depuis = Date.parse(meta.generatedAt) - 24 * 3_600_000;
    const jour = semaine.filter((r) => Date.parse(String(r.created_at)) >= depuis).length;
    if (jour >= SEUILS.plafondJour * SEUILS.alerteJourRatio) {
      alertes.push(
        `${jour} lignes en 24 h pour un plafond de ${SEUILS.plafondJour} — ` +
          (jour >= SEUILS.plafondJour
            ? "plafond ATTEINT : la base ignore désormais les nouvelles erreurs, la garde ne voit plus rien."
            : "la base ignorera bientôt les nouvelles erreurs, et la garde avec elle."),
      );
    }
    /** @type {Map<string, Set<string>>} */
    const jours = new Map();
    for (const r of semaine) {
      if (!estRefusAuth(r)) continue;
      const k = empreinteAppareil(r);
      if (!jours.has(k)) jours.set(k, new Set());
      jours.get(k).add(String(r.created_at ?? "").slice(0, 10));
    }
    const appareils = [...jours.entries()]
      .map(([appareil, set]) => ({ appareil, jours: set.size }))
      .filter((a) => a.appareil !== "(inconnu)" && a.jours >= SEUILS.joursRefusParAppareil)
      .sort((a, b) => b.jours - a.jours);
    chronique = { lignes24h: jour, appareils };
    for (const a of appareils) {
      alertes.push(
        `Refus CHRONIQUE : l'appareil \`${a.appareil}\` a été refusé ${a.jours} jours distincts sur 7 ` +
          `(seuil ${SEUILS.joursRefusParAppareil}) — un élève qui ne peut pas rester connecté, sous tous les seuils par fenêtre.`,
      );
    }
  }

  return {
    generatedAt: meta.generatedAt,
    window: { hours: meta.windowHours, since: meta.since },
    total: rows.length,
    parStage,
    parMessage,
    freshTokenQuiSeRepete: freshToken.length,
    soumissionsPerdues: soumissionsPerdues.length,
    /** Ce que chaque stage présent raconte, pour que l'issue se lise sans le code. */
    legendeStages: Object.fromEntries(
      Object.keys(parStage)
        .filter((stage) => stage in CLIENT_ERROR_STAGES)
        .map((stage) => [stage, CLIENT_ERROR_STAGES[stage].what]),
    ),
    horloge: {
      jetonValideRefuse,
      jetonExpire,
      retourDeVeille,
      sansSession,
      refusHorlogeJuste: refusHorlogeJuste.length,
    },
    parAppareil: compter(rows.filter(estRefusAuth), empreinteAppareil),
    picMinute,
    chronique,
    seuils: SEUILS,
    alertes,
  };
}

/**
 * @param {Array<Record<string, unknown>>} rows
 * @param {(row: Record<string, unknown>) => string} cle
 */
function compter(rows, cle) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const row of rows) {
    const k = cle(row);
    out[k] = (out[k] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

/** `--window-hours N`, ou le défaut. Une valeur non numérique est une erreur, pas un défaut. */
export function readWindowHours(argv) {
  const i = argv.indexOf("--window-hours");
  if (i === -1) return DEFAULT_WINDOW_HOURS;
  const n = Number(argv[i + 1]);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(
      `[client-errors] --window-hours attend un nombre > 0, reçu « ${argv[i + 1]} ».`,
    );
  }
  return n;
}

async function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const envPath = resolve(repoRoot, ".env");
  if (existsSync(envPath)) {
    const { default: dotenv } = await import("dotenv");
    dotenv.config({ path: envPath, override: false });
  }

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error(
      "[client-errors] SUPABASE_URL et/ou SUPABASE_SERVICE_ROLE_KEY manquants. " +
        "`client_errors` est en RLS sans policy et ses privilèges sont REVOKE : " +
        "seule la service-role key y lit.",
    );
    process.exit(1);
  }

  let windowHours;
  try {
    windowHours = readWindowHours(process.argv);
    assertProdClientErrorSource(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const since = new Date(Date.now() - windowHours * 3_600_000).toISOString();

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const res = await withTransientRetry(
    () =>
      supabase
        .from("client_errors")
        // Fenêtre filtrée CÔTÉ SERVEUR — voir l'en-tête.
        .select(
          "id, created_at, stage, err_message, http_status, ttl_s, last_hidden_ms, user_agent, payload",
        )
        .gte("created_at", since)
        .order("created_at", { ascending: false }),
    { label: "client_errors" },
  );
  if (res.error) {
    console.error(
      `[client-errors] Lecture impossible : ${res.error.message}${transientHint(res.error.message)}`,
    );
    process.exit(1);
  }

  // Sept jours, pour ce qu'aucune fenêtre de 8 h ne voit : le refus chronique d'un appareil
  // et le remplissage du plafond journalier. Plafonné par la table elle-même (1 000/jour).
  const semaineDepuis = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
  const sem = await withTransientRetry(
    () =>
      supabase
        .from("client_errors")
        .select("created_at, stage, err_message, user_agent")
        .gte("created_at", semaineDepuis)
        .order("created_at", { ascending: false })
        .limit(10_000),
    { label: "client_errors (7 j)" },
  );
  if (sem.error) {
    console.error(
      `[client-errors] Lecture 7 j impossible : ${sem.error.message}${transientHint(sem.error.message)}`,
    );
    process.exit(1);
  }

  const doc = buildClientErrorReport(
    res.data ?? [],
    { windowHours, since, generatedAt: new Date().toISOString() },
    sem.data ?? [],
  );
  const json = JSON.stringify(doc, null, 2);

  const outIdx = process.argv.indexOf("--out");
  if (outIdx !== -1 && process.argv[outIdx + 1]) {
    await writeFile(process.argv[outIdx + 1], json, "utf8");
    console.error(
      `[client-errors] ${doc.total} refus sur ${windowHours} h → ${process.argv[outIdx + 1]}`,
    );
  } else {
    process.stdout.write(`${json}\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
