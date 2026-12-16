"""Cek kualitas telemetri mentah (canonical CSV v1) sebelum ekstraksi fitur.

Laporan per (sample_id, cycle_no):
  - jumlah titik tiap fase (BASELINE/SAMPLING/RECOVERY) -> siap ekstraksi atau belum
  - interval sampling (median) dan celah waktu terbesar
  - per kanal: titik negatif (tidak valid untuk input single-ended),
    titik saturasi (>= --v-max, default 4.95 V untuk GAIN_TWOTHIRDS rail 5V), dan spike (loncatan dari median lokal)
Tidak mengubah file input.
"""
import argparse
import sys

import numpy as np
import pandas as pd

CHANNELS = [f"s{i}" for i in range(1, 7)]
PHASES = ["BASELINE", "SAMPLING", "RECOVERY"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--telemetry", required=True)
    ap.add_argument("--v-max", type=float, default=4.95, help="ambang saturasi ADS1115 GAIN_TWOTHIRDS (rail 5V; pakai 4.09 untuk data lama GAIN_ONE)")
    ap.add_argument("--spike-v", type=float, default=0.3, help="selisih dari median lokal = spike")
    ap.add_argument("--gap-s", type=float, default=5.0, help="celah waktu yang dilaporkan")
    ap.add_argument("--min-points", type=int, default=5)
    ap.add_argument("--out", help="simpan laporan ke CSV (opsional)")
    a = ap.parse_args()

    df = pd.read_csv(a.telemetry)
    df["ts"] = pd.to_datetime(df["timestamp_iso"], utc=True, errors="coerce")
    for c in CHANNELS:
        df[c] = pd.to_numeric(df[c], errors="coerce")

    print(f"File: {a.telemetry}")
    print(f"Baris: {len(df)} | origin: {df['data_origin'].value_counts().to_dict()} | "
          f"duplikat message_id: {int(df['message_id'].duplicated().sum())} | "
          f"timestamp invalid: {int(df['ts'].isna().sum())}")
    for c in ["co2_ppm", "temp_c", "rh_pct"]:
        n = int(pd.to_numeric(df.get(c), errors="coerce").notna().sum()) if c in df else 0
        print(f"  {c}: {n} nilai terisi" + ("  -> jangan pakai --include-co2/--include-env" if n == 0 else ""))

    rows = []
    for (sample, cyc), g in df.sort_values("ts").groupby(["sample_id", "cycle_no"]):
        dt = g["ts"].diff().dt.total_seconds().dropna()
        r = {"sample_id": sample, "cycle_no": cyc, "label": g["label"].iloc[0],
             **{p: int((g["phase"] == p).sum()) for p in PHASES},
             "interval_median_s": round(float(dt.median()), 3) if len(dt) else np.nan,
             "max_gap_s": round(float(dt.max()), 1) if len(dt) else np.nan,
             "n_gap": int((dt > a.gap_s).sum())}
        for c in CHANNELS:
            x = g[c]
            med = x.rolling(9, center=True, min_periods=1).median()
            r[f"{c}_neg"] = int((x < 0).sum())
            r[f"{c}_sat"] = int((x >= a.v_max).sum())
            r[f"{c}_spike"] = int(((x - med).abs() > a.spike_v).sum())
            r[f"{c}_null"] = int(x.isna().sum())
        r["siap_ekstraksi"] = r["BASELINE"] >= a.min_points and r["SAMPLING"] >= a.min_points
        rows.append(r)
    rep = pd.DataFrame(rows)

    pd.set_option("display.width", 200)
    print("\nFase & waktu per siklus:")
    print(rep[["sample_id", "cycle_no", "label", *PHASES, "interval_median_s",
               "max_gap_s", "n_gap", "siap_ekstraksi"]].to_string(index=False))
    print("\nMasalah kanal (total semua siklus):")
    tot = pd.DataFrame({k: [int(rep[f"{c}_{k}"].sum()) for c in CHANNELS]
                        for k in ["neg", "sat", "spike", "null"]}, index=CHANNELS)
    print(tot.to_string())

    if not rep["siap_ekstraksi"].any():
        print("\n[BELUM SIAP] Tidak ada siklus dengan BASELINE dan SAMPLING. "
              "Fitur (peak/integral/Rs/R0) butuh fase SAMPLING.")
    n_lab = rep[rep["siap_ekstraksi"]].groupby("label")["sample_id"].nunique()
    if len(n_lab):
        print(f"\nSampel siap per label: {n_lab.to_dict()} "
              "(train.py butuh >=5 sample_id per kelas untuk split per sampel)")
    if a.out:
        rep.to_csv(a.out, index=False)
        print(f"Laporan -> {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())