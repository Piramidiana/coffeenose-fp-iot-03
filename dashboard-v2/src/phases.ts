import type { Measurement } from "./types";

export const ONLINE_WINDOW_MS = 60_000;

export const PHASE_PLAN = [
  { phase: "BASELINE", seconds: 60, title: "Baseline", desc: "Sensor membaca udara bersih sampai stabil." },
  { phase: "SAMPLING", seconds: 60, title: "Pengambilan uap", desc: "Sensor membaca gas dari ruang sampel." },
  { phase: "RECOVERY", seconds: 90, title: "Pembersihan", desc: "Ruang sensor dibersihkan sampai kembali ke baseline." },
] as const;

export type StepState = "done" | "running" | "waiting";
export type InactiveReason = "no-data" | "offline" | "idle" | "error";

export interface StepView {
  title: string;
  desc: string;
  plannedSec: number;
  state: StepState;
  elapsedSec: number;
}

export interface CycleProgress {
  active: boolean;
  reason: InactiveReason | null;
  cycleNo: number | null;
  sampleId: string | null;
  startedAtMs: number | null;
  currentIndex: number;
  remainingSec: number;
  finishAtMs: number | null;
  steps: StepView[];
}

function emptySteps(): StepView[] {
  return PHASE_PLAN.map((step) => ({
    title: step.title,
    desc: step.desc,
    plannedSec: step.seconds,
    state: "waiting" as const,
    elapsedSec: 0,
  }));
}

function inactive(reason: InactiveReason, latest?: Measurement): CycleProgress {
  return {
    active: false,
    reason,
    cycleNo: latest?.cycle_no ?? null,
    sampleId: latest?.sample_id ?? null,
    startedAtMs: null,
    currentIndex: -1,
    remainingSec: 0,
    finishAtMs: null,
    steps: emptySteps(),
  };
}

/**
 * Works out where the device is in its 3-phase cycle from the telemetry itself.
 * rows must be newest first. Display only: it never controls the device.
 */
export function computeCycleProgress(rows: Measurement[], nowMs: number): CycleProgress {
  const latest = rows[0];
  if (!latest) return inactive("no-data");

  const latestTime = Date.parse(latest.timestamp_iso);
  if (Number.isNaN(latestTime) || nowMs - latestTime > ONLINE_WINDOW_MS) {
    return inactive("offline", latest);
  }
  if (latest.phase === "ERROR") return inactive("error", latest);
  const index = PHASE_PLAN.findIndex((step) => step.phase === latest.phase);
  if (index === -1) return inactive("idle", latest);

  let cycleStart = latestTime;
  let phaseStart = latestTime;
  let inSamePhase = true;
  for (const row of rows) {
    if (row.unit_id !== latest.unit_id || row.cycle_no !== latest.cycle_no) break;
    const time = Date.parse(row.timestamp_iso);
    if (Number.isNaN(time)) continue;
    cycleStart = Math.min(cycleStart, time);
    if (inSamePhase && row.phase === latest.phase) phaseStart = Math.min(phaseStart, time);
    else inSamePhase = false;
  }

  const planned = PHASE_PLAN[index].seconds;
  const elapsed = Math.min(planned, Math.max(0, (nowMs - phaseStart) / 1000));
  const remaining = Math.max(0, planned - elapsed);
  const later = PHASE_PLAN.slice(index + 1).reduce((total, step) => total + step.seconds, 0);

  const steps = PHASE_PLAN.map((step, position): StepView => ({
    title: step.title,
    desc: step.desc,
    plannedSec: step.seconds,
    state: position < index ? "done" : position === index ? "running" : "waiting",
    elapsedSec: position < index ? step.seconds : position === index ? elapsed : 0,
  }));

  return {
    active: true,
    reason: null,
    cycleNo: latest.cycle_no,
    sampleId: latest.sample_id,
    startedAtMs: cycleStart,
    currentIndex: index,
    remainingSec: remaining,
    finishAtMs: nowMs + (remaining + later) * 1000,
    steps,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
