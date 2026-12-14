import { useEffect, useState } from "react";
import type { Measurement } from "./types";

/** Warna garis untuk kartu terang (krem). */
export const CHANNEL_COLORS = ["#4c7656", "#b9772a", "#3f7396", "#a2503f", "#7d5fa0", "#4f7a74"];
/** Warna garis untuk kartu gelap (espresso). */
export const CHANNEL_COLORS_ON_DARK = ["#9bd08a", "#f2b95c", "#8ecae6", "#ee8f78", "#c9a7eb", "#8fd6c8"];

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

/**
 * Indeks kesegaran 0-100. Nilainya hanya diisi kalau model prediksi sudah terhubung;
 * sampai saat itu value = null dan yang tampil hanya skala kosong (tidak ada angka karangan).
 */
export function FreshnessGauge({ value }: { value: number | null }) {
  const pct = value === null ? null : Math.max(0, Math.min(100, value));
  return (
    <div
      className="gauge"
      role="img"
      aria-label={pct === null ? "Indeks kesegaran belum tersedia" : `Indeks kesegaran ${Math.round(pct)} dari 100`}
    >
      <div className="gauge-head">
        <span>Indeks kesegaran (skala 0–100)</span>
        <strong>{pct === null ? "–" : Math.round(pct)}</strong>
      </div>
      <div className="gauge-bar">
        <span className="zone zone-stale" />
        <span className="zone zone-aging" />
        <span className="zone zone-fresh" />
        {pct !== null && <i className="gauge-pin" style={{ left: `${pct}%` }} />}
      </div>
      <div className="gauge-zones">
        <span>Basi</span>
        <span>Agak lama</span>
        <span>Segar</span>
      </div>
    </div>
  );
}

/** Gambar cangkir kopi dan biji kopi (gambar sendiri, bukan ilustrasi pihak lain). */
export function CoffeeCup() {
  return (
    <svg className="cup" viewBox="0 0 220 200" aria-hidden="true">
      <ellipse cx="110" cy="168" rx="86" ry="16" fill="#8a5a3c" opacity=".35" />
      <ellipse cx="110" cy="160" rx="78" ry="14" fill="#f4e9d8" stroke="#c9ad86" strokeWidth="2" />
      <path d="M50 80 h120 v34 a60 56 0 0 1 -120 0 z" fill="#fbf3e4" stroke="#c9ad86" strokeWidth="3" />
      <path d="M170 92 h12 a20 20 0 0 1 0 40 h-18" fill="none" stroke="#c9ad86" strokeWidth="9" strokeLinecap="round" />
      <ellipse cx="110" cy="80" rx="60" ry="14" fill="#5b3321" stroke="#c9ad86" strokeWidth="3" />
      <ellipse cx="110" cy="80" rx="44" ry="8" fill="#7a4a2e" />
      <g fill="none" stroke="#f4e9d8" strokeWidth="5" strokeLinecap="round" opacity=".75">
        <path d="M88 58 c-10 -12 10 -18 0 -32" />
        <path d="M112 54 c-10 -12 10 -18 0 -32" />
        <path d="M136 58 c-10 -12 10 -18 0 -32" />
      </g>
      <g>
        <ellipse cx="28" cy="150" rx="14" ry="9" transform="rotate(-25 28 150)" fill="#3a2216" />
        <path d="M17 154 q11 -9 22 -8" stroke="#8a5a3c" strokeWidth="2" fill="none" />
        <ellipse cx="196" cy="156" rx="14" ry="9" transform="rotate(20 196 156)" fill="#3a2216" />
        <path d="M185 152 q11 8 22 8" stroke="#8a5a3c" strokeWidth="2" fill="none" />
      </g>
    </svg>
  );
}
