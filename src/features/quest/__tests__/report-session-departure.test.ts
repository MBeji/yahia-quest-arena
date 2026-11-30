// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRpc, mockIsRateLimited, mockWarn } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockIsRateLimited: vi.fn(),
  mockWarn: vi.fn(),
}));

const mockSupabase = { rpc: mockRpc };

vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ server: (fn: unknown) => fn }),
  createServerFn: () => {
    let handlerFn: (opts: unknown) => unknown;
    let validatorFn: ((d: unknown) => unknown) | undefined;
    const chain = {
      middleware: () => chain,
      validator: (fn: (d: unknown) => unknown) => {
        validatorFn = fn;
        return chain;
      },
      handler: (fn: (opts: unknown) => unknown) => {
        handlerFn = fn;
        return async (input: unknown) => {
          const data = validatorFn ? validatorFn(input) : input;
          return handlerFn({ data, context: { supabase: mockSupabase, userId: "user-1" } });
        };
      },
    };
    return chain;
  },
}));

vi.mock("@tanstack/react-start/server", () => ({ getRequest: vi.fn() }));
vi.mock("@/shared/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: "mock-middleware",
}));
vi.mock("@/shared/lib/rate-limit", () => ({
  isRateLimited: mockIsRateLimited,
  isRateLimitedLocal: vi.fn().mockReturnValue(false),
}));
vi.mock("@/shared/lib/logger", () => ({
  logger: { error: vi.fn(), warn: mockWarn, info: vi.fn() },
}));

import { reportSessionDeparture } from "@/features/quest/quest.guard.server";

const call = reportSessionDeparture as unknown as (
  input: unknown,
) => Promise<{ focusLosses: number | null }>;

const SESSION = "5e555555-5555-4555-8555-555555555555";

describe("reportSessionDeparture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsRateLimited.mockResolvedValue(false);
  });

  it("déclare la sortie à la session et rend le total du serveur", async () => {
    mockRpc.mockResolvedValue({ data: [{ focus_losses: 2, away_seconds: 41 }], error: null });

    await expect(call({ sessionId: SESSION, awaySeconds: 12 })).resolves.toEqual({
      focusLosses: 2,
    });
    expect(mockRpc).toHaveBeenCalledWith("record_session_departure", {
      p_session_id: SESSION,
      p_away_seconds: 12,
    });
    expect(mockIsRateLimited).toHaveBeenCalledWith(
      mockSupabase,
      "session_departure_user-1",
      30,
      60_000,
    );
  });

  it("rend null, sans lever, pour une partie rendue ou étrangère (aucune ligne)", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await expect(call({ sessionId: SESSION, awaySeconds: 5 })).resolves.toEqual({
      focusLosses: null,
    });
  });

  it("rend null et journalise quand la RPC échoue — l'écran de jeu ne casse pas", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(call({ sessionId: SESSION, awaySeconds: 5 })).resolves.toEqual({
      focusLosses: null,
    });
    expect(mockWarn).toHaveBeenCalledWith(
      "quest.reportSessionDeparture: record failed",
      expect.objectContaining({ sessionId: SESSION, error: "boom" }),
    );
  });

  it("ne touche pas la base au-delà du plafond de débit", async () => {
    mockIsRateLimited.mockResolvedValue(true);
    await expect(call({ sessionId: SESSION, awaySeconds: 5 })).resolves.toEqual({
      focusLosses: null,
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuse une entrée mal formée", async () => {
    await expect(call({ sessionId: "pas-un-uuid", awaySeconds: 5 })).rejects.toThrow();
    await expect(call({ sessionId: SESSION, awaySeconds: -1 })).rejects.toThrow();
    await expect(call({ sessionId: SESSION, awaySeconds: 1.5 })).rejects.toThrow();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
