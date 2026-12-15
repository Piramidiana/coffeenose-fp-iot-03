"""Latih + evaluasi pipeline StandardScaler -> PCA -> SVM (3 kelas).

Aturan (sesuai AGENTS.md repo):
- Data SIMULATED ditolak kecuali --allow-simulated; hasilnya diberi tanda SIMULATED.
- Nilai kosong (null) TIDAK diisi nol; baris tersebut ditolak.
- Evaluasi memakai nested cross-validation dan split per sample_id
  (siklus dari sampel yang sama tidak boleh ada di train DAN test).
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.metrics import accuracy_score, confusion_matrix, classification_report
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

CLASSES = ["FRESH", "AGING", "STALE"]          # urutan kelas tetap (kontrak)
META = ["sample_id", "unit_id", "cycle_no", "label", "data_origin"]


def load_features(path, allow_sim, drop_null):
    df = pd.read_csv(path)
    missing = [c for c in META if c not in df.columns]
    if missing:
        sys.exit(f"Kolom meta hilang: {missing}")
    feats = [c for c in df.columns if c not in META]
    if not feats:
        sys.exit("Tidak ada kolom fitur.")
    bad = sorted(set(df["label"].dropna()) - set(CLASSES))
    if bad or df["label"].isna().any():
        sys.exit(f"Label harus salah satu {CLASSES}; ditemukan label tak valid/kosong: {bad}")
    origins = set(df["data_origin"])
    if "SIMULATED" in origins and not allow_sim:
        sys.exit("Ada data SIMULATED. Pakai --allow-simulated hanya untuk tes kode.")
    if origins - {"DEVICE", "SIMULATED"}:
        sys.exit(f"data_origin tak dikenal: {origins}")
    if "SIMULATED" in origins and "DEVICE" in origins:
        sys.exit("Jangan campur DEVICE dan SIMULATED dalam satu pelatihan.")
    df[feats] = df[feats].apply(pd.to_numeric, errors="coerce")
    bad_rows = ~np.isfinite(df[feats]).all(axis=1)
    if bad_rows.any():
        if not drop_null:
            sys.exit(f"{int(bad_rows.sum())} baris punya fitur kosong/non-finite. "
                     "Perbaiki di sumber atau pakai --drop-null-rows (dilaporkan).")
        print(f"[PERINGATAN] membuang {int(bad_rows.sum())} baris fitur kosong")
        df = df[~bad_rows].reset_index(drop=True)
    return df, feats, ("SIMULATED" if "SIMULATED" in origins else "DEVICE")


def make_search(n_features, n_train, seed):
    max_pc = max(2, min(n_features, n_train - 1, 8))
    grid = {"pca__n_components": sorted({2, min(3, max_pc), min(4, max_pc), max_pc}),
            "svm__C": [0.1, 1, 10, 100], "svm__gamma": ["scale", 0.01, 0.1]}
    pipe = Pipeline([("scaler", StandardScaler()), ("pca", PCA(random_state=seed)),
                     ("svm", SVC(kernel="rbf", class_weight="balanced", random_state=seed))])
    return pipe, grid


def splitter(y, groups, folds, seed):
    per_class = pd.Series(groups).groupby(pd.Series(y)).nunique()
    if (per_class >= folds).all():
        return StratifiedGroupKFold(n_splits=folds, shuffle=True, random_state=seed), True
    print(f"[PERINGATAN] sampel per kelas ({per_class.to_dict()}) < {folds}; "
          "fallback StratifiedKFold per siklus -> akurasi bisa terlalu optimis. "
          "Tulis keterbatasan ini di laporan.")
    return StratifiedKFold(n_splits=folds, shuffle=True, random_state=seed), False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--features", required=True)
    ap.add_argument("--out-dir", default="artifacts")
    ap.add_argument("--model-version", default="0.1.0")
    ap.add_argument("--folds", type=int, default=5)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--allow-simulated", action="store_true")
    ap.add_argument("--drop-null-rows", action="store_true")
    a = ap.parse_args()

    df, feats, origin = load_features(a.features, a.allow_simulated, a.drop_null_rows)
    X, y, groups = df[feats].to_numpy(float), df["label"].to_numpy(), df["sample_id"].to_numpy()
    cv_outer, grouped = splitter(y, groups, a.folds, a.seed)

    y_true, y_pred = [], []
    for tr, te in cv_outer.split(X, y, groups if grouped else None):
        pipe, grid = make_search(len(feats), len(tr), a.seed)
        inner, _ = splitter(y[tr], groups[tr], 3, a.seed)
        gs = GridSearchCV(pipe, grid, cv=list(inner.split(X[tr], y[tr], groups[tr] if _ else None)),
                          scoring="accuracy", n_jobs=-1)
        gs.fit(X[tr], y[tr])
        y_pred += list(gs.predict(X[te])); y_true += list(y[te])

    acc = accuracy_score(y_true, y_pred)
    cm = confusion_matrix(y_true, y_pred, labels=CLASSES)
    report = classification_report(y_true, y_pred, labels=CLASSES, output_dict=True, zero_division=0)

    pipe, grid = make_search(len(feats), len(X), a.seed)
    cv_final, g = splitter(y, groups, 3, a.seed)
    final = GridSearchCV(pipe, grid, cv=list(cv_final.split(X, y, groups if g else None)),
                         scoring="accuracy", n_jobs=-1).fit(X, y)

    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    name = "coffeenose-pca-svm" + ("-SIMULATED" if origin == "SIMULATED" else "")
    meta = {
        "model_name": name, "model_version": a.model_version, "data_origin": origin,
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "class_order": CLASSES, "feature_order": feats,
        "best_params": {k: (v if not isinstance(v, np.generic) else v.item())
                        for k, v in final.best_params_.items()},
        "n_rows": int(len(df)), "n_samples": int(df["sample_id"].nunique()),
        "rows_per_class": df["label"].value_counts().to_dict(),
        "evaluation": {"method": "nested CV, " + ("StratifiedGroupKFold per sample_id" if grouped
                                                    else "StratifiedKFold per siklus (OPTIMIS)"),
                       "folds": a.folds, "accuracy": round(float(acc), 4)},
        "sklearn_note": "Muat dengan versi scikit-learn yang sama (lihat requirements).",
    }
    joblib.dump({"pipeline": final.best_estimator_, "meta": meta}, out / "model.joblib")
    (out / "model_meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False))
    (out / "metrics.json").write_text(json.dumps({"origin": origin, "accuracy": acc,
                                                  "report": report}, indent=2))
    pd.DataFrame(cm, index=[f"true_{c}" for c in CLASSES],
                 columns=[f"pred_{c}" for c in CLASSES]).to_csv(out / "confusion_matrix.csv")

    print(f"\nData: {origin} | baris {len(df)} | sampel {meta['n_samples']} | fitur {len(feats)}")
    print(f"Evaluasi: {meta['evaluation']['method']}")
    print(f"Akurasi (nested CV): {acc:.3f}")
    print("Confusion matrix (baris=asli, kolom=prediksi):")
    print(pd.DataFrame(cm, index=CLASSES, columns=CLASSES))
    if origin == "SIMULATED":
        print("\n*** DATA SIMULASI: angka ini hanya tes kode, JANGAN masuk laporan. ***")
    print(f"Artefak -> {out}/")


if __name__ == "__main__":
    main()