export const CHANNELS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

export type Channel = (typeof CHANNELS)[number];
export type Phase = "IDLE" | "BASELINE" | "SAMPLING" | "RECOVERY" | "ERROR";
export type DataOrigin = "DEVICE" | "SIMULATED";

export interface Measurement {
  schema_version: "1.0";
  timestamp_iso: string;
  unit_id: string;
  sample_id: string;
  label: string | null;
  cycle_no: number;
  phase: Phase;
  s1: number | null;
  s2: number | null;
  s3: number | null;
  s4: number | null;
  s5: number | null;
  s6: number | null;
  co2_ppm: number | null;
  temp_c: number | null;
  rh_pct: number | null;
  data_origin: DataOrigin;
  message_id: string;
  adc_counts: Record<Channel, number | null> | null;
}
