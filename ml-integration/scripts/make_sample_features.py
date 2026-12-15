"""Buat CSV fitur CONTOH (data_origin=SIMULATED) hanya untuk mengetes pipeline.

Angka di sini BUKAN pengukuran sensor. Jangan dipakai untuk laporan.
"""
import argparse
import numpy as np
import pandas as pd

CLASSES = ["FRESH", "AGING", "STALE"]
CHANNELS = [f"s{i}" for i in range(1, 7)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="sample/features_SIMULATED.csv")
    ap.add_argument("--samples-per-class", type=int, default=4)
    ap.add_argument("--cycles", type=int, default=10)
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    rows = []
    for ci, label in enumerate(CLASSES):
        for s in range(a.samples_per_class):
            sample_offset = rng.normal(0, 0.05, size=len(CHANNELS))  # variasi antar sampel
            for cyc in range(1, a.cycles + 1):
                row = {"sample_id": f"SIM-{label[:2]}-{s+1}", "unit_id": "U1",
                       "cycle_no": cyc, "label": label, "data_origin": "SIMULATED"}
                for k, ch in enumerate(CHANNELS):
                    peak = 0.4 + 0.15 * ci * (1 + 0.3 * k) + sample_offset[k] + rng.normal(0, 0.04)
                    row[f"{ch}_peak"] = round(peak, 4)
                    row[f"{ch}_integral"] = round(peak * 55 + rng.normal(0, 2.0), 4)
                rows.append(row)
    df = pd.DataFrame(rows)
    df.to_csv(a.out, index=False)
    print(f"Tulis {len(df)} baris SIMULATED -> {a.out}")


if __name__ == "__main__":
    main()
