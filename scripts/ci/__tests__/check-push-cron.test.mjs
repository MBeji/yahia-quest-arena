// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CRON_HOUR_UTC,
  CRON_PATH,
  RETENTION_H,
  HEARTBEAT_JOB,
  cronVerdict,
  heartbeatVerdict,
  lastClosedSlot,
  parseHeartbeat,
  parseRequestRecords,
} from "../check-push-cron.mjs";

const rec = (timestamp, httpStatus, requestPath = CRON_PATH) =>
  JSON.stringify({ type: "request", data: { timestamp, httpStatus, requestPath } });

describe("garde du push sur le signal réel — R1b", () => {
  it("le cron de vercel.json est bien celui que la garde attend", () => {
    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8"));
    expect(vercel.crons).toContainEqual({ path: CRON_PATH, schedule: `0 ${CRON_HOUR_UTC} * * *` });
  });

  it("vise le dernier créneau CLOS : avant 19:00 UTC, c'est celui de la veille", () => {
    expect(lastClosedSlot(new Date("2026-12-06T18:30:00Z")).toISOString()).toBe(
      "2026-12-05T18:00:00.000Z",
    );
    expect(lastClosedSlot(new Date("2026-12-06T19:00:00Z")).toISOString()).toBe(
      "2026-12-06T18:00:00.000Z",
    );
    expect(lastClosedSlot(new Date("2026-12-07T01:00:00Z")).toISOString()).toBe(
      "2026-12-06T18:00:00.000Z",
    );
  });

  it("ROUGE sur le cas réel du 2026-12-05 : la passe de 18:31 en 500", () => {
    const passes = parseRequestRecords(
      [rec("2026-12-05T18:31:27.143Z", 500), JSON.stringify({ type: "summary" })].join("\n"),
    );
    const v = cronVerdict(passes, new Date("2026-12-06T02:08:46Z"));
    expect(v.state).toBe("ko");
    expect(v.message).toMatch(/500/);
  });

  it("VERT sur une passe en 200 dans le créneau", () => {
    const v = cronVerdict(
      parseRequestRecords(rec("2026-12-06T18:31:00Z", 200)),
      new Date("2026-12-07T01:00:00Z"),
    );
    expect(v.state).toBe("ok");
  });

  it("ROUGE sans aucune passe — un cron qui ne part pas n'est pas un cron vert", () => {
    const v = cronVerdict([], new Date("2026-12-07T01:00:00Z"));
    expect(v.state).toBe("ko");
    expect(v.message).toMatch(/AUCUNE passe/);
  });

  it("une passe en 200 d'un AUTRE jour ne prouve pas celle du créneau", () => {
    const v = cronVerdict(
      parseRequestRecords(rec("2026-12-05T18:31:00Z", 200)),
      new Date("2026-12-07T01:00:00Z"),
    );
    expect(v.state).toBe("ko");
  });

  it("une seconde passe en 500 dans le créneau suffit à rougir", () => {
    const v = cronVerdict(
      parseRequestRecords(
        [rec("2026-12-06T18:20:00Z", 200), rec("2026-12-06T18:40:00Z", 500)].join("\n"),
      ),
      new Date("2026-12-06T20:00:00Z"),
    );
    expect(v.state).toBe("ko");
  });

  it("ignore les autres chemins et les lignes de résumé", () => {
    expect(
      parseRequestRecords(
        [rec("2026-12-06T18:31:00Z", 500, "/api/health"), '{"type":"summary"}', ""].join("\n"),
      ),
    ).toEqual([]);
  });

  it(`NON MESURABLE au-delà de ${RETENTION_H} h : jamais un vert par défaut`, () => {
    const v = cronVerdict(
      parseRequestRecords(rec("2026-12-06T18:31:00Z", 200)),
      new Date("2026-12-07T06:30:00Z"),
    );
    expect(v.state).toBe("unmeasurable");
  });

  it("une ligne illisible lève — l'entrée cassée n'est pas un « aucune passe »", () => {
    expect(() => parseRequestRecords("{pas du json")).toThrow();
  });
});

/**
 * R1f — la preuve durable : la garde rend un verdict MESURÉ quelle que soit l'heure où le
 * planificateur de GitHub la lance (#1445 : rouge sans mesure les 10 et 11 décembre).
 */
describe("garde du push sur la preuve durable (cron_heartbeats) — R1f", () => {
  const hb = (last_run_at, last_status = 200, last_ok_at = last_run_at) => ({
    last_run_at,
    last_status,
    last_ok_at,
    last_summary: { audience: 4, sent: 4 },
  });

  it("le nom du cron est celui qu'écrit le serveur", () => {
    const src = readFileSync(
      resolve(process.cwd(), "src/features/notifications/notifications.cron.server.ts"),
      "utf8",
    );
    expect(src).toContain(`PUSH_CRON_JOB = "${HEARTBEAT_JOB}"`);
  });

  it("⭐ lancée à 09:44 (hors des 12 h de journaux), elle MESURE : passe de 18:21 en 200 → vert", () => {
    const v = heartbeatVerdict(hb("2026-12-10T18:21:07Z"), new Date("2026-12-11T09:44:00Z"));
    expect(v.state).toBe("ok");
    expect(v.slot).toBe("2026-12-10T18:00:00.000Z");
    expect(v.message).toContain("200");
  });

  it("⭐ même heure, passe en 500 → rouge, avec la date du dernier succès", () => {
    const v = heartbeatVerdict(
      hb("2026-12-10T18:21:07Z", 500, "2026-12-08T18:12:00Z"),
      new Date("2026-12-11T09:44:00Z"),
    );
    expect(v.state).toBe("ko");
    expect(v.message).toContain("500");
    expect(v.message).toContain("2026-12-08T18:12:00Z");
  });

  it("⭐ dernier passage antérieur au créneau → rouge : le cron n'est pas parti", () => {
    const v = heartbeatVerdict(hb("2026-12-09T18:05:00Z"), new Date("2026-12-11T08:17:00Z"));
    expect(v.state).toBe("ko");
    expect(v.message).toContain("AUCUNE passe");
  });

  it("entre 18:00 et 19:00, la passe du jour déjà faite compte (créneau de la veille encore attendu)", () => {
    const now = new Date("2026-12-11T18:40:00Z");
    expect(heartbeatVerdict(hb("2026-12-11T18:12:00Z"), now).state).toBe("ok");
    expect(heartbeatVerdict(hb("2026-12-10T18:30:00Z"), now).state).toBe("ok");
    expect(heartbeatVerdict(hb("2026-12-11T18:12:00Z", 500, null), now).state).toBe("ko");
  });

  it("une passe en 2xx autre que 200 reste un succès ; une passe en 401 n'en est pas une", () => {
    const now = new Date("2026-12-11T20:00:00Z");
    expect(heartbeatVerdict(hb("2026-12-11T18:10:00Z", 204), now).state).toBe("ok");
    expect(heartbeatVerdict(hb("2026-12-11T18:10:00Z", 401, null), now).state).toBe("ko");
  });

  it("lit la sortie de psql : un objet, ou rien (pas encore de ligne → repli sur les journaux)", () => {
    expect(parseHeartbeat("")).toBeNull();
    expect(parseHeartbeat("  \n")).toBeNull();
    const row = parseHeartbeat(
      JSON.stringify({
        job: "push-notify",
        last_run_at: "2026-12-11T18:21:07.123+00:00",
        last_status: 200,
        last_ok_at: "2026-12-11T18:21:07.123+00:00",
        last_summary: { sent: 2 },
      }),
    );
    expect(row).toMatchObject({ last_status: 200, last_summary: { sent: 2 } });
  });

  it("une ligne sans date lisible est une entrée illisible, pas un vert", () => {
    expect(() => parseHeartbeat(JSON.stringify({ last_status: 200 }))).toThrow();
    expect(() => parseHeartbeat("pas du json")).toThrow();
  });
});
