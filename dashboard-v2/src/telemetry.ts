import { useCallback, useEffect, useState } from "react";
import { fetchLastHour } from "./api";
import type { Measurement } from "./types";

export function useTelemetry() {
  const [rows, setRows] = useState<Measurement[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await fetchLastHour(signal);
      setRows(result.rows);
      setTruncated(result.truncated);
      setError(null);
      setLastRefresh(new Date());
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Tidak dapat memuat data");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(() => void refresh(), 5_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refresh]);

  return { rows, truncated, loading, error, lastRefresh, refresh };
}
