#!/usr/bin/env node
/**
 * SONDE DE DISPONIBILITÉ — la logique de `uptime-watch.yml`, sortie du shell pour être testée
 * (chantier de stabilisation, R1c, 2026-12-06).
 *
 * Trois couches, chacune peut tomber seule :
 *   - `health`    : `/api/health` → 200, `status: ok`, `checks.database: ok`, `checks.auth: ok` ;
 *   - `home`      : `/` → 200 et la marque dans le HTML (rendu SSR de l'accueil) ;
 *   - `catalogue` : `/matiere/arabic-2eme` → 200 et au moins un lien `/chapitre/` (base lue).
 * Une couche est EN PANNE si elle échoue à deux tours consécutifs.
 *
 * POURQUOI LE « NON CONCLUANT » — Vercel répond par intermittence un 403 « Vercel Security
 * Checkpoint » (`x-vercel-mitigated: challenge`) aux requêtes répétées d'un centre de données,
 * `/api/health` compris (constaté le 2026-12-06, sans règle de pare-feu personnalisée ni
 * attaque). Un visiteur réel passe le défi dans son navigateur ; une sonde, non. Ce 403 ne dit
 * RIEN de la santé de l'application : il n'est ni un succès ni une panne. La sonde réessaie ;
 * si le défi persiste, le tour est non concluant pour cette couche — il ne compte pas dans la
 * série d'échecs et ne la remet pas à zéro. Rouge seulement sur une vraie panne.
 *
 *   node scripts/ci/uptime-probe.mjs --base https://www.na9ranal3ab.tn --rounds 4
 * Sortie : JSON `{ down, causes, inconclusive, log }` sur stdout ; code 0 (sain ou non
 * concluant), 1 (au moins une couche en panne), 2 (arguments illisibles).
 */
import { pathToFileURL } from "node:url";

export const LAYERS = /** @type {const} */ (["health", "home", "catalogue"]);
export const PATHS = { health: "/api/health", home: "/", catalogue: "/matiere/arabic-2eme" };
export const BRAND = "Na9ra Nal3ab";
/** Échecs consécutifs avant de déclarer une couche en panne. */
export const DOWN_STREAK = 2;
/** Réessais dans un même tour quand Vercel présente son défi. */
export const CHALLENGE_RETRIES = 2;
export const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 na9ra-uptime-watch";

/**
 * Le défi de Vercel : 403 (ou 429) marqué `x-vercel-mitigated: challenge`.
 * @param {number} status
 * @param {{ get(name: string): string | null }} headers
 */
export function isVercelChallenge(status, headers) {
  return (status === 403 || status === 429) && headers.get("x-vercel-mitigated") === "challenge";
}

/**
 * Verdict d'UNE réponse pour une couche.
 * @param {"health" | "home" | "catalogue"} layer
 * @param {{ status: number, headers: { get(name: string): string | null }, body: string }} res
 * @returns {{ state: "ok" | "ko" | "inconclusive", cause?: string }}
 */
export function classifyResponse(layer, res) {
  if (isVercelChallenge(res.status, res.headers)) {
    return {
      state: "inconclusive",
      cause: `HTTP ${res.status} défi Vercel (x-vercel-mitigated: challenge)`,
    };
  }
  if (res.status !== 200) return { state: "ko", cause: `HTTP ${res.status}` };
  if (layer === "health") {
    let json;
    try {
      json = JSON.parse(res.body);
    } catch {
      json = null;
    }
    const ok =
      json?.status === "ok" && json?.checks?.database === "ok" && json?.checks?.auth === "ok";
    return ok
      ? { state: "ok" }
      : { state: "ko", cause: `réponse : ${res.body.replace(/\s+/g, " ").slice(0, 160)}` };
  }
  if (layer === "home") {
    return res.body.includes(BRAND)
      ? { state: "ok" }
      : { state: "ko", cause: "200 mais page sans la marque (rendu cassé ?)" };
  }
  return res.body.includes('href="/chapitre/')
    ? { state: "ok" }
    : { state: "ko", cause: "200 mais aucun chapitre rendu (base injoignable ?)" };
}

/**
 * Une couche, un tour : réessaie tant que Vercel présente son défi.
 * @param {"health" | "home" | "catalogue"} layer
 * @param {string} base
 * @param {{ fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, retryDelayMs?: number }} [opts]
 */
export async function probeLayer(layer, base, opts = {}) {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  let verdict = { state: "ko", cause: "aucune tentative" };
  for (let attempt = 0; attempt <= CHALLENGE_RETRIES; attempt++) {
    if (attempt > 0) await sleep(opts.retryDelayMs ?? 10_000);
    try {
      const res = await fetchImpl(base + PATHS[layer], {
        headers: { "user-agent": UA },
        redirect: "follow",
        signal: AbortSignal.timeout(layer === "health" ? 15_000 : 20_000),
      });
      verdict = classifyResponse(layer, {
        status: res.status,
        headers: res.headers,
        body: await res.text(),
      });
    } catch (err) {
      verdict = {
        state: "ko",
        cause: `réseau : ${err instanceof Error ? err.message : String(err)}`,
      };
    }
    if (verdict.state !== "inconclusive") return verdict;
  }
  return verdict;
}

/**
 * Fait avancer les séries d'échecs d'un tour. Un tour non concluant ne compte pas et ne
 * remet pas à zéro : la série reprend là où la dernière mesure réelle l'a laissée.
 * @param {Record<string, number>} streak
 * @param {Record<string, { state: string, cause?: string }>} round
 * @param {Record<string, string>} down — couches en panne → cause (muté)
 */
export function applyRound(streak, round, down) {
  for (const layer of LAYERS) {
    const v = round[layer];
    if (v.state === "ok") streak[layer] = 0;
    else if (v.state === "ko") {
      streak[layer] += 1;
      if (streak[layer] >= DOWN_STREAK) down[layer] = v.cause ?? "échec";
    }
  }
}

/**
 * @param {{ base: string, rounds: number, fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, roundDelayMs?: number, retryDelayMs?: number, now?: () => Date }} o
 */
export async function runProbe(o) {
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => new Date());
  const base = o.base.replace(/\/+$/, "");
  const streak = { health: 0, home: 0, catalogue: 0 };
  /** @type {Record<string, string>} */
  const down = {};
  /** @type {Record<string, number>} */
  const inconclusive = {};
  const log = [];
  for (let r = 1; r <= o.rounds; r++) {
    /** @type {Record<string, { state: string, cause?: string }>} */
    const round = {};
    for (const layer of LAYERS) {
      round[layer] = await probeLayer(layer, base, {
        fetchImpl: o.fetchImpl,
        sleep,
        retryDelayMs: o.retryDelayMs,
      });
      if (round[layer].state === "inconclusive")
        inconclusive[layer] = (inconclusive[layer] ?? 0) + 1;
    }
    applyRound(streak, round, down);
    const parts = LAYERS.map((l) =>
      round[l].state === "ok"
        ? `${l}=ok`
        : `${l}=${round[l].state === "ko" ? "KO" : "non-concluant"}(${round[l].cause})`,
    );
    log.push(`tour ${r} (${now().toISOString().slice(11, 19)}) : ${parts.join(" ")}`);
    if (r < o.rounds) await sleep(o.roundDelayMs ?? 60_000);
  }
  const causes = Object.entries(down)
    .map(([l, c]) => `- **${l}** : ${c}`)
    .join("\n");
  return { down: Object.keys(down).length > 0, causes, inconclusive, log };
}

async function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const base = arg("--base");
  const rounds = Number(arg("--rounds") ?? "4");
  if (!base || !Number.isInteger(rounds) || rounds < 1) {
    process.stderr.write("usage : uptime-probe.mjs --base URL [--rounds N]\n");
    return 2;
  }
  const result = await runProbe({ base, rounds });
  for (const line of result.log) process.stderr.write(line + "\n");
  process.stdout.write(JSON.stringify(result) + "\n");
  return result.down ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
