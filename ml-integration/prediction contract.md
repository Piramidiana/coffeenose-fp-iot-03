# Kontrak Model & Prediksi (DRAF — pemilik ML: Rifki)

Mengisi item "UNKNOWN / pending ML owner" di `docs/data-contract.md` dan `ml-integration/AGENTS.md`.
Status: **draf, menunggu persetujuan Dian (Team Lead), Yusuf (dashboard), Andi (CSV fitur).**

## 1. Input model: CSV fitur (dari Andi)
Satu baris = satu siklus pengukuran. Kolom meta (wajib, urutan bebas):
`sample_id, unit_id, cycle_no, label, data_origin`
Semua kolom LAIN = fitur numerik, urutan kolom di header = urutan fitur model.
Contoh: `s1_peak, s1_integral, ... s6_peak, s6_integral` (dari skrip ekstraksi Andi).

- Satuan: sebutkan di dokumen Andi (Rs/R0 tanpa satuan, integral = V·detik, dst.).
- `data_origin` = `DEVICE` atau `SIMULATED`. Tidak boleh dicampur saat latih.
- Fitur kosong/NaN tidak diisi nol; baris ditolak atau dilaporkan.
- Perubahan kolom/urutan = naikkan `model_version`.

## 2. Kelas (urutan tetap)
`FRESH, AGING, STALE` — ground truth `label` dari tim (Sultan); BUKAN prediksi.

## 3. Artefak model
`artifacts/model.joblib` = `{pipeline, meta}`; pipeline: StandardScaler → PCA → SVM(RBF).
`model_meta.json` mencatat: model_name, model_version, class_order, feature_order,
best_params, jumlah data, metode evaluasi, akurasi.
Runtime: Python + scikit-learn (versi sama dengan `requirements.txt`).

## 4. Output prediksi (terpisah dari telemetri mentah)
Kolom: `prediction_timestamp_iso, unit_id, sample_id, cycle_no, predicted_label,
model_name, model_version, input_data_origin`.
- Disimpan sebagai measurement/bucket terpisah (mis. `predictions`), tidak menimpa field telemetri.
- Model SIMULATED otomatis bernama `coffeenose-pca-svm-SIMULATED`; dashboard harus menampilkan
  nama model, jadi data simulasi tidak bisa tampak seperti hasil nyata.

## 5. Confidence
**Belum ada.** SVM tanpa kalibrasi tidak menghasilkan probabilitas bermakna. Dashboard cukup
menampilkan `predicted_label` + model/versi. Tambahkan confidence hanya jika arti & kalibrasinya disepakati.

## 6. Versioning
`MAJOR.MINOR.PATCH`. Latih ulang dengan data baru → naikkan MINOR; ganti fitur/kelas → MAJOR.
