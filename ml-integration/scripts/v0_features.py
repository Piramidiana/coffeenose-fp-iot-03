"""Fitur kontrol: hanya baseline V0 (median 10 detik terakhir BASELINE) per kanal.
Pemakaian: python v0_features.py --telemetry bersih.csv --out v0.csv"""
import argparse
import pandas as pd

CH = ["s1", "s2", "s3", "s4", "s5", "s6"]
a = argparse.ArgumentParser()
a.add_argument("--telemetry", required=True)
a.add_argument("--out", required=True)
a = a.parse_args()

d = pd.read_csv(a.telemetry)
d["t"] = pd.to_datetime(d["timestamp_iso"], format="mixed")
d = d.sort_values("t")
rows = []
for (sid, cyc), g in d.groupby(["sample_id", "cycle_no"]):
    b = g[g.phase == "BASELINE"]
    if len(b) < 10 or (g.phase == "SAMPLING").sum() < 5:
        continue
    v = b.tail(10)[CH].median()
    rows.append(dict(sample_id=sid, unit_id=g.unit_id.iloc[0], cycle_no=cyc,
                     label=g.label.iloc[0], data_origin=g.data_origin.iloc[0],
                     **{f"{c}_v0": v[c] for c in CH}))
out = pd.DataFrame(rows)
out.to_csv(a.out, index=False)
print(len(out), "siklus ->", a.out, out.label.value_counts().to_dict())