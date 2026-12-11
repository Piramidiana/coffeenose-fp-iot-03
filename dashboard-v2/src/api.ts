import type { Measurement } from "./types";

const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");

export const WINDOW_MS = 60 * 60 * 1000;
const PAGE_SIZE = 500;
const MAX_PAGES = 20;

export interface WindowResult {
  rows: Measurement[];
  truncated: boolean;
}

/** Fetches every measurement of the last hour (newest first), page by page. */
export async function fetchLastHour(
  signal?: AbortSignal,
  now: number = Date.now(),
): Promise<WindowResult> {
  const since = new Date(now - WINDOW_MS).toISOString();
  const until = new Date(now + 60_000).toISOString();
  const rows: Measurement[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      since,
      until,
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    });
    const response = await fetch(
      `${apiBaseUrl}/api/v1/measurements?${params.toString()}`,
      { signal, headers: { Accept: "application/json" } },
    );
    if (!response.ok) {
      throw new Error(`Backend API error (${response.status})`);
    }
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error("Backend returned an invalid measurements response");
    }
    rows.push(...(payload as Measurement[]));
    if (payload.length < PAGE_SIZE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}
