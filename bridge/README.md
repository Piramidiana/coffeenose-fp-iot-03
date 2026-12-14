# Jembatan alat ke dashboard CoffeeNose

Isi:
- `bridge.py`: membaca data alat (Serial atau MQTT) lalu mengirim ke backend.

Sketch ESP32 ada di folder `firmware-coffeenose/`:
- `firmware-coffeenose/coffeenose/`: kirim data lewat Wi-Fi/MQTT dan Serial.
- `firmware-coffeenose/firmware_serial_only/`: tanpa Wi-Fi/MQTT, kirim JSON lewat USB.

Siapkan sekali: `pip install pyserial paho-mqtt`

## Jalur USB (paling mudah)
1. Upload `firmware-coffeenose/firmware_serial_only/firmware_serial_only.ino` ke ESP32-C3. Sensor butuh daya 5V dari J1.
2. Tutup Serial Monitor Arduino.
3. Backend jalan (port 8000), lalu: `python bridge.py --serial COM5` (ganti port).
4. Buka dashboard v2. Data tampil dengan sumber DEVICE.

## Jalur MQTT
1. Jalankan broker Mosquitto di laptop.
2. Di `firmware-coffeenose/coffeenose/config.h`, `mqtt_server` diisi IPv4 laptop, lalu upload `coffeenose.ino`.
3. `python bridge.py --mqtt 127.0.0.1`
