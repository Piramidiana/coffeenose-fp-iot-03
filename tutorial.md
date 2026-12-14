# Dokumentasi CoffeeNose

Panduan ini menjelaskan proses dari menerima/clone repository sampai ESP32-C3
mengirim status melalui Wi-Fi dan MQTT ke stack CoffeeNose. Petunjuk utama
ditujukan untuk Windows 10/11, PowerShell, Docker Desktop, dan PlatformIO.

> **Batas status saat dokumentasi dibuat:** Compose dan pipeline software sudah
> tersedia. Akun MQTT U1 dan ACL telah diuji menggunakan klien software dengan
> data `SIMULATED`. Broker pada konfigurasi dasar hanya dipublikasikan ke
> `127.0.0.1`; konektivitas ESP32 belum dibuktikan. Untuk menghubungkan board,
> ikuti bagian [Akses broker dari Wi-Fi lokal](#10-akses-broker-dari-wi-fi-lokal).

## 1. Gambaran sistem

```text
ESP32-C3
   │ Wi-Fi + MQTT, device_id U1
   ▼
Mosquitto ──► Node-RED ──► InfluxDB ──► Grafana
                                  └──► CSV v1 exporter
```

- **ESP32-C3 / PlatformIO:** koneksi Wi-Fi, status MQTT, dan—hanya setelah
  persiapan tes—pembacaan ADS1115.
- **Mosquitto:** broker MQTT dengan autentikasi dan ACL.
- **Node-RED:** validasi topic/payload v1, deduplikasi, penulisan telemetry
  dan status.
- **InfluxDB:** penyimpanan time-series utama.
- **Grafana:** dashboard utama dan ekspor CSV kanonis.
- **ML PCA + SVM:** boundary tim terpisah; belum menjadi bagian setup ini.

FastAPI + SQLite + React adalah **LEGACY / INITIAL SOFTWARE PROTOTYPE /
MIGRATION REFERENCE**. Tidak perlu menjalankannya untuk arsitektur target.
Jangan membuat dual-write atau memindahkan data lama tanpa persetujuan khusus.

## 2. Data dan keselamatan

- `SIMULATED` adalah data uji; `DEVICE` hanya untuk telemetry yang benar-benar
  berasal dari ESP32. Jangan mengubah provenance data simulasi menjadi DEVICE.
- `s1`–`s6` adalah **raw voltage dalam Volt**, bukan ppm.
- `null` berarti nilai tidak tersedia/gagal; angka `0` hanya boleh berarti
  pembacaan valid bernilai nol.
- MQTT v1 dan urutan kolom CSV v1 adalah kontrak kanonis. Jangan mengubahnya
  tanpa versi dan persetujuan lintas komponen.
- ADC default mati (`COFFEENOSE_ENABLE_ADC=0`). Koneksi Wi-Fi/MQTT dapat
  diperiksa tanpa menyalakan ADC. Jangan menyalakan relay, pompa, atau heater
  MQ-7.
- Konfirmasi pengguna menyatakan PCB, mapping, GPIO6/7, alamat ADS, dan
  distribusi daya sesuai rancangan (**VERIFIED BY USER / DESIGN**), bukan
  pengukuran independen. Batas tegangan input ADC dan respons sensor tetap
  perlu ditinjau sebelum pembacaan fisik.

## 3. Yang harus disiapkan

1. Repository proyek yang lengkap. Clone/unzip repo; jangan mengandalkan file
   lokal pemilik laptop seperti `.env`, `coffeenose_secrets.h`, Docker volumes,
   atau password file Mosquitto—semuanya tidak dibagikan melalui Git.
2. Windows 10/11, PowerShell, Git, Docker Desktop dengan Linux containers,
   dan Docker Compose v2.
3. Untuk firmware: Python 3 dan USB data cable untuk ESP32-C3 SuperMini.
   COM port berbeda antar komputer; jangan mengasumsikan selalu COM3.
4. Wi-Fi 2,4 GHz yang dapat dipakai ESP32. Hotspot HP dapat digunakan jika
   ESP32 dan laptop dapat berkomunikasi sebagai klien dalam jaringan yang sama.
5. Alamat IPv4 laptop yang dapat dijangkau board, serta IP ESP32 untuk
   pembatasan firewall. Pastikan jaringan tepercaya dan tidak ada port-forward
   dari internet.

Buka PowerShell di root repo. Contoh perintah Compose berikut menggunakan
PowerShell dari root:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml ...
```

Atau masuk ke `infrastructure/`, lalu jalankan `docker compose ...` dari sana.
Jangan mencampur root `.env` legacy dengan `infrastructure/.env`.

## 4. Siapkan konfigurasi lokal dan rahasia

### 4.1 Buat `infrastructure/.env`

Dari root repo:

```powershell
Copy-Item infrastructure/.env.example infrastructure/.env
notepad infrastructure/.env
```

Ganti setiap `CHANGE_ME` dengan rahasia unik. File `.env` diabaikan Git; jangan
commit, screenshot, atau kirim nilainya. Nilai yang diperlukan meliputi:

- kredensial bootstrap awal InfluxDB dan Grafana;
- `NODE_RED_CREDENTIAL_SECRET`;
- password untuk akun pengujian MQTT dan `nodered.ingest`;
- token read/write InfluxDB untuk Grafana dan Node-RED.

Password bootstrap InfluxDB harus mengikuti batas 8–72 karakter. Token
`INFLUXDB_NODERED_TOKEN` dan `INFLUXDB_GRAFANA_TOKEN` yang dipakai layanan
harus benar-benar token yang dibuat di InfluxDB, bukan label token.

### 4.2 Inisialisasi InfluxDB dan buat scoped tokens

Compose membutuhkan nilai non-kosong untuk kedua variabel scoped token bahkan
saat layanan lain belum dijalankan. Saat instalasi baru:

1. Isi sementara nilai acak lokal untuk `INFLUXDB_NODERED_TOKEN` dan
   `INFLUXDB_GRAFANA_TOKEN` agar interpolasi Compose terpenuhi. Jangan mulai
   Node-RED/Grafana dengan menganggap placeholder ini token yang valid.
2. Validasi konfigurasi, lalu start InfluxDB saja:

   ```powershell
   docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml config --quiet
   docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d influxdb
   ```

3. Buka `http://127.0.0.1:8086`, login menggunakan username/password awal
   dari `.env`, lalu buat token custom untuk bucket `coffeenose_raw`:
   - token Node-RED: hak **write** saja;
   - token Grafana: hak **read** saja.
4. Isi nilai token hasil pembuatan ke `INFLUXDB_NODERED_TOKEN` dan
   `INFLUXDB_GRAFANA_TOKEN` di `.env`. Jangan tampilkan nilai di terminal/chat.
5. Jika InfluxDB sudah pernah diinisialisasi, perubahan variabel `DOCKER_INFLUXDB_INIT_*`
   tidak otomatis mengganti user/token yang tersimpan pada volume. Jangan
   menghapus volume untuk mengatasi token yang keliru.

### 4.3 Provision volume autentikasi Mosquitto

Script berikut membuat volume eksternal
`infrastructure_mosquitto_auth`, membuat password hash untuk dua akun
SIMULATED dan `nodered.ingest` dari `.env`, menyalin ACL, lalu memeriksa
permission:

```powershell
.\infrastructure\scripts\provision-mosquitto-auth.ps1
```

Script **menolak berjalan jika volume itu sudah ada**. Jangan menghapus atau
membuat ulang volume lama untuk menjalankan ulang script.

ACL repo sudah mendefinisikan akun U1, tetapi script provisioning awal belum
membuat password hash akun tersebut. Sebelum start stack, tambahkan password
secara interaktif (jangan gunakan opsi `-P` yang menaruh password pada
command line):

```powershell
docker run --rm -it --user 0 `
  --mount source=infrastructure_mosquitto_auth,target=/auth `
  --entrypoint mosquitto_passwd eclipse-mosquitto:2.0.22 `
  /auth/password_file coffeenose-u1
```

Masukkan password acak kuat pada prompt, lalu masukkan password yang sama ke
field MQTT di header secrets firmware (bagian 9). Setelah itu pastikan owner
dan permission tetap benar:

```powershell
docker run --rm --user 0 `
  --mount source=infrastructure_mosquitto_auth,target=/auth `
  --entrypoint sh eclipse-mosquitto:2.0.22 `
  -c "chown 1883:1883 /auth/password_file /auth/acl.conf && chmod 600 /auth/password_file /auth/acl.conf"
```

Akun U1 dipetakan eksplisit:

```text
username: coffeenose-u1
write:    coffeenose/U1/telemetry
write:    coffeenose/U1/status
```

Jangan memakai password yang sama untuk perangkat lain. Setiap device lain
perlu ID, username, password, dan ACL eksplisit tersendiri.

### 4.4 Jalankan stack

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml config --quiet
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml ps
```

Compose menggunakan empat service:

| Service | Akses laptop |
|---|---|
| Mosquitto | MQTT TCP `127.0.0.1:1883` |
| Node-RED | `http://127.0.0.1:1880` |
| InfluxDB | `http://127.0.0.1:8086` |
| Grafana | `http://127.0.0.1:3000` |

Port Compose saat ini loopback-only. Ini aman untuk penggunaan lokal pada
laptop tetapi **belum dapat dijangkau ESP32 melalui Wi-Fi**. Jangan menganggap
status container `Up` sebagai bukti semua integrasi berhasil.

## 5. Konfigurasi Node-RED pada instalasi baru

Flow dan credential Node-RED disimpan di volume `nodered_data`; keduanya
tidak otomatis terkirim bersama repo/Compose. Pada volume baru:

1. Buka `http://127.0.0.1:1880`.
2. Pilih **Menu → Import → select a file**, lalu pilih
   `infrastructure/nodered/flows.json`.
3. Buka konfigurasi broker **Local Mosquitto**:
   - broker: `mosquitto`;
   - port: `1883`;
   - username: `nodered.ingest`;
   - password: nilai lokal `MQTT_NODERED_PASSWORD` yang sama dengan password
     hash di auth volume.
4. Simpan konfigurasi dan klik **Deploy**. Password dimasukkan melalui
   credential field editor, bukan JSON flow.
5. Pastikan node MQTT input menampilkan status connected. Node-RED harus
   membaca `coffeenose/+/telemetry` dan `coffeenose/+/status`.

Flow menulis telemetry ke measurement `sensor_telemetry` dan status ke
`device_status` dalam bucket `coffeenose_raw`. Pesan telemetry yang tidak
valid, konflik identity, atau schema tidak didukung tidak boleh masuk sebagai
data valid.

## 6. Pemeriksaan layanan dan dashboard

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml ps
```

Periksa juga:

```powershell
Invoke-WebRequest http://127.0.0.1:1880/
Invoke-RestMethod http://127.0.0.1:8086/health
Invoke-RestMethod http://127.0.0.1:3000/api/health
```

Di browser:

- Node-RED editor: `http://127.0.0.1:1880`
- InfluxDB: `http://127.0.0.1:8086`
- Grafana: `http://127.0.0.1:3000`

Grafana otomatis memuat dashboard **CoffeeNose - Telemetry** (UID
`coffeenose-telemetry`). Dashboard default menggunakan `data_origin=SIMULATED`.
Untuk data perangkat pilih `DEVICE`, lalu pilih `unit_id=U1` dan rentang waktu
yang sesuai. Channel adalah Volt; channel kosong berarti tidak ada field
tersimpan, bukan nol.

## 7. Siapkan broker agar dapat dijangkau ESP32

### 7.1 Periksa jaringan terlebih dahulu

1. Sambungkan laptop dan ESP32 ke hotspot/router Wi-Fi yang sama. ESP32-C3
   memakai Wi-Fi 2,4 GHz.
2. Dapatkan alamat IPv4 laptop pada adapter Wi-Fi:

   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias Wi-Fi
   ```

3. Setelah ESP32 mendapat lease DHCP, temukan IP-nya dari daftar connected
   devices/DHCP lease hotspot/router. Jika tersedia, buat DHCP reservation.
4. Periksa `Get-NetConnectionProfile -InterfaceAlias Wi-Fi`. Bila profile
   `Public`, jangan membuka firewall ke seluruh subnet. Gunakan rule dengan
   remote address **IP ESP32 saja** dan local address laptop saja.
5. Pastikan hotspot/router tidak memiliki port-forward, DMZ, atau aturan
   internet ke TCP 1883. Jangan menonaktifkan Windows Firewall.

Pada hotspot HP, periksa menu hotspot/advanced untuk port-forwarding atau DMZ.
Jika tidak ada menu tersebut, hotspot biasanya tidak menyediakan port-forward;
tetap pastikan tidak ada router/perangkat upstream yang mem-forward port.

> Firmware saat ini memakai MQTT TCP tanpa TLS. Password dan payload MQTT
> tidak dienkripsi di lapisan MQTT. Gunakan hanya pada jaringan tepercaya dan
> jangan expose port ini ke internet. Bila kebijakan tim memerlukan TLS,
> firmware juga harus mendapatkan dukungan TLS yang terpisah.

### 7.2 Tambahkan binding LAN lokal tanpa mengubah Compose bersama

Konfigurasi tracked saat ini sengaja hanya loopback. Setelah IP laptop dan IP
ESP32 diketahui, buat file override lokal yang tidak dibagikan. Dari root repo:

```powershell
@'
services:
  mosquitto:
    ports:
      - "127.0.0.1:1883:1883"
      - "${MQTT_LAN_BIND_IP}:1883:1883"
'@ | Set-Content infrastructure/docker-compose.lan.local.yml
Add-Content .git/info/exclude "`ninfrastructure/docker-compose.lan.local.yml"
$env:MQTT_LAN_BIND_IP = "<IP-LAN-LAPTOP>"
```

Ganti placeholder dengan IP Wi-Fi laptop pada terminal lokal. Binding kedua
menambahkan interface LAN dan mempertahankan akses loopback. Jangan gunakan
`0.0.0.0` dan jangan commit override lokal.

Validasi hasil gabungan sebelum menerapkan:

```powershell
docker compose --env-file infrastructure/.env `
  -f infrastructure/docker-compose.yml `
  -f infrastructure/docker-compose.lan.local.yml config
```

Pastikan output menunjukkan dua host binding untuk Mosquitto: loopback dan
IP laptop yang dipilih. Lalu, dari PowerShell **Run as Administrator**, buat
firewall allow rule terbatas ke satu device IP:

```powershell
$laptopIp = "<IP-LAN-LAPTOP>"
$esp32Ip = "<IP-ESP32>"
$profile = (Get-NetConnectionProfile -InterfaceAlias Wi-Fi).NetworkCategory.ToString()
New-NetFirewallRule `
  -DisplayName "CoffeeNose MQTT U1" `
  -Direction Inbound -Action Allow -Protocol TCP `
  -LocalAddress $laptopIp -LocalPort 1883 `
  -RemoteAddress $esp32Ip -Profile $profile
```

Jangan isi `$esp32Ip` dengan seluruh `/24` bila IP device tersedia. Jika IP
berubah, perbarui rule agar tetap hanya mengizinkan device yang benar.
Terapkan hanya setelah pengecekan jaringan dan port-forward pada bagian
sebelumnya.

Recreate **Mosquitto saja**, dengan kedua file Compose:

```powershell
docker compose --env-file infrastructure/.env `
  -f infrastructure/docker-compose.yml `
  -f infrastructure/docker-compose.lan.local.yml `
  up -d --no-deps --force-recreate mosquitto
docker compose --env-file infrastructure/.env `
  -f infrastructure/docker-compose.yml `
  -f infrastructure/docker-compose.lan.local.yml ps
```

Jangan gunakan `docker compose down --volumes`. Periksa bahwa port Mosquitto
terikat hanya ke loopback dan IP laptop yang dimaksud. Docker Desktop/firewall
perlu diuji dari perangkat yang diizinkan; jangan menyimpulkan firewall aman
hanya dari `docker compose config`.

### 7.3 Rollback akses LAN

Hapus rule firewall yang dibuat:

```powershell
Remove-NetFirewallRule -DisplayName "CoffeeNose MQTT U1"
```

Hentikan penggunaan override lokal, unset variable, lalu jalankan Compose
dengan file dasar saja:

```powershell
Remove-Item Env:MQTT_LAN_BIND_IP -ErrorAction SilentlyContinue
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml `
  up -d --no-deps --force-recreate mosquitto
```

Port dasar kembali loopback-only; volume dan data tetap dipertahankan.

## 8. Siapkan firmware ESP32-C3

### 8.1 Buat file rahasia lokal

Dari root repo:

```powershell
Copy-Item firmware/include/coffeenose_secrets.h.example `
  firmware/include/coffeenose_secrets.h
notepad firmware/include/coffeenose_secrets.h
```

Nama file harus tepat `coffeenose_secrets.h` (plural `secrets`). Isi hanya
secara lokal:

- SSID dan password Wi-Fi;
- `COFFEENOSE_MQTT_HOST`: IP laptop pada Wi-Fi, **bukan** `localhost`,
  `127.0.0.1`, atau nama Docker `mosquitto`;
- port MQTT `1883`;
- username `coffeenose-u1` dan password sama dengan yang dibuat di
  Mosquitto;
- device ID `U1`;
- sample/session ID yang ditetapkan tim.

File ini di-ignore oleh Git. Setiap laptop/perangkat perlu provisioning
kredensialnya sendiri; jangan mengirim file secrets, `.env`, atau password
melalui chat/repositori.

### 8.2 Install PlatformIO dan build ADC-off

Jika PlatformIO belum ada:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip platformio
```

Dari folder `firmware`:

```powershell
..\.venv\Scripts\python.exe -m platformio run -e esp32c3-mqtt
```

Environment default menggunakan `COFFEENOSE_ENABLE_ADC=0`. Target
`esp32-c3-devkitm-1` adalah profil generik/provisional ESP32-C3; build sukses
bukan bukti board SuperMini cocok atau upload fisik sukses.

### 8.3 Kenali COM port dan upload

1. Sambungkan board dengan kabel USB data.
2. Buka **Device Manager → Ports (COM & LPT)**. Cabut-pasang kabel untuk
   mengenali port yang baru muncul.
3. Cek port yang terlihat oleh PlatformIO dari folder `firmware`:

   ```powershell
   ..\.venv\Scripts\python.exe -m platformio device list
   ```

4. Tutup serial monitor lain yang memakai port tersebut, lalu upload hanya
   environment default ADC-off. Ganti `COMx` dengan hasil Device Manager:

   ```powershell
   ..\.venv\Scripts\python.exe -m platformio run -e esp32c3-mqtt `
     -t upload --upload-port COMx
   ```

5. Buka serial monitor:

   ```powershell
   ..\.venv\Scripts\python.exe -m platformio device monitor `
     -e esp32c3-mqtt --port COMx --baud 115200
   ```

Jangan unggah environment `esp32c3-mqtt-adc` untuk tes konektivitas biasa.

## 9. Uji koneksi Wi-Fi dan MQTT

Untuk koneksi berhasil, urutannya:

1. Serial menunjukkan board boot.
2. `Wi-Fi connected.` menunjukkan board masuk ke hotspot/router.
3. `MQTT connected.` menunjukkan board mencapai broker dan login diterima.
4. Firmware mengirim retained status `online`; MQTT Will mengirim `offline`
   saat koneksi terputus secara tidak normal.
5. Node-RED menerima status, InfluxDB menyimpan measurement `device_status`,
   dan panel status Grafana memperlihatkannya sesuai filter/rentang waktu.

Default ADC-off **tidak menghasilkan telemetry sensor**. Jadi, status online
tidak sama dengan pembacaan S1–S6. Pada firmware saat ini IP ESP32 tidak dicetak
ke serial; cari lease-nya dari halaman connected clients/DHCP hotspot.

Untuk membuktikan telemetry, diperlukan pembacaan ADC yang nyata. Setelah
konektivitas berhasil, dan hanya ketika pemilik perangkat menyatakan siap
melakukan tes terawasi serta rentang input/gain telah ditinjau, pilih
environment ADC:

```powershell
..\.venv\Scripts\python.exe -m platformio run -e esp32c3-mqtt-adc
..\.venv\Scripts\python.exe -m platformio run -e esp32c3-mqtt-adc `
  -t upload --upload-port COMx
```

Environment ini mengaktifkan ADC; pada boot firmware mencoba kedua ADS1115
(`0x48` dan `0x49`) dan membaca mapping enam kanal. Periksa log raw count,
raw voltage, dan `null` untuk kanal unavailable. Ini bukan tes gas terkalibrasi.
Jangan menjalankan relay, pompa, atau heater MQ-7.

Kriteria telemetry end-to-end:

- topic `coffeenose/U1/telemetry`;
- payload `device_id` dan `unit_id` sama dengan `U1`;
- data perangkat nyata menggunakan `data_origin: "DEVICE"`;
- Node-RED menyatakan accepted/write berhasil;
- record tampak di InfluxDB `coffeenose_raw` / `sensor_telemetry`;
- Grafana dipilih ke origin `DEVICE`, unit `U1`, sample dan rentang waktu yang
  cocok.

Sampai bukti ini dikumpulkan, jangan menyebut konektivitas ESP32, ADC, respons
sensor, atau kalibrasi gas telah tervalidasi.

## 10. Penggunaan harian

Start:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml ps
```

Lihat log per service:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml logs --tail 100 mosquitto
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml logs --tail 100 nodered
```

Stop container tanpa menghapus volume:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml stop
```

`docker compose down` menghapus container/network tetapi mempertahankan named
volumes. **Jangan** menjalankan `down --volumes`; perintah itu menghapus
password broker, flow/credential Node-RED, database, dan konfigurasi Grafana.
Backup volume sebelum rotasi kredensial atau perubahan state.

### Ekspor CSV kanonis (opsional)

Dari root repo, contoh ekspor sample `DEVICE` untuk rentang UTC:

```powershell
node infrastructure/scripts/export-canonical-csv.js `
  --start 2026-12-01T00:00:00Z `
  --stop 2026-12-02T00:00:00Z `
  --sample SAMPLE_ID `
  --origin DEVICE `
  --out .\u1-export.csv
```

Ganti waktu/sample sesuai data. Script membaca read token dari
`infrastructure/.env`, menolak menimpa file output yang sudah ada, dan menulis
kolom sesuai CSV v1. Pilih `--origin SIMULATED` untuk data simulasi; jangan
mencampurnya dengan data DEVICE.

## 11. Troubleshooting

| Gejala | Pemeriksaan |
|---|---|
| Compose menolak file `.env` | Pastikan semua variabel wajib ada dan bukan `CHANGE_ME`; gunakan `--env-file infrastructure/.env`. |
| Mosquitto gagal start karena auth volume | Pastikan `infrastructure_mosquitto_auth` dibuat oleh provisioning script, berisi password file dan ACL, permission `0600`; jangan hapus/recreate volume lama. |
| Anonymous MQTT ditolak | Ini perilaku yang diharapkan; gunakan akun dan topic yang diizinkan. |
| Login U1 berhasil tetapi publish tidak diterima | Pastikan username `coffeenose-u1`, device ID `U1`, ACL exact topic U1, dan broker sudah direstart setelah perubahan auth. |
| Node-RED MQTT node disconnected | Periksa service `mosquitto`, broker host `mosquitto:1883` di container, credential `nodered.ingest`, dan status node setelah Deploy. |
| Grafana kosong | Filter default adalah `SIMULATED`; pilih origin yang benar, device/sample, rentang waktu, lalu cek datasource health. |
| ESP32 terhubung Wi-Fi tetapi MQTT gagal | Broker masih loopback-only atau firewall/Docker binding memblokir; cek host LAN IP, port 1883, topic ACL, device IP, dan isolasi client hotspot. |
| `localhost` dipakai dari ESP32 | Ganti dengan alamat IPv4 laptop yang dapat dicapai board. `localhost` berarti ESP32 itu sendiri. |
| COM tidak muncul di PlatformIO | Tutup program serial lain, coba kabel data/USB lain, cek Device Manager dan driver USB, lalu jalankan `platformio device list`. |
| Build berhasil tetapi device tidak upload | Profil board masih generik C3; cocokkan board/bootloader/USB sesuai dokumentasi board yang dipakai. Compile bukan bukti upload. |
| Nilai sensor kosong atau nol | ADC mungkin masih off; unavailable harus null. Zero hanya valid bila konversi berhasil. Jangan simpulkan konsentrasi gas. |

## 12. Opsional: aplikasi legacy

Backend FastAPI/SQLite dan React hanya untuk mereproduksi prototype lama, bukan
jalur utama ESP32:

```powershell
# Backend legacy, dari root
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload

# Dashboard React legacy, terminal terpisah
Set-Location dashboard
npm install
Copy-Item .env.example .env
npm run dev
```

React legacy membaca HTTP API FastAPI dan tidak terhubung ke MQTT, InfluxDB,
atau dashboard target. CSV legacy terbatas pada halaman API yang termuat
(maksimum 100 baris); gunakan exporter kanonis untuk CSV v1 target.

## 13. Checklist penerimaan setup

- [ ] `.env`, Mosquitto password file, dan firmware secrets disimpan lokal dan
  tidak masuk Git.
- [ ] Auth volume Mosquitto tersedia; anonymous access nonaktif.
- [ ] Node-RED menggunakan credential `nodered.ingest` yang tersimpan terenkripsi.
- [ ] Compose menampilkan keempat service berjalan; Node-RED healthy.
- [ ] Grafana datasource sehat dan dashboard CoffeeNose tampil.
- [ ] Test SIMULATED jelas diberi provenance SIMULATED.
- [ ] Untuk LAN: host binding spesifik, firewall hanya dari IP ESP32, tiada
  port-forward internet, dan akses loopback tetap berfungsi.
- [ ] Untuk perangkat: upload ADC-off, serial membuktikan Wi-Fi dan MQTT
  connected, lalu status U1 muncul di Node-RED/InfluxDB/Grafana.
- [ ] ADC/sensor hanya diuji pada tahap terpisah setelah readiness dan batas
  listrik ditinjau; tidak ada klaim ppm tanpa kalibrasi.

## 14. Referensi

- [Arsitektur](docs/architecture.md)
- [Kontrak data dan CSV v1](docs/data-contract.md)
- [Spesifikasi MQTT](docs/mqtt-specification.md)
- [Schema InfluxDB](docs/influxdb-schema.md)
- [Flow Node-RED](docs/nodered-flows.md)
- [Dashboard Grafana](docs/grafana-dashboard-specification.md)
- [Hardware checklist](docs/hardware/hardware-verification-checklist.md)
- [README infrastruktur](infrastructure/README.md)
- [README firmware](firmware/README.md)
- [Progress dan bukti runtime](docs/progress.md)
