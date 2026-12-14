// Pemindai I2C: mencari ADS1115 (harus 0x48 dan 0x49) di beberapa pasangan pin.
// Board: ESP32C3 Dev Module, USB CDC On Boot = Enabled. Serial Monitor 115200.
#include <Wire.h>

struct Pair { int sda, scl; };
Pair pairs[] = { {6, 7}, {8, 9}, {4, 5}, {0, 1}, {2, 3} };

void scanPair(int sda, int scl) {
  Wire.end();
  Wire.begin(sda, scl);
  delay(50);
  int found = 0;
  Serial.printf("SDA=GPIO%d SCL=GPIO%d : ", sda, scl);
  for (uint8_t a = 1; a < 127; a++) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) { Serial.printf("0x%02X ", a); found++; }
  }
  if (!found) Serial.print("tidak ada perangkat");
  Serial.println();
}

void setup() {
  Serial.begin(115200);
  delay(2000);
}

void loop() {
  Serial.println("--- SCAN I2C ---");
  for (auto& p : pairs) scanPair(p.sda, p.scl);
  delay(5000);
}
