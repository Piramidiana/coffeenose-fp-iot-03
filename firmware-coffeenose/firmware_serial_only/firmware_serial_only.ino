// CoffeeNose - versi SERIAL SAJA (tanpa Wi-Fi dan MQTT), siklus dimulai dengan TOMBOL.
// Untuk tes alat + dashboard lewat kabel USB dan bridge.py.
//
// Cara kerja:
//   - Alat menyala dalam fase IDLE (pompa mati, menunggu).
//   - Tekan tombol BOOT (di ESP32) sekali: siklus dimulai.
//       BASELINE 60 s (pompa nyala, udara bersih) -> SAMPLING 60 s (pompa nyala) -> RECOVERY 90 s (pompa nyala)
//   - Selesai RECOVERY, alat kembali ke IDLE dan menunggu tombol lagi. cycle_no naik satu.
//   - Tekan tombol saat siklus berjalan: siklus DIBATALKAN, pompa mati, kembali ke IDLE.
//     cycle_no naik satu (siklus yang dibatalkan tandai "Ulang" di lembar catatan).
//
// Library: Adafruit ADS1X15 (Library Manager)
// Board: ESP32C3 Dev Module, "USB CDC On Boot" = Enabled, Upload Speed 115200
// Serial Monitor TIDAK boleh terbuka saat bridge.py jalan.

#include <Wire.h>
#include <Adafruit_ADS1X15.h>

// ---------- ISI SESUAI SAMPEL ----------
const char* UNIT_ID   = "U1";
const char* SAMPLE_ID = "FRESH-U1-20261215-01";  // KELAS-UNIT-TANGGAL-URUTAN
const char* LABEL     = "FRESH";                 // FRESH / AGING / STALE (harus sama dengan SAMPLE_ID)
const int   SIKLUS_AWAL = 1;                     // nomor siklus pertama sesi ini

// ---------- PENGATURAN ALAT ----------
const int  RELAY_PIN   = 10;      // GPIO10, aktif HIGH
const int  TOMBOL_PIN  = 9;       // tombol BOOT di ESP32 (ditekan = LOW)
const bool POMPA_AKTIF = true;    // false = siklus jalan tapi pompa tidak pernah dinyalakan
const bool UJI_RELAY   = false;   // true = saat start relay klik 2x (awasi pompa)

// ---------- LAMA FASE (milidetik) ----------
const unsigned long DUR_BASELINE = 60000UL;
const unsigned long DUR_SAMPLING = 60000UL;
const unsigned long DUR_RECOVERY = 90000UL;

enum Fase { F_IDLE, F_BASELINE, F_SAMPLING, F_RECOVERY };
const char* NAMA_FASE[] = { "IDLE", "BASELINE", "SAMPLING", "RECOVERY" };

Adafruit_ADS1115 ads1;  // 0x48: s1..s4
Adafruit_ADS1115 ads2;  // 0x49: s5..s6
bool ads1_ok = false, ads2_ok = false;

Fase fase = F_IDLE;
unsigned long mulaiFase = 0;
unsigned long terakhirKirim = 0;
int noSiklus = SIKLUS_AWAL;

bool tombolSebelumnya = false;
unsigned long waktuTombol = 0;

void tryInitAds() {
  Wire.setClock(10000);
  if (!ads1_ok && ads1.begin(0x48)) { ads1_ok = true; ads1.setGain(GAIN_TWOTHIRDS); Wire.setClock(10000); } // ±6.144V agar s2 (MQ-3, RL=200k) tidak mentok 4.096V
  if (!ads2_ok && ads2.begin(0x49)) { ads2_ok = true; ads2.setGain(GAIN_ONE); Wire.setClock(10000); }
}

void setPompa(bool nyala) {
  digitalWrite(RELAY_PIN, (nyala && POMPA_AKTIF) ? HIGH : LOW);
}

void pindahFase(Fase f) {
  fase = f;
  mulaiFase = millis();
  setPompa(f != F_IDLE);
}

void mulaiSamplingDariDashboard() {
  if (fase != F_IDLE) {
    Serial.println("CONTROL_BUSY");
    return;
  }
  if (!ads1_ok || !ads2_ok) {
    Serial.println("CONTROL_ADC_UNAVAILABLE");
    return;
  }
  pindahFase(F_BASELINE);
  Serial.println("CONTROL_STARTED");
}

void prosesPerintahSerial() {
  static char command[24];
  static size_t length = 0;
  while (Serial.available() > 0) {
    const char incoming = static_cast<char>(Serial.read());
    if (incoming == '\r') continue;
    if (incoming == '\n') {
      command[length] = '\0';
      length = 0;
      if (strcmp(command, "START") == 0) mulaiSamplingDariDashboard();
      continue;
    }
    if (length + 1 < sizeof(command)) command[length++] = incoming;
    else length = 0;
  }
}

void ujiRelay() {
  for (int i = 0; i < 2; i++) {
    digitalWrite(RELAY_PIN, HIGH); delay(1500);
    digitalWrite(RELAY_PIN, LOW);  delay(1500);
  }
}

// Mengembalikan true satu kali setiap tombol ditekan (dengan debounce 200 ms).
bool tombolDitekan() {
  bool sekarangTekan = (digitalRead(TOMBOL_PIN) == LOW);
  bool hasil = false;
  if (sekarangTekan && !tombolSebelumnya && millis() - waktuTombol > 200) {
    hasil = true;
    waktuTombol = millis();
  }
  tombolSebelumnya = sekarangTekan;
  return hasil;
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);     // pompa mati saat start
  pinMode(TOMBOL_PIN, INPUT_PULLUP);
  Wire.begin(6, 7, 10000);          // SDA=GPIO6, SCL=GPIO7 (10 kHz untuk level shifter PCB)
  tryInitAds();
  if (!ads1_ok || !ads2_ok) Serial.println("PERINGATAN: ADS1115 tidak terdeteksi");
  if (UJI_RELAY && POMPA_AKTIF) ujiRelay();
}

// Kanal yang ADC-nya tidak terdeteksi dikirim null, bukan 0.
void addCh(char* buf, size_t n, const char* name, bool ok, Adafruit_ADS1115& ads, int ch) {
  size_t len = strlen(buf);
  if (ok) snprintf(buf + len, n - len, "\"%s\":%.4f,", name, ads.computeVolts(ads.readADC_SingleEnded(ch)));
  else    snprintf(buf + len, n - len, "\"%s\":null,", name);
}

void aturFase() {
  unsigned long sekarang = millis();
  bool tekan = tombolDitekan();

  if (fase == F_IDLE) {
    if (tekan) {
      if (ads1_ok && ads2_ok) pindahFase(F_BASELINE);
      else Serial.println("PERINGATAN: ADS1115 belum terdeteksi, siklus tidak dimulai");
    }
    return;
  }

  // Sedang siklus: tombol = batalkan
  if (tekan) {
    noSiklus++;
    pindahFase(F_IDLE);
    return;
  }

  switch (fase) {
    case F_BASELINE:
      if (sekarang - mulaiFase >= DUR_BASELINE) pindahFase(F_SAMPLING);
      break;
    case F_SAMPLING:
      if (sekarang - mulaiFase >= DUR_SAMPLING) pindahFase(F_RECOVERY);
      break;
    case F_RECOVERY:
      if (sekarang - mulaiFase >= DUR_RECOVERY) {
        noSiklus++;                    // siklus ini selesai
        pindahFase(F_IDLE);            // tunggu tombol untuk siklus berikutnya
      }
      break;
    default:
      break;
  }
}

void loop() {
  if (!ads1_ok || !ads2_ok) tryInitAds();
  prosesPerintahSerial();
  aturFase();

  unsigned long sekarang = millis();
  if (sekarang - terakhirKirim < 1000) { delay(5); return; }
  terakhirKirim = sekarang;

  char p[300];
  snprintf(p, sizeof(p),
    "{\"unit_id\":\"%s\",\"sample_id\":\"%s\",\"label\":\"%s\",\"cycle_no\":%d,\"phase\":\"%s\",",
    UNIT_ID, SAMPLE_ID, LABEL, noSiklus, NAMA_FASE[fase]);
  addCh(p, sizeof(p), "s1", ads1_ok, ads1, 0);
  addCh(p, sizeof(p), "s2", ads1_ok, ads1, 1);
  addCh(p, sizeof(p), "s3", ads1_ok, ads1, 2);
  addCh(p, sizeof(p), "s4", ads1_ok, ads1, 3);
  addCh(p, sizeof(p), "s5", ads2_ok, ads2, 0);
  addCh(p, sizeof(p), "s6", ads2_ok, ads2, 1);
  p[strlen(p) - 1] = '}';           // ganti koma terakhir
  Serial.println(p);
}
