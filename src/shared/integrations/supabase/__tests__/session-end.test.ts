// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  noteRefreshRefused,
  resetSessionEndForTests,
  sessionEndedByServer,
} from "@/shared/integrations/supabase/session-end";

beforeEach(() => {
  resetSessionEndForTests();
});

describe("sessionEndedByServer", () => {
  it("faux tant que rien n'a été refusé", () => {
    expect(sessionEndedByServer()).toBe(false);
  });

  it("vrai juste après un refus, faux une minute plus tard", () => {
    noteRefreshRefused(1_000_000);
    expect(sessionEndedByServer(1_000_500)).toBe(true);
    expect(sessionEndedByServer(1_000_000 + 59_999)).toBe(true);
    expect(sessionEndedByServer(1_000_000 + 60_000)).toBe(false);
  });

  it("une horloge qui recule ne fabrique pas un refus récent", () => {
    noteRefreshRefused(10_000_000);
    expect(sessionEndedByServer(10_000_000 - 3_600_000)).toBe(false);
  });
});
