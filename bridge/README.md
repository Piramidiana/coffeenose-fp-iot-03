# Jembatan alat ke dashboard CoffeeNose

Isi:
- `bridge.py`: membaca data alat (Serial atau MQTT) lalu mengirim ke backend.

Sketch ESP32 ada di folder `firmware-coffeenose/`:
- `firmware-coffeenose/coffeenose/`: kirim data lewat Wi-Fi/MQTT dan Serial.
- `firmware-coffeenose/firmware_serial_only/`: tanpa Wi-Fi/MQTT, kirim JSON lewat USB.

Siapkan sekali: `pip install pyserial paho-mqtt`

## Jalur USB (paling mudah)
1. Upload sketch `firmware-coffeenose/firmware_serial_only/firmware_serial_only.ino` yang mendukung perintah serial `START` ke ESP32-C3.
2. Tutup Serial Monitor Arduino agar port serial dapat dipakai bridge.
3. Jalankan backend di port 8000.
4. Dari folder `bridge/`, jalankan `python bridge.py --serial COM5` (ganti `COM5` dengan port ESP32). Bridge mengirim telemetri ke FastAPI dan membuka API kontrol hanya pada `127.0.0.1:8765`.
5. Jalankan dashboard v2 di `http://localhost:5173`, buka halaman **Pengukuran**, pilih **Tipe kopi**, **Percobaan ke**, dan periksa **ID sampel dikirim**, lalu tekan **Mulai sampling** saat alat `DEVICE` berada pada fase `IDLE`.

Tombol dashboard mengirim `START` bersama `sample_id` dan `label` lewat bridge USB serial. Setelah ESP32 mengonfirmasi `CONTROL_STARTED`, `bridge.py` langsung menerapkan `sample_id` dan `label` tersebut ke telemetri yang dikirim ke backend (tanpa perlu restart bridge di terminal). Firmware menjalankan siklus yang sama dengan tombol fisik: BASELINE, SAMPLING, RECOVERY. Tombol BOOT fisik tetap dapat membatalkan siklus. Perintah start ditolak jika bridge belum menerima fase `IDLE`, serial terputus, atau fase sedang berjalan. Gunakan jaringan lokal tepercaya; jangan ubah control host dari loopback tanpa menambahkan autentikasi dan pembatasan jaringan yang sesuai.

## Jalur MQTT
1. Jalankan broker Mosquitto di laptop.
2. Di `firmware-coffeenose/coffeenose/config.h`, `mqtt_server` diisi IPv4 laptop, lalu upload `coffeenose.ino`.
3. `python bridge.py --mqtt 127.0.0.1`
