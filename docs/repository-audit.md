# Audit Repository CoffeeNose

> **Architecture status update (2026-12-10):** This is a historical repository-audit snapshot from before the application source was added. Its original recommendations about FastAPI, SQLite, React, and HTTP are superseded. The approved target is MQTT/Mosquitto → Node-RED → InfluxDB → Grafana; see `architecture.md` and `migration-plan.md`. Existing implementation is preserved as legacy/migration reference. This update does not change the original audit findings.

**Tanggal audit:** 2026-12-10
**Cakupan:** seluruh file proyek yang tersedia di working tree; audit dokumentasi dan struktur, tanpa implementasi fitur.

## Ringkasan kondisi

Repository berada di branch `main`, pada commit `0d989b2` (`Initial commit`), yang juga merupakan `origin/main`. Tidak ada perubahan tracked, tetapi `AGENTS.md`, `backend/`, `dashboard/`, `docs/`, `firmware/`, `hardware/`, dan `ml-integration/` tampak sebagai item untracked. Materi untracked tersebut diperlakukan sebagai pekerjaan lokal yang harus dipertahankan.

Struktur saat ini adalah fondasi dokumentasi, bukan aplikasi yang sudah berjalan:

- Root: `README.md` singkat dan `AGENTS.md`.
- `docs/`: arsitektur, kontrak data, spesifikasi hardware, register pinout, roadmap, dan progress.
- `firmware/`, `backend/`, `dashboard/`, `ml-integration/`: masing-masing berisi `AGENTS.md`, belum berisi source aplikasi.
- `hardware/`: hanya `README.md` yang meminta bukti hardware terverifikasi.

Tidak ditemukan manifest atau lockfile (mis. `platformio.ini`, `pyproject.toml`, `requirements.txt`, `package.json`), source code, test, workflow CI, konfigurasi container, maupun `.env.example`. Karena itu belum ada dependency teknologi yang terpasang/dideklarasikan, perintah build/test, ataupun implementasi yang dapat dinilai atau dijalankan. Status “belum tersedia di repository” tidak membuktikan pekerjaan di luar repository belum dilakukan.

## Teknologi dan arsitektur — snapshot audit historis

Pada snapshot audit awal, belum ada stack yang diimplementasikan. Dokumen saat itu merekomendasikan:

- Firmware: C++ dengan PlatformIO/Arduino untuk ESP32-C3.
- Backend: Python, FastAPI, Pydantic, dan SQLite untuk prototipe lokal.
- Transport: MQTT sebagai jalur utama, dengan HTTP hanya bila dipilih sebagai fallback.
- Dashboard: React, TypeScript, Vite, dan Recharts.
- ML: batas integrasi terpisah; model PCA + SVM dikelola rekan ML.

Paragraf di atas merekam rekomendasi lama, bukan target saat ini. Keputusan D-014 menetapkan Mosquitto → Node-RED → InfluxDB → Grafana sebagai satu jalur target utama.

## Komponen yang sudah tersedia dan dapat dipakai ulang

- `docs/data-contract.md` menetapkan urutan CSV, nama field, phase kanonis, contoh JSON, pola topic MQTT, validasi dasar, dan prinsip pemisahan prediksi.
- `docs/hardware-specification.md` dan `docs/pinout-and-wiring.md` secara eksplisit membedakan bukti inventaris dari referensi desain dan unknown.
- `docs/architecture.md` memisahkan tanggung jawab firmware, backend, dashboard, dan ML.
- `docs/development-roadmap.md` memberikan urutan tahapan yang aman; audit ini menyelesaikan keluaran dokumentasi Phase 0.
- `AGENTS.md` root dan instruksi per subdirektori memberikan batasan scope, keselamatan, serta aturan kualitas.
- `docs/progress.md` mencatat bahwa audit, verifikasi fisik, implementasi perangkat lunak, dan integrasi belum ditandai selesai.

## Kesesuaian terhadap dokumentasi

Karena belum ada implementasi aplikasi, belum ada kode yang dapat dinyatakan sesuai atau menyimpang dari kontrak. Struktur folder selaras secara konseptual dengan scope proyek, tetapi belum memiliki implementasi.

Beberapa hal yang perlu dipastikan saat Phase 1:

- Kontrak menetapkan `s1`–`s6` sebagai tegangan mentah dalam volt, sedangkan akuisisi firmware juga disarankan menyimpan hitungan ADC mentah bila praktis. Jika hitungan disimpan, perlu disepakati representasi tambahan/versioning agar tidak mengubah makna field kanonis.
- `label` adalah ground truth, bukan hasil prediksi; prediksi harus terpisah. Data contoh memakai `data_origin`, tetapi field tersebut belum tercantum pada urutan CSV. Pastikan format CSV dan JSON tetap konsisten atau dokumentasikan perbedaan format secara eksplisit.
- Validasi menyebut dukungan deduplikasi dengan message ID atau identitas deterministik, tetapi field identitas pesan belum menjadi field wajib kontrak.
- Seluruh phase yang tercantum (`IDLE`, `BASELINE`, `SAMPLING`, `RECOVERY`, `ERROR`) konsisten antara instruksi root dan data contract.
- Tidak ada bukti pengujian fisik, pembacaan sensor aktual, maupun hasil model; semua harus tetap dinyatakan belum diuji/tersedia.

Catatan tersebut adalah klarifikasi kontrak yang perlu disepakati, bukan alasan untuk mengubah skema secara sepihak.

## Informasi hardware yang masih UNKNOWN / perlu konfirmasi

Informasi berikut dicatat di spesifikasi/register; tidak diasumsikan atau diisi berdasarkan referensi desain:

- Model/revisi persis board ESP32-C3 dan pinout aktual.
- Model sensor S1–S6, populasi socket, pemetaan sensor ke channel, datasheet, dan karakteristik kelistrikannya.
- Keberadaan/populasi ADS1115, alamat I²C, strap alamat, rangkaian analog, rentang input, serta konfigurasi gain.
- Schematic, BOM final, dan kecocokan revisi dokumen dengan PCB terakit.
- Mapping GPIO aktual termasuk SDA/SCL dan kontrol relay; level aktif relay dan rangkaian driver.
- Nilai resistor beban aktual dan topologi pengukuran.
- Tegangan, arus, polaritas, suplai pompa; rating suplai sistem dan wiring kontak relay.
- Keberadaan, wiring, dan jalur udara valve/filter; inlet/outlet serta konfigurasi chamber.
- Keberadaan MH-Z19, BME280, dan sensor/perangkat tambahan yang hanya disebut dalam konsep.
- Waktu warm-up/stabilisasi sensor, prosedur kalibrasi, data kalibrasi, dan metode pengukuran yang tervalidasi.
- Dimensi/ukuran sambungan tubing dan rating kabel/jumper.

**Bukti yang dibutuhkan:** schematic dan BOM final, foto jelas sisi depan/belakang PCB terpopulasi, identitas/datasheet board dan sensor, datasheet pompa, foto wiring/suplai, serta pemeriksaan kontinuitas/tegangan dan hasil scan I²C oleh pemilik hardware. Sampai bukti ditinjau, jangan mengaktifkan output, menetapkan pinout, mengasumsikan kapasitas USB, atau menyatakan nilai gas dalam ppm.

## Integrasi ML

Boundary sudah didokumentasikan, tetapi seluruh detail operasional model masih pending: artefak/runtime, daftar dan urutan fitur serta satuan, preprocessing/scaler/PCA, mapping kelas yang disetujui, schema keluaran, semantik confidence, versi model, dan prosedur retraining. Label target konsep adalah `FRESH`, `AGING`, `STALE`; itu bukan bukti classifier tersedia atau tervalidasi. Diperlukan kesepakatan dari pemilik ML sebelum integrasi.

## Risiko dan kendala

1. **Keselamatan hardware:** pin, tegangan, driver relay, dan kapasitas suplai belum terverifikasi. Output harus tetap nonaktif; firmware diagnostik aman dapat dikembangkan tanpa menggerakkan beban.
2. **Kontrak data belum sepenuhnya mengatur identitas/dedup dan asal data dalam CSV:** perlu keputusan tim sebelum pipeline menyimpan data.
3. **Belum ada aplikasi atau test:** belum bisa mengukur buildability, interoperabilitas, kualitas, keamanan konfigurasi, maupun perilaku saat disconnect/restart.
4. **Banyak file belum terlacak Git:** perubahan berikutnya harus menghindari overwrite atau penghapusan materi lokal dan memastikan peninjauan status Git sebelum commit.
5. **Belum ada bukti fisik/model:** integrasi end-to-end dan tampilan prediksi tidak dapat dianggap selesai atau direkayasa dengan hasil palsu.
6. **Belum ada keputusan operasional backend/broker dan konfigurasi lokal:** perlu dipilih cara menjalankan layanan dan mengelola konfigurasi tanpa menyimpan rahasia di repository.

## Urutan implementasi yang direkomendasikan

Mengikuti roadmap, dengan gerbang keputusan hardware dan kontrak:

1. **Tutup audit dan konfirmasi batas kontrak:** sepakati jalur MQTT atau HTTP kanonis, identitas/deduplikasi pesan, representasi data mentah, serta konsistensi `data_origin` antara CSV dan JSON. Tidak perlu mengubah skema tanpa persetujuan.
2. **Siapkan fondasi lokal minimal:** konvensi proyek mengikuti folder yang telah ada, konfigurasi contoh tanpa rahasia, instruksi setup, serta validasi kontrak dan test. Pertahankan struktur yang ada; jangan re-scaffold.
3. **Firmware diagnostik aman:** setelah identitas board dan bukti rangkaian tersedia, siapkan build/serial diagnostics dan I²C scan. Akuisisi channel baru diaktifkan sesudah ADC, mapping, dan batas input diverifikasi. Pompa/relay tetap dilarang aktif hingga driver dan wiring terkonfirmasi.
4. **Backend ingestion dan persistence:** validasi schema, simpan nilai mentah, health/read API, idempotensi dan test dengan fixture `SIMULATED`.
5. **Dashboard terhadap API lokal:** status, phase, grafik channel dengan satuan, history, null/empty/offline/error state, serta penanda simulasi.
6. **Integrasi fisik firmware–backend terawasi:** verifikasi pengiriman, persistensi, reconnect, dan pencocokan data terhadap serial diagnostics. Nyatakan belum diuji sampai pengujian fisik benar-benar dilakukan.
7. **Integrasi ML setelah kontrak dan artefak diserahkan:** simpan prediksi terpisah dan tampilkan hanya keluaran aktual yang dapat dilacak ke sampel dan versi model.
8. **Reliabilitas/demo:** pengujian siklus terawasi, gangguan jaringan/layanan, pencatatan keterbatasan dan prosedur demo; jangan mengklaim akurasi/reliabilitas tanpa hasil ukur.

## Batas audit

Audit ini tidak mengubah skema, memilih pin, memverifikasi perangkat fisik, memasang dependency, atau menjalankan build/test karena belum ada proyek kode dan konfigurasi untuk itu. Implementasi hardware fisik: **NOT TESTED**. Tidak ada hasil pengujian perangkat lunak yang diklaim.
