import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLastHour } from "./api";

afterEach(() => vi.unstubAllGlobals());

const NOW = Date.UTC(2026, 11, 11, 5, 0, 0);

describe("fetchLastHour", () => {
  it("asks for the last hour and pages until the last page is short", async () => {
    const full = Array.from({ length: 500 }, (_, index) => ({ message_id: `a${index}` }));
    const rest = [{ message_id: "z1" }, { message_id: "z2" }, { message_id: "z3" }];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => full })
      .mockResolvedValueOnce({ ok: true, json: async () => rest });
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLastHour(undefined, NOW);

    expect(result.rows).toHaveLength(503);
    expect(result.truncated).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = new URL(fetchMock.mock.calls[0][0] as string);
    expect(first.searchParams.get("since")).toBe(new Date(NOW - 3_600_000).toISOString());
    expect(first.searchParams.get("limit")).toBe("500");
    expect(first.searchParams.get("offset")).toBe("0");
    const second = new URL(fetchMock.mock.calls[1][0] as string);
    expect(second.searchParams.get("offset")).toBe("500");
  });

  it("throws on a backend error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    await expect(fetchLastHour(undefined, NOW)).rejects.toThrow("Backend API error (503)");
  });
});
