// CoffeeNose - versi SERIAL SAJA (tanpa Wi-Fi dan MQTT).
// Untuk tes alat + dashboard lewat kabel USB dan bridge.py.
// Sketch Rifki tetap dipakai untuk jalur Wi-Fi/MQTT.
//
// Library: Adafruit ADS1X15 (Library Manager)
// Board: ESP32C3 Dev Module, "USB CDC On Boot" = Enabled
// Serial Monitor TIDAK boleh terbuka saat bridge.py jalan.

#include <Wire.h>
#include <Adafruit_ADS1X15.h>

const int RELAY_PIN = 10;           // GPIO10, aktif HIGH
const char* UNIT_ID   = "U1";
const char* SAMPLE_ID = "FRESH-U1-20261211-01";  // ganti per sampel
const char* LABEL     = "FRESH";                 // FRESH / AGING / STALE
const int   CYCLE_NO  = 1;

Adafruit_ADS1115 ads1;  // 0x48: s1..s4
Adafruit_ADS1115 ads2;  // 0x49: s5..s6
bool ads1_ok = false, ads2_ok = false;

void tryInitAds() {
  Wire.setClock(10000);
  if (!ads1_ok && ads1.begin(0x48)) { ads1_ok = true; ads1.setGain(GAIN_ONE); Wire.setClock(10000); }
  if (!ads2_ok && ads2.begin(0x49)) { ads2_ok = true; ads2.setGain(GAIN_ONE); Wire.setClock(10000); }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);     // relay pompa, mati saat start; logika nyala per fase menyusul
  Wire.begin(6, 7, 10000);          // SDA=GPIO6, SCL=GPIO7 (10 kHz untuk level shifter PCB)
  tryInitAds();
  if (!ads1_ok || !ads2_ok) Serial.println("PERINGATAN: ADS1115 tidak terdeteksi");
}

// Kanal yang ADC-nya tidak terdeteksi dikirim null, bukan 0.
void addCh(char* buf, size_t n, const char* name, bool ok, Adafruit_ADS1115& ads, int ch) {
  size_t len = strlen(buf);
  if (ok) snprintf(buf + len, n - len, "\"%s\":%.4f,", name, ads.computeVolts(ads.readADC_SingleEnded(ch)));
  else    snprintf(buf + len, n - len, "\"%s\":null,", name);
}

void loop() {
  if (!ads1_ok || !ads2_ok) tryInitAds();
  char p[300];
  snprintf(p, sizeof(p),
    "{\"unit_id\":\"%s\",\"sample_id\":\"%s\",\"label\":\"%s\",\"cycle_no\":%d,\"phase\":\"BASELINE\",",
    UNIT_ID, SAMPLE_ID, LABEL, CYCLE_NO);
  addCh(p, sizeof(p), "s1", ads1_ok, ads1, 0);
  addCh(p, sizeof(p), "s2", ads1_ok, ads1, 1);
  addCh(p, sizeof(p), "s3", ads1_ok, ads1, 2);
  addCh(p, sizeof(p), "s4", ads1_ok, ads1, 3);
  addCh(p, sizeof(p), "s5", ads2_ok, ads2, 0);
  addCh(p, sizeof(p), "s6", ads2_ok, ads2, 1);
  p[strlen(p) - 1] = '}';           // ganti koma terakhir
  Serial.println(p);
  delay(1000);
}
