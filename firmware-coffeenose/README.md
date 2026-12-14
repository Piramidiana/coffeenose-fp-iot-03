# Firmware alat CoffeeNose

## Isi folder
- `coffeenose/`: sketch utama, kirim data lewat Wi-Fi/MQTT dan Serial.
- `firmware_serial_only/`: sketch tanpa Wi-Fi/MQTT, kirim data lewat USB saja.
- `i2c_scan/`: cek apakah ADS1115 terdeteksi (harus 0x48 dan 0x49).

Program di laptop yang menerima data ada di folder `bridge/`.

## Siapkan config.h (hanya untuk sketch `coffeenose`)
1. Di folder `coffeenose/`, salin `config.example.h` menjadi `config.h`.
2. Isi `config.h` sendiri: nama Wi-Fi, password Wi-Fi, dan IPv4 laptop (lihat `ipconfig`).
3. Jangan commit `config.h`. File ini sudah ada di `.gitignore`.

## Pengaturan Arduino IDE
- Board: ESP32C3 Dev Module
- USB CDC On Boot: Enabled
- Upload Speed: 115200
- Library (Library Manager): Adafruit ADS1X15 dan PubSubClient

## Catatan daya
Sensor, ADS1115, dan relay mendapat daya 5V dari J1. Daya dari USB saja tidak cukup.
