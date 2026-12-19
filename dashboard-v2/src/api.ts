import type { Measurement } from "./types";

const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");
const controlBridgeUrl = (
  import.meta.env.VITE_CONTROL_BRIDGE_URL ?? "http://127.0.0.1:8765"
).replace(/\/$/, "");

export type SampleLabel = "FRESH" | "AGING" | "STALE";

export interface StartSamplingRequest {
  sample_id?: string;
  label?: SampleLabel;
}

export async function startSampling(options: StartSamplingRequest = {}): Promise<void> {
  const body: StartSamplingRequest = {};
  if (options.sample_id?.trim()) body.sample_id = options.sample_id.trim();
  if (options.label) body.label = options.label;
  const response = await fetch(`${controlBridgeUrl}/api/v1/sampling/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string"
        ? payload.detail
        : `Control bridge error (${response.status})`;
    throw new Error(detail);
  }
}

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
