// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CHALLENGE_RETRIES,
  applyRound,
  classifyResponse,
  isVercelChallenge,
  probeLayer,
  runProbe,
} from "../uptime-probe.mjs";

const HEALTHY = {
  "/api/health": JSON.stringify({ status: "ok", checks: { database: "ok", auth: "ok" } }),
  "/": "<html><title>Na9ra Nal3ab</title></html>",
  "/matiere/arabic-2eme": '<a href="/chapitre/abc">ch</a>',
};
const res = (status, body = "", headers = {}) => new Response(body, { status, headers });
const challenge = () =>
  res(403, "Vercel Security Checkpoint", { "x-vercel-mitigated": "challenge" });
const noSleep = async () => {};

/** Un fetch simulé : `plan(path, n)` décide la n-ième réponse pour ce chemin. */
function fakeFetch(plan) {
  const calls = {};
  const impl = async (url) => {
    const path = new URL(url).pathname;
    calls[path] = (calls[path] ?? 0) + 1;
    return plan(path, calls[path]);
  };
  return { impl, calls };
}
const run = (plan, rounds = 4) =>
  runProbe({ base: "https://prod.test/", rounds, fetchImpl: fakeFetch(plan).impl, sleep: noSleep });

describe("sonde de disponibilité — le défi de Vercel n'est pas une panne (R1c)", () => {
  it("reconnaît le défi par son en-tête, pas par le seul 403", () => {
    const h = (v) => new Headers(v ? { "x-vercel-mitigated": v } : {});
    expect(isVercelChallenge(403, h("challenge"))).toBe(true);
    expect(isVercelChallenge(429, h("challenge"))).toBe(true);
    expect(isVercelChallenge(403, h())).toBe(false);
    expect(isVercelChallenge(403, h("deny"))).toBe(false);
    expect(isVercelChallenge(200, h("challenge"))).toBe(false);
  });

  it("classe chaque couche : défi → non concluant, 5xx → KO, contenu absent → KO", () => {
    expect(classifyResponse("health", challenge()).state).toBe("inconclusive");
    expect(classifyResponse("health", { status: 503, headers: new Headers(), body: "" })).toEqual({
      state: "ko",
      cause: "HTTP 503",
    });
    const h = new Headers();
    expect(
      classifyResponse("health", { status: 200, headers: h, body: HEALTHY["/api/health"] }).state,
    ).toBe("ok");
    expect(
      classifyResponse("health", {
        status: 200,
        headers: h,
        body: JSON.stringify({ status: "ok", checks: { database: "ok", auth: "down" } }),
      }).state,
    ).toBe("ko");
    expect(classifyResponse("health", { status: 200, headers: h, body: "<html>" }).state).toBe(
      "ko",
    );
    expect(classifyResponse("home", { status: 200, headers: h, body: "<html></html>" }).state).toBe(
      "ko",
    );
    expect(
      classifyResponse("catalogue", { status: 200, headers: h, body: "<p>vide</p>" }).state,
    ).toBe("ko");
  });

  it("réessaie sous le défi et retient la vraie réponse quand elle arrive", async () => {
    const f = fakeFetch((path, n) => (n === 1 ? challenge() : res(200, HEALTHY[path])));
    expect(
      await probeLayer("health", "https://prod.test", { fetchImpl: f.impl, sleep: noSleep }),
    ).toEqual({
      state: "ok",
    });
    expect(f.calls["/api/health"]).toBe(2);
  });

  it("abandonne après les réessais : non concluant, pas KO", async () => {
    const f = fakeFetch(() => challenge());
    const v = await probeLayer("health", "https://prod.test", {
      fetchImpl: f.impl,
      sleep: noSleep,
    });
    expect(v.state).toBe("inconclusive");
    expect(f.calls["/api/health"]).toBe(CHALLENGE_RETRIES + 1);
  });

  it("une prod saine sous défi permanent n'ouvre PAS prod-down", async () => {
    const r = await run(() => challenge());
    expect(r.down).toBe(false);
    expect(r.inconclusive).toEqual({ health: 4, home: 4, catalogue: 4 });
  });

  it("un défi entre deux échecs réels ne casse pas la série : la panne est vue", async () => {
    // health : 503, défi (tous les réessais), 503 → deux échecs réels consécutifs.
    let round = 0;
    const r = await runProbe({
      base: "https://prod.test",
      rounds: 3,
      sleep: async (ms) => {
        if (ms === 60_000) round += 1;
      },
      fetchImpl: async (url) => {
        const path = new URL(url).pathname;
        if (path !== "/api/health") return res(200, HEALTHY[path]);
        return round === 1 ? challenge() : res(503, "");
      },
    });
    expect(r.down).toBe(true);
    expect(r.causes).toBe("- **health** : HTTP 503");
  });

  it("une vraie panne reste rouge ; un hoquet isolé, non", async () => {
    expect((await run((p) => (p === "/" ? res(500) : res(200, HEALTHY[p])))).down).toBe(true);
    const once = fakeFetch((p, n) => (p === "/" && n === 1 ? res(500) : res(200, HEALTHY[p])));
    const r = await runProbe({
      base: "https://prod.test",
      rounds: 4,
      fetchImpl: once.impl,
      sleep: noSleep,
    });
    expect(r.down).toBe(false);
  });

  it("applyRound : ok remet à zéro, non concluant laisse la série telle quelle", () => {
    const streak = { health: 1, home: 1, catalogue: 1 };
    const down = {};
    applyRound(
      streak,
      {
        health: { state: "ok" },
        home: { state: "inconclusive" },
        catalogue: { state: "ko", cause: "HTTP 502" },
      },
      down,
    );
    expect(streak).toEqual({ health: 0, home: 1, catalogue: 2 });
    expect(down).toEqual({ catalogue: "HTTP 502" });
  });

  it("le workflow appelle bien ce script (la logique ne revit pas dans le shell)", () => {
    const wf = readFileSync(resolve(process.cwd(), ".github/workflows/uptime-watch.yml"), "utf8");
    expect(wf).toContain("node scripts/ci/uptime-probe.mjs");
    expect(wf).not.toContain("check() {");
  });
});
