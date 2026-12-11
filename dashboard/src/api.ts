import type { Measurement } from "./types";

const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");

export async function fetchMeasurements(
  signal?: AbortSignal,
): Promise<Measurement[]> {
  const response = await fetch(
    `${apiBaseUrl}/api/v1/measurements?limit=100`,
    { signal, headers: { Accept: "application/json" } },
  );
  if (!response.ok) {
    throw new Error(`Backend API error (${response.status})`);
  }
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new Error("Backend returned an invalid measurements response");
  }
  return payload as Measurement[];
}
