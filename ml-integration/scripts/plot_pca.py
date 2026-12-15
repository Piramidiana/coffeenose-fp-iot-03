"""Plot PCA 2D dari CSV fitur (untuk melihat apakah kelas terpisah).

Memakai scaler+PCA dari model terlatih jika --model diberikan,
jika tidak, fit StandardScaler+PCA langsung di data ini (eksplorasi saja).
"""
import argparse

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

META = ["sample_id", "unit_id", "cycle_no", "label", "data_origin"]
COLORS = {"FRESH": "#2a9d8f", "AGING": "#e9c46a", "STALE": "#8d5524"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--features", required=True)
    ap.add_argument("--model", help="artifacts/model.joblib (opsional)")
    ap.add_argument("--out", default="artifacts/pca_scatter.png")
    a = ap.parse_args()

    df = pd.read_csv(a.features)
    if a.model:
        bundle = joblib.load(a.model)
        feats = bundle["meta"]["feature_order"]
        pipe = bundle["pipeline"]
        Z = pipe[:-1].transform(df[feats].to_numpy(float))[:, :2]   # scaler -> pca
        pca = pipe.named_steps["pca"]
        title_src = bundle["meta"]["model_name"]
    else:
        feats = [c for c in df.columns if c not in META]
        pipe = Pipeline([("scaler", StandardScaler()), ("pca", PCA(n_components=2))])
        Z = pipe.fit_transform(df[feats].to_numpy(float))
        pca = pipe.named_steps["pca"]
        title_src = "fit di data ini"
    ev = pca.explained_variance_ratio_

    fig, ax = plt.subplots(figsize=(7, 5.5))
    for lab, g in df.groupby("label"):
        idx = g.index
        ax.scatter(Z[idx, 0], Z[idx, 1], s=22, alpha=0.8, label=lab, c=COLORS.get(lab, "gray"))
    ax.set_xlabel(f"PC1 ({ev[0]:.1%})")
    ax.set_ylabel(f"PC2 ({ev[1]:.1%})")
    origin = ",".join(sorted(df["data_origin"].unique()))
    ax.set_title(f"PCA fitur E-Nose — {origin} ({title_src})")
    ax.legend(title="label")
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(a.out, dpi=150)
    print(f"Plot -> {a.out}")


if __name__ == "__main__":
    main()