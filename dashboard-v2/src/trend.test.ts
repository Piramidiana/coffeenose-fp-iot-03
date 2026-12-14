import { describe, expect, it } from "vitest";
import { channelTrend } from "./trend";
import type { Measurement } from "./types";

const NOW = Date.parse("2026-12-14T08:00:00Z");

function row(secondsAgo: number, s1: number | null): Measurement {
  return {
    schema_version: "1.0",
    timestamp_iso: new Date(NOW - secondsAgo * 1000).toISOString(),
    unit_id: "U1",
    sample_id: "x",
    label: null,
    cycle_no: 1,
    phase: "SAMPLING",
    s1,
    s2: null,
    s3: null,
    s4: null,
    s5: null,
    s6: null,
    co2_ppm: null,
    temp_c: null,
    rh_pct: null,
    data_origin: "DEVICE",
    message_id: `m-${secondsAgo}`,
    adc_counts: null,
  };
}

function series(recent: number, before: number): Measurement[] {
  const rows: Measurement[] = [];
  for (let i = 0; i < 30; i += 1) rows.push(row(i * 2, recent));
  for (let i = 0; i < 30; i += 1) rows.push(row(62 + i * 2, before));
  return rows;
}

describe("channelTrend", () => {
  it("returns null when there is not enough data", () => {
    expect(channelTrend([row(1, 1), row(2, 1)], "s1", NOW)).toBeNull();
    expect(channelTrend([], "s1", NOW)).toBeNull();
  });

  it("detects rising, falling and steady voltage", () => {
    expect(channelTrend(series(1.2, 1.0), "s1", NOW)).toBe("naik");
    expect(channelTrend(series(0.8, 1.0), "s1", NOW)).toBe("turun");
    expect(channelTrend(series(1.0, 1.0), "s1", NOW)).toBe("stabil");
  });

  it("ignores null readings", () => {
    const rows = series(1.0, 1.0).map((item, index) => (index % 2 === 0 ? { ...item, s1: null } : item));
    expect(channelTrend(rows, "s1", NOW)).toBe("stabil");
  });
});
