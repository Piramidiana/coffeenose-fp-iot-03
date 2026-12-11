import { useEffect, useState } from "react";
import type { Measurement } from "./types";

export const CHANNEL_COLORS = ["#4c7656", "#cb8f47", "#537f9f", "#a75f4f", "#8872a5", "#6c8581"];

export const PHASE_TEXT: Record<Measurement["phase"], string> = {
  IDLE: "Tidak ada siklus aktif",
  BASELINE: "Baseline",
  SAMPLING: "Sampling",
  RECOVERY: "Recovery",
  ERROR: "Perangkat error",
};

export function clock(ms: number, withSeconds: boolean): string {
  return new Date(ms).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
  });
}

export function volts(value: number | null): string {
  return value === null ? "—" : value.toFixed(3);
}

export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

export function Sparkline({ values, color }: { values: (number | null)[]; color: string }) {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length < 2) return <svg className="spark" viewBox="0 0 160 40" aria-hidden="true" />;
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const span = max - min || 1;
  const step = 160 / (values.length - 1);
  const points = values
    .map((value, index) =>
      value === null ? null : `${(index * step).toFixed(1)},${(36 - ((value - min) / span) * 32).toFixed(1)}`,
    )
    .filter((point): point is string => point !== null)
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 160 40" aria-hidden="true" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
