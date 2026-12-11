import { describe, expect, it } from "vitest";
import { computeCycleProgress, formatCountdown } from "./phases";
import type { Measurement } from "./types";

const NOW = Date.UTC(2026, 11, 11, 5, 0, 0);

function row(secondsAgo: number, phase: Measurement["phase"], cycleNo = 1): Measurement {
  return {
    schema_version: "1.0",
    timestamp_iso: new Date(NOW - secondsAgo * 1000).toISOString(),
    unit_id: "U1",
    sample_id: "S-1",
    label: null,
    cycle_no: cycleNo,
    phase,
    s1: 1,
    s2: null,
    s3: null,
    s4: null,
    s5: null,
    s6: null,
    co2_ppm: null,
    temp_c: null,
    rh_pct: null,
    data_origin: "DEVICE",
    message_id: `m-${secondsAgo}-${phase}`,
    adc_counts: null,
  };
}

describe("computeCycleProgress", () => {
  it("has no progress without data", () => {
    const progress = computeCycleProgress([], NOW);
    expect(progress.active).toBe(false);
    expect(progress.reason).toBe("no-data");
  });

  it("reports the running phase, remaining time and finish estimate", () => {
    // 60 s of BASELINE, then 20 s of SAMPLING so far; newest first.
    const rows = [row(0, "SAMPLING"), row(10, "SAMPLING"), row(20, "SAMPLING"), row(25, "BASELINE"), row(80, "BASELINE")];
    const progress = computeCycleProgress(rows, NOW);
    expect(progress.active).toBe(true);
    expect(progress.currentIndex).toBe(1);
    expect(progress.steps.map((step) => step.state)).toEqual(["done", "running", "waiting"]);
    expect(progress.remainingSec).toBe(40);
    expect(progress.finishAtMs).toBe(NOW + (40 + 90) * 1000);
    expect(progress.startedAtMs).toBe(NOW - 80_000);
  });

  it("marks the device offline when the newest data is older than a minute", () => {
    const progress = computeCycleProgress([row(120, "SAMPLING")], NOW);
    expect(progress.active).toBe(false);
    expect(progress.reason).toBe("offline");
  });

  it("is inactive while idle or in error", () => {
    expect(computeCycleProgress([row(1, "IDLE")], NOW).reason).toBe("idle");
    expect(computeCycleProgress([row(1, "ERROR")], NOW).reason).toBe("error");
  });
});

describe("formatCountdown", () => {
  it("formats seconds as mm:ss", () => {
    expect(formatCountdown(107.2)).toBe("01:48");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-5)).toBe("00:00");
  });
});
