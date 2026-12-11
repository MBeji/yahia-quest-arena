/**
 * Sert le bundle de PRODUCTION (`dist/`) en local, comme le CDN : fichiers statiques compressés
 * en brotli, fonction SSR pour le reste — avec un Supabase FACTICE en face.
 *
 * Extrait de `check-budget.mjs` (2026-12-11, S2b) pour que la sonde d'INP
 * (`measure-inp.mjs`) serve le même bundle de la même façon. Le faux Supabase est une
 * fonction `(url, init) => Response` : `check-budget` répond une erreur immédiate (aucune
 * base), `measure-inp` des données de fixture.
 */

import { spawnSync } from "node:child_process";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants as zlib } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "../..");
const CLIENT_DIR = join(ROOT, "dist/client");
export const SERVER_ENTRY = join(ROOT, "dist/server/index.js");
export const PORT = 8131;
export const ORIGIN = `http://localhost:${PORT}`;

export const DUMMY_ENV = {
  VITE_SUPABASE_URL: "https://smoke-test.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "smoke-dummy-anon-key",
  SUPABASE_URL: "https://smoke-test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "smoke-dummy-anon-key",
};

const MIME = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".html": "text/html; charset=utf-8",
};

/** Ce que le CDN compresse ; une police woff2 ou un PNG le sont déjà. */
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json|javascript)|image\/svg)/;

export function buildProdBundle() {
  console.log("▶ perf:budget — construction du bundle de production (env factice)…");
  const require = createRequire(import.meta.url);
  const vitePkgPath = require.resolve("vite/package.json");
  const viteBin = join(dirname(vitePkgPath), require(vitePkgPath).bin.vite);
  const res = spawnSync(process.execPath, [viteBin, "build"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ...DUMMY_ENV },
  });
  if (res.status !== 0) {
    console.error("✖ vite build a échoué — pas de mesure possible.");
    process.exit(1);
  }
}

/** Brotli au niveau maximal, mis en cache : un actif haché ne se compresse qu'une fois. */
const compressed = new Map();
function brotli(key, body) {
  if (key && compressed.has(key)) return compressed.get(key);
  const out = brotliCompressSync(body, {
    params: { [zlib.BROTLI_PARAM_QUALITY]: zlib.BROTLI_MAX_QUALITY },
  });
  if (key) compressed.set(key, out);
  return out;
}

function send(req, res, status, headers, body, cacheKey) {
  const type = String(headers["content-type"] ?? "");
  const acceptsBr = String(req.headers["accept-encoding"] ?? "").includes("br");
  if (acceptsBr && COMPRESSIBLE.test(type) && body.length > 512) {
    const out = brotli(cacheKey, body);
    res.writeHead(status, { ...headers, "content-encoding": "br", "content-length": out.length });
    return res.end(out);
  }
  res.writeHead(status, { ...headers, "content-length": body.length });
  return res.end(body);
}

function startServer(worker) {
  return new Promise((resolveStarted) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, ORIGIN);
      try {
        if (url.pathname.startsWith("/assets/") || extname(url.pathname)) {
          try {
            const body = await readFile(join(CLIENT_DIR, url.pathname));
            const type = MIME[extname(url.pathname)] ?? "application/octet-stream";
            return send(req, res, 200, { "content-type": type }, body, url.pathname);
          } catch {
            // Pas un fichier statique : la fonction SSR répond.
          }
        }
        // Méthode et corps transmis : une server fn POST (la correction d'une réponse) ne
        // doit pas arriver en GET — elle répondrait 405.
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
        const request = new Request(ORIGIN + req.url, {
          method: req.method,
          headers: { ...req.headers },
          ...(body && req.method !== "GET" && req.method !== "HEAD" ? { body } : {}),
        });
        const response = await worker.fetch(request, {}, { waitUntil: () => {} });
        const headers = Object.fromEntries(response.headers);
        delete headers["content-length"];
        delete headers["content-encoding"];
        return send(req, res, response.status, headers, Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        // Le détail sur la console de la mesure, jamais dans la réponse (pas de trace servie).
        console.error("serve-dist : la fonction SSR a levé", error);
        res.writeHead(500);
        res.end("serve-dist : erreur du rendu serveur");
      }
    });
    server.listen(PORT, () => resolveStarted(server));
  });
}

/**
 * Construit (si demandé) puis sert `dist/`. `supabase(url, init)` répond à la place de
 * l'hôte Supabase factice : les appels du rendu serveur ne sortent jamais du processus.
 */
export async function serveDist({ supabase }) {
  if (!existsSync(SERVER_ENTRY)) {
    console.error("✖ dist/ absent : lancer sans --no-build, ou `npm run build` avant.");
    process.exit(1);
  }
  Object.assign(process.env, DUMMY_ENV);
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(DUMMY_ENV.SUPABASE_URL)) return Promise.resolve(supabase(url, init, input));
    return realFetch(input, init);
  };
  const worker = (await import(pathToFileURL(SERVER_ENTRY).href)).default;
  return startServer(worker);
}
