import { CHANNELS, type Channel, type Measurement } from "./types";

export const INTERVAL_OPTIONS = [
  { seconds: 0, label: "Detik (mentah)" },
  { seconds: 60, label: "1 menit" },
  { seconds: 300, label: "5 menit" },
  { seconds: 600, label: "10 menit" },
] as const;

export interface ChannelStat {
  mean: number | null;
  min: number | null;
  max: number | null;
  count: number;
}

export interface Bucket {
  startMs: number;
  rowCount: number;
  phases: string[];
  origins: string[];
  sampleId: string;
  cycleNo: number;
  stats: Record<Channel, ChannelStat>;
}

function statOf(values: number[]): ChannelStat {
  if (values.length === 0) return { mean: null, min: null, max: null, count: 0 };
  const sum = values.reduce((total, value) => total + value, 0);
  return {
    mean: sum / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    count: values.length,
  };
}

function unique(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}

/**
 * Groups measurements into time buckets for display only.
 * intervalSeconds = 0 keeps every raw row as its own bucket.
 * Raw rows are never modified; the mean/min/max are derived values.
 * Returns the newest bucket first.
 */
export function bucketMeasurements(
  rows: Measurement[],
  intervalSeconds: number,
): Bucket[] {
  const items = rows
    .map((row) => ({ row, time: Date.parse(row.timestamp_iso) }))
    .filter((item) => !Number.isNaN(item.time))
    .sort((a, b) => a.time - b.time);

  const size = intervalSeconds * 1000;
  const groups: { startMs: number; items: typeof items }[] = [];
  for (const item of items) {
    if (size === 0) {
      groups.push({ startMs: item.time, items: [item] });
      continue;
    }
    const key = Math.floor(item.time / size) * size;
    const last = groups[groups.length - 1];
    if (last && last.startMs === key) last.items.push(item);
    else groups.push({ startMs: key, items: [item] });
  }

  return groups
    .map((group) => {
      const lastRow = group.items[group.items.length - 1].row;
      const stats = Object.fromEntries(
        CHANNELS.map((channel) => [
          channel,
          statOf(
            group.items
              .map((item) => item.row[channel])
              .filter(
                (value): value is number =>
                  typeof value === "number" && Number.isFinite(value),
              ),
          ),
        ]),
      ) as Record<Channel, ChannelStat>;
      return {
        startMs: group.startMs,
        rowCount: group.items.length,
        phases: unique(group.items.map((item) => item.row.phase)),
        origins: unique(group.items.map((item) => item.row.data_origin)),
        sampleId: lastRow.sample_id,
        cycleNo: lastRow.cycle_no,
        stats,
      };
    })
    .reverse();
}
