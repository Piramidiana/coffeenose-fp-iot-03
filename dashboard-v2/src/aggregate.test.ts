import { describe, expect, it } from "vitest";
import { bucketMeasurements } from "./aggregate";
import type { Measurement } from "./types";

const BASE = Date.UTC(2026, 11, 11, 4, 0, 0);

function row(offsetSeconds: number, s1: number | null, phase: Measurement["phase"] = "SAMPLING"): Measurement {
  return {
    schema_version: "1.0",
    timestamp_iso: new Date(BASE + offsetSeconds * 1000).toISOString(),
    unit_id: "U1",
    sample_id: "s",
    label: null,
    cycle_no: 1,
    phase,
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
    message_id: `m-${offsetSeconds}`,
    adc_counts: null,
  };
}

describe("bucketMeasurements", () => {
  it("keeps every raw row when the interval is 0", () => {
    const buckets = bucketMeasurements([row(0, 1), row(1, 2), row(2, 3)], 0);
    expect(buckets).toHaveLength(3);
    expect(buckets[0].stats.s1.mean).toBe(3);
  });

  it("averages rows per minute, newest bucket first, ignoring missing values", () => {
    const buckets = bucketMeasurements(
      [row(70, 5), row(40, 3), row(10, 1), row(20, null)],
      60,
    );
    expect(buckets).toHaveLength(2);
    expect(buckets[0].startMs).toBe(BASE + 60_000);
    expect(buckets[0].stats.s1).toEqual({ mean: 5, min: 5, max: 5, count: 1 });
    expect(buckets[1].stats.s1).toEqual({ mean: 2, min: 1, max: 3, count: 2 });
    expect(buckets[1].rowCount).toBe(3);
  });

  it("uses 5 and 10 minute buckets and lists the phases in time order", () => {
    const rows = [row(0, 1, "BASELINE"), row(200, 3, "SAMPLING"), row(310, 7, "SAMPLING")];
    const five = bucketMeasurements(rows, 300);
    expect(five).toHaveLength(2);
    expect(five[1].phases).toEqual(["BASELINE", "SAMPLING"]);
    expect(bucketMeasurements(rows, 600)).toHaveLength(1);
  });

  it("returns null statistics for a channel without readings", () => {
    const buckets = bucketMeasurements([row(0, null)], 60);
    expect(buckets[0].stats.s1).toEqual({ mean: null, min: null, max: null, count: 0 });
  });
});
