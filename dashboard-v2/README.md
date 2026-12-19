# Dashboard CoffeeNose (v2)

Dashboard untuk alat CoffeeNose kami, dibuat dengan React, TypeScript, Vite, dan Recharts.

Dashboard membaca data dari backend FastAPI lewat `/api/v1/measurements`. Alamat backend diatur di `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`). Dashboard tidak membaca MQTT atau database secara langsung.

Pada jalur USB, tombol **Mulai sampling** di halaman Pengukuran mengirim perintah beserta **Tipe kopi (`label`)** dan **ID sampel (`sample_id`)** ke control API milik `bridge/bridge.py` di `http://127.0.0.1:8765`. Karena itu ESP32 harus memakai sketch serial yang mendukung `START`, USB bridge harus berjalan, dan alat harus melaporkan fase `IDLE` dengan origin `DEVICE`. Bridge, backend, dan dashboard berjalan di komputer yang sama.

## Cara menjalankan

Backend harus sudah jalan. Lalu, dari folder `dashboard-v2/`:

1. `npm install`
2. Salin `.env.example` menjadi `.env`, hanya kalau file `.env.example` ada.
3. `npm run dev`
4. Buka http://localhost:5173

## Halaman

- **Ringkasan**: menampilkan pembacaan terbaru keenam sensor, grafik 10 menit atau 1 jam, status alat, dan sampel terbaru.
- **Pengukuran**: menampilkan tahap siklus (Baseline, Pengambilan uap, Pembersihan), pembacaan langsung, dan form detail sampel.
- **Riwayat**: menampilkan log sampel dan tabel data sensor, serta tombol unduh CSV.
- **Perangkat**: menampilkan status alat dan kelengkapan data tiap sensor.

## Batasan

**Data yang dimuat**
- Hanya data **1 jam terakhir**, diperbarui otomatis tiap 5 detik.
- Diambil 500 baris per permintaan, paling banyak 20 permintaan (10.000 baris). Kalau lebih dari itu, hanya yang terbaru yang tampil dan muncul pemberitahuan.
- Tabel di halaman Riwayat menampilkan 50 baris dulu, sisanya lewat tombol "Tampilkan baris lagi".

**Tombol CSV (halaman Riwayat)**
- **Unduh CSV**: baris data mentah dari 1 jam terakhir sesuai pilihan "Sumber data" (Semua, DEVICE, atau SIMULATED). Pilihan "Rata-rata tiap" tidak mengubah isi CSV. Data yang lebih lama dari 1 jam tidak ikut.
- **Unduh log sampel**: semua isi log sampel, tidak terpengaruh pencarian atau filter kondisi.

**Log sampel**
- Disimpan hanya di browser ini (localStorage), tidak dikirim ke backend. Kalau data browser dihapus atau pindah komputer, log hilang. Unduh CSV-nya untuk cadangan.

**Lainnya**
- Memulai sampling dapat dilakukan dari dashboard melalui USB serial bridge saat alat `DEVICE` siap pada fase `IDLE`. Tombol BOOT fisik tetap dapat membatalkan siklus. Tahap siklus dihitung dari data yang dikirim alat.
- Gauge kesegaran sengaja **kosong** sampai model PCA + SVM terhubung.
- Tidak ada data yang dikarang. Nilai yang kosong tampil sebagai "—", dan data simulator diberi label SIMULATED.
- Rata-rata, minimum, maksimum, dan tren hanya untuk tampilan. Data mentah tidak diubah.

## Pengecekan

```
npm test
npm run build
```
