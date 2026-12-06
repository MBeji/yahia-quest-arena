// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CRON_HOUR_UTC,
  CRON_PATH,
  RETENTION_H,
  cronVerdict,
  lastClosedSlot,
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
