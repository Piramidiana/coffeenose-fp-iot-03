"""Ekstraksi fitur: canonical CSV v1 (telemetri mentah) -> CSV fitur (1 baris = 1 siklus).

Output dipakai langsung oleh train.py / predict.py (lihat 'prediction contract.md').
Raw telemetry tidak diubah; fitur ditulis ke file terpisah.

Langkah per (unit_id, sample_id, cycle_no):
  1. Urutkan per timestamp_iso, buang duplikat message_id.
  1b. Pembersihan (hanya di salinan, file mentah tidak diubah) -- dari temuan capture
      DEVICE 2026-12-14: nilai negatif -> NaN (tidak valid untuk input single-ended),
      spike (|V - median lokal| > --spike-v) -> NaN. Titik saturasi (>= --v-max) dihitung
      dan dilaporkan karena peak kanal itu jadi terpotong.
  2. Filter Moving Average (causal, jendela --ma-window titik) per kanal.
  3. Baseline V0 = median N detik terakhir fase BASELINE (udara bersih).
  4. Fase SAMPLING:
       sN_peak     = max(V - V0)                      [Volt]
       sN_integral = luas (V - V0) terhadap waktu      [V·detik, trapesium]
       sN_rsr0     = min(Rs/R0)                       [tanpa satuan]
     dengan Rs = RL*(Vc - V)/V  ->  Rs/R0 = ((Vc-V)/V) / ((Vc-V0)/V0)  (RL saling hilang).
  5. Opsional: co2_peak_delta, co2_integral (MH-Z19), temp_mean, rh_mean (BME280).

Nilai null tidak diisi nol. Siklus yang datanya kurang dilewati dan dilaporkan.
"""
import argparse
import sys

import numpy as np
import pandas as pd

CHANNELS = [f"s{i}" for i in range(1, 7)]
META = ["sample_id", "unit_id", "cycle_no", "label", "data_origin"]


def moving_average(x: pd.Series, window: int) -> pd.Series:
    return x.rolling(window, min_periods=1).mean()


def clean_channel(x: pd.Series, a) -> tuple[pd.Series, int, int]:
    """Negatif dan spike -> NaN. Return (seri bersih, n_negatif, n_spike)."""
    x = x.astype(float)
    neg = x < 0
    x = x.mask(neg)
    med = x.rolling(a.spike_window, center=True, min_periods=1).median()
    spike = (x - med).abs() > a.spike_v
    return x.mask(spike), int(neg.sum()), int(spike.sum())


def trapezoid(y: np.ndarray, t: np.ndarray) -> float:
    return float(np.sum((y[1:] + y[:-1]) / 2.0 * np.diff(t)))


def cycle_features(g: pd.DataFrame, a, qc: dict) -> tuple[dict | None, str | None]:
    g = g.sort_values("ts").copy()
    for ch in CHANNELS:
        sat = (g[ch] >= a.v_max) & (g["phase"] == "SAMPLING")
        g[ch], n_neg, n_spk = clean_channel(g[ch], a)
        qc[ch]["neg"] += n_neg
        qc[ch]["spike"] += n_spk
        qc[ch]["sat_sampling"] += int(sat.sum())
    t_sec = (g["ts"] - g["ts"].iloc[0]).dt.total_seconds().to_numpy()
    base_mask = (g["phase"] == "BASELINE").to_numpy()
    samp_mask = (g["phase"] == "SAMPLING").to_numpy()
    if base_mask.sum() < a.min_points or samp_mask.sum() < a.min_points:
        return None, f"titik BASELINE={base_mask.sum()} / SAMPLING={samp_mask.sum()} < {a.min_points}"

    # baseline = bagian akhir fase BASELINE (sudah stabil setelah purging)
    t_base_end = t_sec[base_mask].max()
    base_win = base_mask & (t_sec >= t_base_end - a.baseline_tail_s)
    t_samp = t_sec[samp_mask]

    feats = {}
    for ch in CHANNELS:
        v = moving_average(g[ch], a.ma_window).to_numpy(float)
        vb, vs = v[base_win], v[samp_mask]
        ok_b, ok_s = np.isfinite(vb), np.isfinite(vs)
        if ok_b.sum() < 1 or ok_s.sum() < a.min_points:
            if a.channels_required:
                return None, f"{ch} kosong/null di baseline atau sampling"
            feats.update({f"{ch}_peak": np.nan, f"{ch}_integral": np.nan, f"{ch}_rsr0": np.nan})
            continue
        v0 = float(np.median(vb[ok_b]))
        dv = vs[ok_s] - v0
        ts = t_samp[ok_s]
        feats[f"{ch}_peak"] = float(dv.max())
        feats[f"{ch}_integral"] = trapezoid(dv, ts)
        if v0 <= 0 or v0 >= a.vc or (vs[ok_s] <= 0).any():
            feats[f"{ch}_rsr0"] = np.nan          # di luar rentang rumus, jangan dipaksa
        else:
            rs_r0 = ((a.vc - vs[ok_s]) / vs[ok_s]) / ((a.vc - v0) / v0)
            feats[f"{ch}_rsr0"] = float(rs_r0.min())

    if a.include_co2:
        c = g["co2_ppm"].to_numpy(float)
        cb, cs = c[base_win], c[samp_mask]
        if np.isfinite(cb).any() and np.isfinite(cs).sum() >= a.min_points:
            c0 = float(np.nanmedian(cb))
            ok = np.isfinite(cs)
            feats["co2_peak_delta"] = float(cs[ok].max() - c0)
            feats["co2_integral"] = trapezoid(cs[ok] - c0, t_samp[ok])
        else:
            feats["co2_peak_delta"] = feats["co2_integral"] = np.nan

    if a.include_env:
        feats["temp_mean"] = float(g.loc[samp_mask, "temp_c"].mean())   # NaN jika semua null
        feats["rh_mean"] = float(g.loc[samp_mask, "rh_pct"].mean())

    return feats, None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--telemetry", required=True, help="canonical CSV v1")
    ap.add_argument("--out", default="sample/features_from_telemetry.csv")
    ap.add_argument("--ma-window", type=int, default=5, help="titik moving average")
    ap.add_argument("--spike-window", type=int, default=9, help="titik median lokal untuk deteksi spike")
    ap.add_argument("--spike-v", type=float, default=0.3, help="ambang spike (Volt)")
    ap.add_argument("--v-max", type=float, default=4.95, help="ambang saturasi ADS1115 GAIN_TWOTHIRDS (rail 5V; pakai 4.09 untuk data lama GAIN_ONE)")
    ap.add_argument("--baseline-tail-s", type=float, default=10.0)
    ap.add_argument("--min-points", type=int, default=5)
    ap.add_argument("--vc", type=float, default=5.0,
                    help="tegangan rangkaian sensor (Vc) untuk Rs/R0; BELUM diverifikasi di hardware")
    ap.add_argument("--include-co2", action="store_true", help="tambah fitur CO2 (MH-Z19)")
    ap.add_argument("--include-env", action="store_true", help="tambah temp/rh rata-rata (BME280)")
    ap.add_argument("--channels-required", action="store_true",
                    help="tolak siklus jika ada kanal null (default: fitur kanal itu NaN)")
    ap.add_argument("--no-rsr0", action="store_true", help="jangan keluarkan fitur Rs/R0")
    a = ap.parse_args()

    df = pd.read_csv(a.telemetry, dtype={"label": "string"}, keep_default_na=True)
    need = ["timestamp_iso", "unit_id", "sample_id", "label", "cycle_no", "phase",
            *CHANNELS, "data_origin", "message_id"]
    miss = [c for c in need if c not in df.columns]
    if miss:
        sys.exit(f"Bukan canonical CSV v1, kolom hilang: {miss}")

    n0 = len(df)
    df = df.drop_duplicates(subset="message_id", keep="first")
    if len(df) < n0:
        print(f"[INFO] {n0 - len(df)} baris duplikat message_id dibuang")
    df["ts"] = pd.to_datetime(df["timestamp_iso"], utc=True, errors="coerce")
    if df["ts"].isna().any():
        sys.exit(f"{int(df['ts'].isna().sum())} timestamp_iso tidak valid")
    for c in [*CHANNELS, "co2_ppm", "temp_c", "rh_pct"]:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce")

    out_rows, skipped = [], []
    qc = {ch: {"neg": 0, "spike": 0, "sat_sampling": 0} for ch in CHANNELS}
    for (unit, sample, cyc), g in df.groupby(["unit_id", "sample_id", "cycle_no"], sort=True):
        labels = g["label"].dropna().unique()
        origins = g["data_origin"].unique()
        if len(labels) > 1 or len(origins) > 1:
            skipped.append((sample, cyc, f"label/origin tidak konsisten {labels}/{origins}"))
            continue
        feats, why = cycle_features(g, a, qc)
        if feats is None:
            skipped.append((sample, cyc, why))
            continue
        out_rows.append({"sample_id": sample, "unit_id": unit, "cycle_no": int(cyc),
                         "label": labels[0] if len(labels) else "",
                         "data_origin": origins[0], **feats})

    print("Pembersihan (titik dibuang = NaN; saturasi hanya dihitung):")
    print(pd.DataFrame(qc).T.to_string())
    sat_ch = [ch for ch in CHANNELS if qc[ch]["sat_sampling"] > 0]
    if sat_ch:
        print(f"[PERINGATAN] saturasi di fase SAMPLING pada {sat_ch}: peak/integral kanal itu "
              "terpotong. Periksa gain ADS1115 / pembagi tegangan.")

    if not out_rows:
        for s, c, why in skipped[:20]:
            print(f"  {s} siklus {c}: {why}")
        sys.exit("Tidak ada siklus yang bisa diekstrak.")
    feat = pd.DataFrame(out_rows)
    if a.no_rsr0:
        feat = feat.drop(columns=[c for c in feat.columns if c.endswith("_rsr0")])
    feat.to_csv(a.out, index=False, float_format="%.6g")

    n_feat = len([c for c in feat.columns if c not in META])
    print(f"{len(feat)} siklus -> {a.out} ({n_feat} fitur)")
    if skipped:
        print(f"[PERINGATAN] {len(skipped)} siklus dilewati:")
        for s, c, why in skipped[:20]:
            print(f"  {s} siklus {c}: {why}")
    nan_cols = feat.columns[feat.isna().any()].tolist()
    nan_cols = [c for c in nan_cols if c != "label"]
    if nan_cols:
        print(f"[PERINGATAN] kolom dengan NaN (train.py akan menolak): {nan_cols}")
    if (feat["data_origin"] == "SIMULATED").any():
        print("*** Berisi data SIMULATED: hanya untuk tes kode. ***")


if __name__ == "__main__":
    main()