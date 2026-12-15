"""Hasilkan prediksi dari CSV fitur memakai model terlatih.

Output terpisah dari telemetri mentah (tidak menimpa apa pun), dengan provenance
model_name/model_version. Tidak ada confidence (arti confidence belum disepakati).
"""
import argparse
import sys
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="artifacts/model.joblib")
    ap.add_argument("--features", required=True)
    ap.add_argument("--out", default="artifacts/predictions.csv")
    a = ap.parse_args()

    bundle = joblib.load(a.model)
    pipe, meta = bundle["pipeline"], bundle["meta"]
    df = pd.read_csv(a.features)
    order = meta["feature_order"]
    miss = [c for c in order if c not in df.columns]
    if miss:
        sys.exit(f"Fitur hilang dari input: {miss}")
    X = df[order].apply(pd.to_numeric, errors="coerce")
    if not np.isfinite(X.to_numpy()).all():
        sys.exit("Ada fitur kosong/non-finite; prediksi dibatalkan (tidak diisi nol).")
    pred = pipe.predict(X.to_numpy(float))

    out = pd.DataFrame({
        "prediction_timestamp_iso": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "unit_id": df["unit_id"], "sample_id": df["sample_id"], "cycle_no": df.get("cycle_no"),
        "predicted_label": pred,
        "model_name": meta["model_name"], "model_version": meta["model_version"],
        "input_data_origin": df["data_origin"],
    })
    out.to_csv(a.out, index=False)
    print(f"{len(out)} prediksi -> {a.out}")
    print(out["predicted_label"].value_counts().to_string())


if __name__ == "__main__":
    main()