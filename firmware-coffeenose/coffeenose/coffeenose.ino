// CoffeeNose U1 - versi perbaikan dari sketch Rifki.
// Perubahan:
//  - Tidak macet lagi kalau Wi-Fi/MQTT belum ada: data tetap keluar di Serial tiap 1 detik.
//  - Kanal ADC yang tidak terdeteksi dikirim null (bukan 0).
//  - co2_ppm, temp_c, rh_pct tidak dikirim (PCB tidak punya sensornya).
//  - Wi-Fi dan password dipindah ke config.h.
//  - sample_id / label / phase diatur di bagian "ATUR PER SAMPEL".
// Library: Adafruit ADS1X15, PubSubClient.
// Board: ESP32C3 Dev Module, USB CDC On Boot = Enabled.

#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_ADS1X15.h>
#include "config.h"   // ssid, password, mqtt_server

// ========== ATUR PER SAMPEL ==========
const char* UNIT_ID   = "U1";
const char* SAMPLE_ID = "FRESH-U1-20261211-01";
const char* LABEL     = "FRESH";      // FRESH / AGING / STALE
const int   CYCLE_NO  = 1;
const char* PHASE     = "BASELINE";   // IDLE / BASELINE / SAMPLING / RECOVERY
// =====================================

const char* MQTT_TOPIC = "coffeenose/U1/data";
const int   RELAY_PIN  = 10;          // GPIO10, aktif HIGH
const unsigned long SAMPLE_MS = 1000;
const unsigned long RETRY_MS  = 5000;

WiFiClient espClient;
PubSubClient client(espClient);
Adafruit_ADS1115 ads1;  // 0x48: s1..s4
Adafruit_ADS1115 ads2;  // 0x49: s5..s6
bool ads1_ok = false, ads2_ok = false;
unsigned long lastSample = 0, lastRetry = 0;
bool wasWifi = false;

void addCh(char* buf, size_t n, const char* name, bool ok, Adafruit_ADS1115& ads, int ch, bool last) {
  size_t len = strlen(buf);
  if (ok) snprintf(buf + len, n - len, "\"%s\":%.4f%s", name, ads.computeVolts(ads.readADC_SingleEnded(ch)), last ? "" : ",");
  else    snprintf(buf + len, n - len, "\"%s\":null%s", name, last ? "" : ",");
}

void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);           // relay pompa, mati saat start; logika nyala per fase menyusul
  Serial.println("RELAY OFF");

  Wire.begin(6, 7);                       // SDA=GPIO6, SCL=GPIO7
  if (ads1.begin(0x48)) { ads1_ok = true; ads1.setGain(GAIN_ONE); }
  if (ads2.begin(0x49)) { ads2_ok = true; ads2.setGain(GAIN_ONE); }
  if (!ads1_ok) Serial.println("PERINGATAN: ADS1115 0x48 tidak terdeteksi (s1-s4 = null)");
  if (!ads2_ok) Serial.println("PERINGATAN: ADS1115 0x49 tidak terdeteksi (s5-s6 = null)");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);             // tidak menunggu, loop tetap jalan
  client.setServer(mqtt_server, 1883);
}

void loop() {
  unsigned long now = millis();

  // Wi-Fi + MQTT: coba sambung berkala, tanpa memblokir pembacaan sensor
  bool wifiNow = (WiFi.status() == WL_CONNECTED);
  if (wifiNow != wasWifi) {
    Serial.println(wifiNow ? "WiFi terhubung" : "WiFi terputus");
    wasWifi = wifiNow;
  }
  if (wifiNow && !client.connected() && now - lastRetry >= RETRY_MS) {
    lastRetry = now;
    if (client.connect("ESP32_CoffeeNose_U1")) Serial.println("MQTT terhubung");
    else { Serial.print("MQTT gagal, kode="); Serial.println(client.state()); }
  }
  if (client.connected()) client.loop();

  if (now - lastSample < SAMPLE_MS) return;
  lastSample = now;

  char p[360];
  snprintf(p, sizeof(p),
    "{\"unit_id\":\"%s\",\"sample_id\":\"%s\",\"label\":\"%s\",\"cycle_no\":%d,\"phase\":\"%s\",",
    UNIT_ID, SAMPLE_ID, LABEL, CYCLE_NO, PHASE);
  addCh(p, sizeof(p), "s1", ads1_ok, ads1, 0, false);
  addCh(p, sizeof(p), "s2", ads1_ok, ads1, 1, false);
  addCh(p, sizeof(p), "s3", ads1_ok, ads1, 2, false);
  addCh(p, sizeof(p), "s4", ads1_ok, ads1, 3, false);
  addCh(p, sizeof(p), "s5", ads2_ok, ads2, 0, false);
  addCh(p, sizeof(p), "s6", ads2_ok, ads2, 1, true);
  strncat(p, "}", sizeof(p) - strlen(p) - 1);

  Serial.println(p);
  if (client.connected()) client.publish(MQTT_TOPIC, p);
}
