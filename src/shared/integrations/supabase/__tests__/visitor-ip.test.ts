// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetRequest } = vi.hoisted(() => ({ mockGetRequest: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: mockGetRequest }));

import { VISITOR_IP_HEADER, visitorIp } from "../visitor-ip";

describe("visitorIp", () => {
  beforeEach(() => mockGetRequest.mockReset());

  it("names the header the database trusts from the service key only", () => {
    expect(VISITOR_IP_HEADER).toBe("x-nn-visitor-ip");
  });

  it("takes the first x-forwarded-for hop", () => {
    mockGetRequest.mockReturnValue({
      headers: new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }),
    });
    expect(visitorIp()).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then to a single strict bucket", () => {
    mockGetRequest.mockReturnValue({ headers: new Headers({ "x-real-ip": "198.51.100.2" }) });
    expect(visitorIp()).toBe("198.51.100.2");
    mockGetRequest.mockReturnValue({ headers: new Headers() });
    expect(visitorIp()).toBe("unknown");
  });

  it("answers a single strict bucket outside a request", () => {
    mockGetRequest.mockReturnValue(undefined);
    expect(visitorIp()).toBe("unknown");
  });
});
