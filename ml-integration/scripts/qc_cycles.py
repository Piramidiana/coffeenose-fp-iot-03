"""Saring siklus yang layak dipakai ML. Pemakaian:
python ml-integration/scripts/qc_cycles.py --telemetry in.csv --out bersih.csv [--max-gap-s 3]
Siklus dibuang jika di BASELINE/SAMPLING ada: celah waktu > max-gap-s, baris bernilai 0 pada kanal,
atau fase kurang titik. --need-positive hanya untuk diagnosis (lihat catatan)."""
import argparse, sys
import pandas as pd

CH = ["s1", "s2", "s3", "s4", "s5", "s6"]

def main():
    a = argparse.ArgumentParser()
    a.add_argument("--telemetry", required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--max-gap-s", type=float, default=3.0)
    a.add_argument("--min-base", type=int, default=50)
    a.add_argument("--min-samp", type=int, default=50)
    a.add_argument("--need-positive", action="store_true")
    a = a.parse_args()

    d = pd.read_csv(a.telemetry, parse_dates=["timestamp_iso"]).sort_values("timestamp_iso")
    keep, rows = [], []
    for (sid, cyc), g in d.groupby(["sample_id", "cycle_no"], sort=False):
        b = g[g.phase == "BASELINE"]; s = g[g.phase == "SAMPLING"]
        bs = pd.concat([b, s])
        why = []
        if len(b) < a.min_base: why.append(f"BASELINE {len(b)} titik")
        if len(s) < a.min_samp: why.append(f"SAMPLING {len(s)} titik")
        if len(bs) > 1:
            gap = bs.timestamp_iso.diff().dt.total_seconds().max()
            if gap > a.max_gap_s: why.append(f"celah {gap:.1f} s")
            nz = int((bs[CH] == 0).sum().sum())
            if nz: why.append(f"{nz} nilai nol")
        if a.need_positive and len(b) >= 10 and len(s) >= 5:
            v0 = b.tail(10)[CH].median()
            pos = int(((s[CH].median() - v0) > 0).sum())
            if pos < 4: why.append(f"respons positif hanya {pos}/6 kanal")
        rows.append((sid, cyc, "; ".join(why) or "OK"))
        if not why: keep.append(g)
    for sid, cyc, w in rows:
        print(f"{sid} siklus {cyc}: {w}")
    out = pd.concat(keep) if keep else d.iloc[0:0]
    out.to_csv(a.out, index=False)
    print(f"lolos {len(keep)} dari {len(rows)} siklus -> {a.out}")
    return 0 if keep else 1

if __name__ == "__main__":
    sys.exit(main())