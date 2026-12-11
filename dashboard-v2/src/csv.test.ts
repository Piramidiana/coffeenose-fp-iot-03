import { describe, expect, it } from "vitest";
import { CSV_COLUMNS, measurementsToCsv } from "./csv";
import type { Measurement } from "./types";

const record: Measurement = {
  schema_version: "1.0",
  timestamp_iso: "2026-12-10T05:00:00Z",
  unit_id: "U1",
  sample_id: "sample,one",
  label: null,
  cycle_no: 2,
  phase: "SAMPLING",
  s1: 0.42,
  s2: null,
  s3: null,
  s4: null,
  s5: null,
  s6: null,
  co2_ppm: null,
  temp_c: null,
  rh_pct: null,
  data_origin: "DEVICE",
  message_id: "message-1",
  adc_counts: { s1: 123, s2: null, s3: null, s4: null, s5: null, s6: null },
};

describe("measurement CSV export", () => {
  it("uses the canonical v1 header order and preserves contract fields", () => {
    const lines = measurementsToCsv([record]).trimEnd().split("\r\n");

    expect(lines[0]).toBe(CSV_COLUMNS.join(","));
    expect(lines[0]).toBe(
      "timestamp_iso,unit_id,sample_id,label,cycle_no,phase,s1,s2,s3,s4,s5,s6,co2_ppm,temp_c,rh_pct,data_origin,message_id,adc_counts",
    );
    expect(lines[1]).toContain('"sample,one"');
    expect(lines[1]).toContain("DEVICE");
    expect(lines[1]).toContain("message-1");
    expect(lines[1]).toContain('"{""s1"":123');
    expect(lines[1]).toMatch(/,"sample,one",,2,SAMPLING,0\.42,/);
  });

  it("exports only the records passed from the selected history", () => {
    const simulated = { ...record, data_origin: "SIMULATED" as const, message_id: "sim-1" };
    const csv = measurementsToCsv([record, simulated]);

    expect(csv).toContain("message-1");
    expect(csv).toContain("sim-1");
    expect(measurementsToCsv([record])).not.toContain("sim-1");
  });
});
