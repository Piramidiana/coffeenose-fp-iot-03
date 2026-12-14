import type { Channel, Measurement } from "./types";

export type Trend = "naik" | "turun" | "stabil";

function meanIn(rows: Measurement[], channel: Channel, fromMs: number, toMs: number): { mean: number; count: number } | null {
  let sum = 0;
  let count = 0;
  for (const row of rows) {
    const value = row[channel];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const time = Date.parse(row.timestamp_iso);
    if (Number.isNaN(time) || time <= fromMs || time > toMs) continue;
    sum += value;
    count += 1;
  }
  return count === 0 ? null : { mean: sum / count, count };
}

/**
 * Membandingkan rata-rata tegangan 1 menit terakhir dengan 1 menit sebelumnya.
 * Hanya untuk tampilan. Hasilnya null kalau datanya belum cukup (kurang dari minCount di salah satu jendela).
 */
export function channelTrend(
  rows: Measurement[],
  channel: Channel,
  nowMs: number,
  windowMs = 60_000,
  minCount = 10,
): Trend | null {
  const recent = meanIn(rows, channel, nowMs - windowMs, nowMs + 5_000);
  const before = meanIn(rows, channel, nowMs - 2 * windowMs, nowMs - windowMs);
  if (!recent || !before || recent.count < minCount || before.count < minCount) return null;
  const change = (recent.mean - before.mean) / Math.max(Math.abs(before.mean), 0.05);
  if (change > 0.03) return "naik";
  if (change < -0.03) return "turun";
  return "stabil";
}
