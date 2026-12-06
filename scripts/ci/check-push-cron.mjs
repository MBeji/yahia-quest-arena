#!/usr/bin/env node
/**
 * LA GARDE DU PUSH SUR LE SIGNAL RÉEL — chantier de stabilisation, R1b (2026-12-06).
 *
 * Pourquoi : la veille nocturne lisait `push: "configured"` dans `/api/health` et passait au
 * vert pendant que le cron d'envoi plantait chaque jour depuis 19 jours (R1-P1-04, corrigé par
 * #1400). Des variables posées ne prouvent pas qu'un envoi part. Le seul signal d'un envoi RÉEL
 * est la réponse du cron lui-même : `GET /api/cron/notify` rend 200 `{audience, sent, pruned,
 * byTag}` quand la passe aboutit, 500 sinon.
 *
 * Où on le lit : les enregistrements de REQUÊTES de Vercel (`vercel logs requests`), qui portent
 * `httpStatus`. Mesuré le 2026-12-06 sur l'offre Hobby : les journaux d'exécution ne vivent
 * qu'une heure, mais les enregistrements de requêtes se lisent encore à 12 h (la passe du
 * 2026-12-05 18:31 UTC, en 500, lue à 02:08 le lendemain) ; à 23 h la lecture échoue.
 *
 * Verdict, pour le créneau du cron (`vercel.json` : 18:00 UTC ; Vercel Hobby le déclenche dans
 * l'heure qui suit) :
 *   - au moins une passe, toutes en 200 → VERT ;
 *   - une passe en autre chose que 200, ou AUCUNE passe dans le créneau → ROUGE ;
 *   - créneau trop ancien pour la rétention (plus de 12 h) → NON MESURABLE (le workflow se
 *     rabat alors sur la dernière preuve d'envoi : plus de 48 h → rouge).
 *
 *   node scripts/ci/check-push-cron.mjs --records requests.jsonl [--now ISO]
 * Sortie : JSON du verdict sur stdout ; code 0 vert, 1 rouge, 3 non mesurable, 2 entrée illisible.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const CRON_PATH = "/api/cron/notify";
/** Heure UTC du cron (`vercel.json`, `0 18 * * *`). */
export const CRON_HOUR_UTC = 18;
/** Vercel Hobby déclenche un cron quotidien n'importe quand dans l'heure prévue. */
export const CRON_SPREAD_MIN = 60;
/** Rétention mesurée des enregistrements de requêtes (lisible à 12 h, illisible à 23 h). */
export const RETENTION_H = 12;

/**
 * Le dernier créneau dont la fenêtre de déclenchement est close à `now` : le cron a forcément
 * eu sa chance d'y passer.
 * @param {Date} now
 */
export function lastClosedSlot(now) {
  const slot = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), CRON_HOUR_UTC),
  );
  if (now.getTime() < slot.getTime() + CRON_SPREAD_MIN * 60_000) {
    slot.setUTCDate(slot.getUTCDate() - 1);
  }
  return slot;
}

/**
 * Lit les lignes JSON de `vercel logs requests --json` ; garde les passes du cron.
 * @param {string} text
 * @returns {Array<{ timestamp: string, httpStatus: number }>}
 */
export function parseRequestRecords(text) {
  const out = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const rec = JSON.parse(t);
    if (rec?.type !== "request" || !rec.data) continue;
    if (rec.data.requestPath !== CRON_PATH) continue;
    out.push({ timestamp: String(rec.data.timestamp), httpStatus: Number(rec.data.httpStatus) });
  }
  return out;
}

/**
 * @param {Array<{ timestamp: string, httpStatus: number }>} passes
 * @param {Date} now
 * @returns {{ state: "ok" | "ko" | "unmeasurable", slot: string, passes: typeof passes, message: string }}
 */
export function cronVerdict(passes, now) {
  const slot = lastClosedSlot(now);
  const slotIso = slot.toISOString();
  const end = slot.getTime() + CRON_SPREAD_MIN * 60_000;
  if (now.getTime() - slot.getTime() > RETENTION_H * 3_600_000) {
    return {
      state: "unmeasurable",
      slot: slotIso,
      passes: [],
      message: `créneau ${slotIso} hors de la rétention des journaux de requêtes (${RETENTION_H} h) : non mesurable d'ici`,
    };
  }
  const inSlot = passes.filter((p) => {
    const t = Date.parse(p.timestamp);
    return t >= slot.getTime() && t < end;
  });
  if (inSlot.length === 0) {
    return {
      state: "ko",
      slot: slotIso,
      passes: [],
      message: `AUCUNE passe de ${CRON_PATH} dans le créneau ${slotIso} (+${CRON_SPREAD_MIN} min) : le cron n'est pas parti, ou ses journaux manquent`,
    };
  }
  const bad = inSlot.filter((p) => p.httpStatus !== 200);
  if (bad.length > 0) {
    return {
      state: "ko",
      slot: slotIso,
      passes: inSlot,
      message: `le cron d'envoi a répondu ${bad.map((p) => `${p.httpStatus} à ${p.timestamp}`).join(", ")} : AUCUN push n'est parti de cette passe`,
    };
  }
  return {
    state: "ok",
    slot: slotIso,
    passes: inSlot,
    message: `envoi réel prouvé : ${CRON_PATH} a répondu 200 à ${inSlot.map((p) => p.timestamp).join(", ")}`,
  };
}

function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i !== -1 ? process.argv[i + 1] : undefined;
  };
  const file = arg("--records");
  const now = arg("--now") ? new Date(String(arg("--now"))) : new Date();
  let passes;
  try {
    if (!file) throw new Error("--records <fichier> manquant");
    passes = parseRequestRecords(readFileSync(file, "utf8"));
  } catch (error) {
    console.error(
      `[push-cron] entrée illisible : ${error instanceof Error ? error.message : error}`,
    );
    process.exit(2);
  }
  const verdict = cronVerdict(passes, now);
  process.stdout.write(`${JSON.stringify(verdict)}\n`);
  process.exit(verdict.state === "ok" ? 0 : verdict.state === "ko" ? 1 : 3);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
