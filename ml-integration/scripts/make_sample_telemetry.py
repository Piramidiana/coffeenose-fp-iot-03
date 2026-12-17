"""Buat telemetri mentah CONTOH (canonical CSV v1, data_origin=SIMULATED).

Tujuan: mengetes pipeline ekstraksi fitur -> PCA+SVM sebelum data alat multi-fase tersedia.
Angka di sini BUKAN pengukuran sensor. Jangan dipakai untuk laporan.

Disesuaikan dengan capture DEVICE pertama (data/u1-device-test-20261214.csv):
  - baseline tiap kanal = median capture U1 (fase BASELINE)
  - interval ~1,13 s (I2C 10 kHz), kadang ada celah waktu beberapa detik
  - noise kecil (~0,002 V) + spike sesekali (termasuk nilai negatif)
  - s2 dekat batas GAIN_ONE (4,096 V) -> respon besar bisa saturasi
  - co2_ppm/temp_c/rh_pct kosong (MH-Z19/BME280 belum terpasang); bisa diaktifkan
  - adc_counts = "null", message_id = U1-<epoch ms>-<n>

Bentuk sinyal per siklus (brief):
  BASELINE : purging udara bersih -> V0
  SAMPLING : V0 + A*(1 - exp(-t/tau))
  RECOVERY : turun eksponensial ke V0

Kanal (VERIFIED FROM DESIGN): s1 MQ-135, s2 MQ-3, s3 MQ-2, s4 MQ-7, s5 MQ-4, s6 MQ-8
"""
import argparse
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

CSV_HEADER = ["timestamp_iso", "unit_id", "sample_id", "label", "cycle_no", "phase",
              "s1", "s2", "s3", "s4", "s5", "s6", "co2_ppm", "temp_c", "rh_pct",
              "data_origin", "message_id", "adc_counts"]
CLASSES = ["FRESH", "AGING", "STALE"]
CHANNELS = [f"s{i}" for i in range(1, 7)]
V_MAX = 4.0959                                      # batas GAIN_ONE ADS1115

# Median BASELINE dari capture DEVICE U1 2026-12-14
BASE_V0 = [0.61, 3.76, 0.81, 0.76, 0.28, 1.38]
# Amplitudo respon (Volt) per kelas — ASUMSI simulasi, bukan hasil ukur:
# VOC/etanol turun seiring staling; MQ-135 (s1) sedikit naik (senyawa apak/oksidasi).
AMP = {
    "FRESH": [0.40, 0.32, 0.60, 0.30, 0.25, 0.30],
    "AGING": [0.45, 0.22, 0.42, 0.22, 0.18, 0.22],
    "STALE": [0.52, 0.12, 0.25, 0.15, 0.12, 0.14],
}
CO2_PEAK = {"FRESH": 2600.0, "AGING": 1500.0, "STALE": 750.0}
TAU_RISE = [12, 9, 10, 15, 14, 13]
TAU_FALL = [10, 8, 9, 12, 12, 11]


def ts_iso(t):
    return t.isoformat(timespec="microseconds").replace("+00:00", "Z")


def simulate_cycle(rng, label, sample_gain, sample_v0, t0, msg_no, sample_id, cycle_no, a, rows):
    temp = 27.0 + rng.normal(0, 1.5)
    rh = 65.0 + rng.normal(0, 6.0)
    v0 = sample_v0 + rng.normal(0, 0.01, 6)                  # pergeseran baseline antar siklus
    drift = rng.normal(0, 0.0004, 6)                          # V per detik, drift pelan
    amp = np.array(AMP[label]) * sample_gain * rng.normal(1, 0.05, 6)
    co2_base = 450 + rng.normal(0, 15)
    co2_amp = CO2_PEAK[label] * sample_gain[0] * rng.normal(1, 0.06)

    t, el = t0, 0.0
    phases = [("BASELINE", a.baseline_s), ("SAMPLING", a.sampling_s), ("RECOVERY", a.recovery_s)]
    resp_end, co2_end = np.zeros(6), co2_base
    for phase, dur in phases:
        tp = 0.0
        while tp < dur:
            if phase == "BASELINE":
                resp, co2 = np.zeros(6), co2_base
            elif phase == "SAMPLING":
                resp = amp * (1 - np.exp(-tp / np.array(TAU_RISE)))
                co2 = co2_base + co2_amp * (1 - np.exp(-tp / 20))
                resp_end, co2_end = resp, co2
            else:
                resp = resp_end * np.exp(-tp / np.array(TAU_FALL))
                co2 = co2_base + (co2_end - co2_base) * np.exp(-tp / 15)
            v = v0 + drift * el + resp + rng.normal(0, a.noise_v, 6)
            spike = rng.random(6) < a.spike_prob                       # glitch I2C/kabel
            v[spike] = rng.uniform(-2.0, V_MAX, spike.sum())
            v = np.minimum(v, V_MAX)                                  # saturasi ADC
            msg_no += 1
            epoch_ms = int(t.timestamp() * 1000)
            rows.append({
                "timestamp_iso": ts_iso(t), "unit_id": a.unit_id, "sample_id": sample_id,
                "label": label if a.with_label else "", "cycle_no": cycle_no, "phase": phase,
                **{ch: round(float(v[i]), 4) for i, ch in enumerate(CHANNELS)},
                "co2_ppm": round(float(co2 + rng.normal(0, 10)), 1) if a.with_co2 else "",
                "temp_c": round(float(temp + rng.normal(0, 0.05)), 2) if a.with_env else "",
                "rh_pct": round(float(rh + rng.normal(0, 0.2)), 2) if a.with_env else "",
                "data_origin": "SIMULATED",
                "message_id": f"{a.unit_id}-{epoch_ms}-{msg_no}",
                "adc_counts": "null",
            })
            step = a.interval_s + rng.normal(0, 0.004)
            if rng.random() < a.gap_prob:                             # celah kirim
                step += rng.uniform(3, 10)
            t += timedelta(seconds=step)
            tp += step
            el += step
    return t + timedelta(seconds=a.idle_gap_s), msg_no


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="sample/telemetry_SIMULATED.csv")
    ap.add_argument("--unit-id", default="U1")
    ap.add_argument("--samples-per-class", type=int, default=6)
    ap.add_argument("--cycles", type=int, default=10)
    ap.add_argument("--baseline-s", type=float, default=30)
    ap.add_argument("--sampling-s", type=float, default=60)
    ap.add_argument("--recovery-s", type=float, default=30)
    ap.add_argument("--interval-s", type=float, default=1.13)
    ap.add_argument("--idle-gap-s", type=float, default=10)
    ap.add_argument("--noise-v", type=float, default=0.002)
    ap.add_argument("--spike-prob", type=float, default=0.01)
    ap.add_argument("--gap-prob", type=float, default=0.02)
    ap.add_argument("--with-co2", action="store_true", help="isi co2_ppm (MH-Z19 belum terpasang)")
    ap.add_argument("--with-env", action="store_true", help="isi temp_c/rh_pct (BME280 belum terpasang)")
    ap.add_argument("--no-label", dest="with_label", action="store_false",
                    help="kosongkan label (untuk tes data inferensi)")
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()

    rng = np.random.default_rng(a.seed)
    rows, msg_no = [], 0
    t = datetime(2026, 12, 15, 1, 0, 0, tzinfo=timezone.utc)
    for label in CLASSES:
        for s in range(a.samples_per_class):
            sample_id = f"SIM-{label}-{a.unit_id}-{s + 1:02d}"
            sample_gain = rng.normal(1.0, 0.08, 6)                    # variasi antar kantong kopi
            sample_v0 = np.array(BASE_V0) + rng.normal(0, 0.02, 6)
            sample_v0[1] = min(sample_v0[1], 3.78)
            for cyc in range(1, a.cycles + 1):
                t, msg_no = simulate_cycle(rng, label, sample_gain, sample_v0, t, msg_no,
                                           sample_id, cyc, a, rows)
    df = pd.DataFrame(rows, columns=CSV_HEADER)
    df.to_csv(a.out, index=False)
    print(f"Tulis {len(df)} baris telemetri SIMULATED "
          f"({df['sample_id'].nunique()} sampel x {a.cycles} siklus) -> {a.out}")


if __name__ == "__main__":
    main()