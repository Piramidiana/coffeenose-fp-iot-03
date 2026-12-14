#include <Arduino.h>
#include <ArduinoJson.h>
#include <MQTT.h>
#include <WiFi.h>
#include <time.h>
#include <sys/time.h>
#include <Wire.h>
#include <Adafruit_ADS1X15.h>

#ifndef COFFEENOSE_ENABLE_ADC
#define COFFEENOSE_ENABLE_ADC 0
#endif

#if __has_include("coffeenose_secrets.h")
#include "coffeenose_secrets.h"
#else
#define COFFEENOSE_WIFI_SSID ""
#define COFFEENOSE_WIFI_PASSWORD ""
#define COFFEENOSE_MQTT_HOST ""
#define COFFEENOSE_MQTT_PORT 1883
#define COFFEENOSE_MQTT_USERNAME ""
#define COFFEENOSE_MQTT_PASSWORD ""
#define COFFEENOSE_DEVICE_ID ""
#define COFFEENOSE_SAMPLE_ID ""
#endif

namespace {
constexpr uint8_t kQueueCapacity = 8;
constexpr size_t kPayloadCapacity = 768;
constexpr uint32_t kWifiRetryMs = 10000;
constexpr uint32_t kBackoffMaxMs = 60000;
constexpr uint32_t kSampleIntervalMs = 1000;
constexpr char kAllowedPhases[][10] = {"IDLE", "BASELINE", "SAMPLING", "RECOVERY", "ERROR"};
constexpr int kI2cSdaPin = 6;
constexpr int kI2cSclPin = 7;

struct TelemetryRecord {
  uint32_t cycleNo;
  const char* phase;
  bool available[6];
  bool countsAvailable[6];
  float volts[6];
  int16_t counts[6];
};

struct QueuedPayload {
  char topic[128];
  char json[kPayloadCapacity];
  bool retained;
};

WiFiClient network;
MQTTClient mqtt(kPayloadCapacity);
QueuedPayload queue[kQueueCapacity];
uint8_t queueHead = 0;
uint8_t queueSize = 0;
uint64_t bootNonce = 0;
uint32_t nextCycle = 0;
uint32_t nextWifiAttempt = 0;
uint32_t nextMqttAttempt = 0;
uint32_t nextSampleAt = 0;
uint32_t mqttBackoffMs = 1000;
bool statusOnlinePublished = false;
bool timeConfigured = false;
bool wifiConnectedLogged = false;
bool adcReady[2] = {false, false};
bool i2cReady = false;
Adafruit_ADS1115 ads48;
Adafruit_ADS1115 ads49;
#if COFFEENOSE_ENABLE_ADC
struct SensorChannelConfig {
  const char* sensorModel;
  uint8_t adcIndex;
  uint8_t adcAddress;
  uint8_t adcChannel;
  uint32_t loadResistanceOhms;
};

// Design/user mapping metadata only. RL is not used for concentration or
// calibration calculations; physical population and wiring remain unverified.
constexpr SensorChannelConfig kSensorChannels[6] = {
    {"MQ-135", 0, 0x48, 0, 10000},
    {"MQ-3",   0, 0x48, 1, 200000},
    {"MQ-2",   0, 0x48, 2, 20000},
    {"MQ-7",   0, 0x48, 3, 10000},
    {"MQ-4",   1, 0x49, 0, 10000},
    {"MQ-8",   1, 0x49, 1, 10000},
};
#endif
char willPayload[kPayloadCapacity];
char statusTopic[128];

bool validId(const char* value) {
  if (!value || !*value || strlen(value) > 64) return false;
  for (const char* p = value; *p; ++p) {
    if (!( (*p >= 'A' && *p <= 'Z') || (*p >= 'a' && *p <= 'z') ||
           (*p >= '0' && *p <= '9') || *p == '_' || *p == '-')) return false;
  }
  return true;
}

bool validPhase(const char* value) {
  for (const auto& phase : kAllowedPhases) {
    if (strcmp(value, phase) == 0) return true;
  }
  return false;
}

bool utcTimestamp(char* output, size_t size) {
  struct timeval now {};
  if (gettimeofday(&now, nullptr) != 0 || now.tv_sec < 1700000000) {
    return false;  // NTP has not established a credible UTC clock.
  }
  struct tm utc {};
  gmtime_r(&now.tv_sec, &utc);
  char base[24];
  if (strftime(base, sizeof(base), "%Y-%m-%dT%H:%M:%S", &utc) == 0) return false;
  const int written = snprintf(output, size, "%s.%06ldZ", base,
                               static_cast<long>(now.tv_usec));
  return written > 0 && static_cast<size_t>(written) < size;
}

bool append(const char* topic, JsonDocument& document, bool retained) {
  if (queueSize == kQueueCapacity) {
    Serial.println("MQTT queue full; dropping newest message (bounded RAM queue).");
    return false;
  }
  const uint8_t slot = (queueHead + queueSize) % kQueueCapacity;
  QueuedPayload& entry = queue[slot];
  if (strlen(topic) >= sizeof(entry.topic)) return false;
  strlcpy(entry.topic, topic, sizeof(entry.topic));
  const size_t length = serializeJson(document, entry.json, sizeof(entry.json));
  if (length == 0 || length >= sizeof(entry.json)) {
    Serial.println("MQTT serialization failed; message not queued.");
    return false;
  }
  entry.retained = retained;
  ++queueSize;
  return true;
}

bool queueStatus(const char* availability, const char* timestamp) {
  char topic[128];
  snprintf(topic, sizeof(topic), "coffeenose/%s/status", COFFEENOSE_DEVICE_ID);
  StaticJsonDocument<256> payload;
  payload["schema_version"] = "1.0";
  payload["device_id"] = COFFEENOSE_DEVICE_ID;
  payload["timestamp_iso"] = timestamp;
  payload["availability"] = availability;
  payload["phase"] = "IDLE";
  payload["firmware_version"] = "0.1.0";
  return append(topic, payload, true);
}

bool queueTelemetry(const TelemetryRecord& record) {
  if (!validPhase(record.phase)) return false;
  char timestamp[32];
  if (!utcTimestamp(timestamp, sizeof(timestamp))) {
    Serial.println("Telemetry held: UTC time is not synchronized.");
    return false;
  }
  char topic[128];
  char messageId[96];
  snprintf(topic, sizeof(topic), "coffeenose/%s/telemetry", COFFEENOSE_DEVICE_ID);
  snprintf(messageId, sizeof(messageId), "%s-%016llx-%lu", COFFEENOSE_DEVICE_ID,
           static_cast<unsigned long long>(bootNonce),
           static_cast<unsigned long>(record.cycleNo));

  StaticJsonDocument<640> payload;
  payload["schema_version"] = "1.0";
  payload["device_id"] = COFFEENOSE_DEVICE_ID;
  payload["timestamp_iso"] = timestamp;
  payload["unit_id"] = COFFEENOSE_DEVICE_ID;
  payload["sample_id"] = COFFEENOSE_SAMPLE_ID;
  payload["label"] = nullptr;
  payload["cycle_no"] = record.cycleNo;
  payload["phase"] = record.phase;
  static const char* channels[] = {"s1", "s2", "s3", "s4", "s5", "s6"};
  for (uint8_t i = 0; i < 6; ++i) {
    if (record.available[i] && isfinite(record.volts[i])) payload[channels[i]] = record.volts[i];
    else payload[channels[i]] = nullptr;
  }
  payload["co2_ppm"] = nullptr;
  payload["temp_c"] = nullptr;
  payload["rh_pct"] = nullptr;
  payload["data_origin"] = "DEVICE";
  payload["message_id"] = messageId;
  JsonObject counts = payload.createNestedObject("adc_counts");
  for (uint8_t i = 0; i < 6; ++i) {
    if (record.countsAvailable[i]) counts[channels[i]] = record.counts[i];
    else counts[channels[i]] = nullptr;
  }
  return append(topic, payload, false);
}

void configureWill() {
  char timestamp[32];
  if (!utcTimestamp(timestamp, sizeof(timestamp))) {
    // A Will cannot query the device clock at broker-observed disconnect time.
    // The status consumer must use its own observation timestamp for offline.
    strlcpy(timestamp, "1970-01-01T00:00:00Z", sizeof(timestamp));
  }
  StaticJsonDocument<256> payload;
  payload["schema_version"] = "1.0";
  payload["device_id"] = COFFEENOSE_DEVICE_ID;
  payload["timestamp_iso"] = timestamp;
  payload["availability"] = "offline";
  payload["phase"] = "ERROR";
  payload["firmware_version"] = "0.1.0";
  serializeJson(payload, willPayload, sizeof(willPayload));
  snprintf(statusTopic, sizeof(statusTopic), "coffeenose/%s/status", COFFEENOSE_DEVICE_ID);
  mqtt.setWill(statusTopic, willPayload, true, 1);
}

void startWifi() {
  if (strlen(COFFEENOSE_WIFI_SSID) == 0 || strlen(COFFEENOSE_DEVICE_ID) == 0 ||
      strlen(COFFEENOSE_SAMPLE_ID) == 0 || strlen(COFFEENOSE_MQTT_HOST) == 0) {
    Serial.println("Network disabled: configure Wi-Fi, broker, device ID and sample ID in untracked secrets header.");
    return;
  }
  WiFi.mode(WIFI_STA);
  WiFi.begin(COFFEENOSE_WIFI_SSID, COFFEENOSE_WIFI_PASSWORD);
  nextWifiAttempt = millis() + kWifiRetryMs;
  Serial.println("Connecting to configured Wi-Fi (credentials not logged).");
}

void connectMqtt() {
  if (WiFi.status() != WL_CONNECTED || mqtt.connected()) return;
  const uint32_t now = millis();
  if (static_cast<int32_t>(now - nextMqttAttempt) < 0) return;
  nextMqttAttempt = now + mqttBackoffMs + (esp_random() % 1000);
  char clientId[96];
  snprintf(clientId, sizeof(clientId), "coffeenose-%s", COFFEENOSE_DEVICE_ID);
  configureWill();
  Serial.printf("Connecting MQTT to configured broker as %s.\n", clientId);
  const bool hasAuth = strlen(COFFEENOSE_MQTT_USERNAME) > 0;
  const bool connected = hasAuth
      ? mqtt.connect(clientId, COFFEENOSE_MQTT_USERNAME, COFFEENOSE_MQTT_PASSWORD)
      : mqtt.connect(clientId);
  if (!connected) {
    mqttBackoffMs = min(mqttBackoffMs * 2, kBackoffMaxMs);
    Serial.printf("MQTT connect failed; retry backoff %lu ms.\n",
                  static_cast<unsigned long>(mqttBackoffMs));
    return;
  }
  mqttBackoffMs = 1000;
  statusOnlinePublished = false;
  Serial.println("MQTT connected.");
}

void publishQueue() {
  if (!mqtt.connected()) return;
  while (queueSize > 0) {
    QueuedPayload& entry = queue[queueHead];
    if (!mqtt.publish(entry.topic, entry.json, entry.retained, 1)) {
      Serial.println("MQTT publish failed; queued message retained for retry.");
      return;
    }
    Serial.printf("MQTT published %s (%s).\n", entry.topic,
                  entry.retained ? "retained" : "not retained");
    queueHead = (queueHead + 1) % kQueueCapacity;
    --queueSize;
  }
}

void serviceNetwork() {
  const uint32_t now = millis();
  if (WiFi.status() != WL_CONNECTED &&
      static_cast<int32_t>(now - nextWifiAttempt) >= 0 &&
      strlen(COFFEENOSE_WIFI_SSID) > 0) {
    wifiConnectedLogged = false;
    Serial.println("Wi-Fi disconnected; retrying.");
    WiFi.disconnect();
    WiFi.begin(COFFEENOSE_WIFI_SSID, COFFEENOSE_WIFI_PASSWORD);
    nextWifiAttempt = now + kWifiRetryMs;
    statusOnlinePublished = false;
  }
  if (WiFi.status() == WL_CONNECTED && !wifiConnectedLogged) {
    wifiConnectedLogged = true;
    Serial.println("Wi-Fi connected.");
  }
  if (WiFi.status() == WL_CONNECTED && !timeConfigured) {
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
    timeConfigured = true;
    Serial.println("Wi-Fi connected; waiting for UTC clock synchronization.");
  }
  connectMqtt();
  if (mqtt.connected() && !statusOnlinePublished) {
    char timestamp[32];
    if (utcTimestamp(timestamp, sizeof(timestamp)) && queueStatus("online", timestamp)) {
      publishQueue();
      statusOnlinePublished = true;
      Serial.println("Retained online status queued; offline LWT configured.");
    }
  }
  publishQueue();
  mqtt.loop();
}
}  // namespace

#if COFFEENOSE_ENABLE_ADC
// This path is compile-time disabled in the default PlatformIO profile.
// The user confirms design conformity; enable only after explicit test
// readiness and review of analog input limits and GAIN_ONE safety.
void initializeAdcs() {
  if (!Wire.begin(kI2cSdaPin, kI2cSclPin)) {
    i2cReady = false;
    adcReady[0] = false;
    adcReady[1] = false;
    Serial.println("I2C initialization failed on configured GPIO6/GPIO7; ADC channels remain null.");
    return;
  }
  i2cReady = true;
  // Both ADS1115 instances share the one initialized ESP32-C3 I2C bus.
  adcReady[0] = ads48.begin(0x48, &Wire);
  adcReady[1] = ads49.begin(0x49, &Wire);
  if (adcReady[0]) ads48.setGain(GAIN_ONE);
  if (adcReady[1]) ads49.setGain(GAIN_ONE);
  Serial.printf("ADS1115 address ACK at source-config addresses: 0x48=%s 0x49=%s\n",
                adcReady[0] ? "yes" : "no", adcReady[1] ? "yes" : "no");
}

bool adcResponds(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

void sampleAdcs() {
  const uint32_t now = millis();
  if (static_cast<int32_t>(now - nextSampleAt) < 0) return;
  nextSampleAt = now + kSampleIntervalMs;

  TelemetryRecord record{};
  record.cycleNo = ++nextCycle;
  record.phase = "SAMPLING";
  bool initializationAttempted[2] = {false, false};
  for (uint8_t i = 0; i < 6; ++i) {
    const SensorChannelConfig& channel = kSensorChannels[i];
    const uint8_t selectedAdc = channel.adcIndex;
    if (!i2cReady) {
      Serial.printf("ADC sensor=%s address=0x%02X A%u unavailable; telemetry null\n",
                    channel.sensorModel, channel.adcAddress, channel.adcChannel);
      continue;
    }
    if (!adcReady[selectedAdc] && !initializationAttempted[selectedAdc]) {
      initializationAttempted[selectedAdc] = true;
      adcReady[selectedAdc] = selectedAdc == 0
          ? ads48.begin(channel.adcAddress, &Wire)
          : ads49.begin(channel.adcAddress, &Wire);
      if (adcReady[selectedAdc]) {
        if (selectedAdc == 0) ads48.setGain(GAIN_ONE);
        else ads49.setGain(GAIN_ONE);
      }
    }
    if (!adcReady[selectedAdc] || !adcResponds(channel.adcAddress)) {
      adcReady[selectedAdc] = false;
      Serial.printf("ADC sensor=%s address=0x%02X A%u unavailable; telemetry null\n",
                    channel.sensorModel, channel.adcAddress, channel.adcChannel);
      continue;
    }
    const int16_t count = selectedAdc == 0
        ? ads48.readADC_SingleEnded(channel.adcChannel)
        : ads49.readADC_SingleEnded(channel.adcChannel);
    // A zero count is a valid conversion. The ACK checks on both sides catch
    // a bus/device loss; the library itself has no explicit conversion error.
    if (count < 0 || !adcResponds(channel.adcAddress)) {
      adcReady[selectedAdc] = false;
      Serial.printf("ADC sensor=%s address=0x%02X A%u conversion unavailable; telemetry null\n",
                    channel.sensorModel, channel.adcAddress, channel.adcChannel);
      continue;
    }
    const float volts = selectedAdc == 0
        ? ads48.computeVolts(count) : ads49.computeVolts(count);
    if (!isfinite(volts)) {
      Serial.printf("ADC sensor=%s address=0x%02X A%u non-finite conversion; telemetry null\n",
                    channel.sensorModel, channel.adcAddress, channel.adcChannel);
      continue;
    }
    record.available[i] = true;
    record.countsAvailable[i] = true;
    record.counts[i] = count;
    record.volts[i] = volts;
    Serial.printf("ADC sensor=%s address=0x%02X A%u raw=%d voltage=%.6f V\n",
                  channel.sensorModel, channel.adcAddress, channel.adcChannel,
                  count, static_cast<double>(volts));
  }
  queueTelemetry(record);
}
#endif

// Retained as the validated software submission seam for host/integration use.
bool coffeeNoseSubmitVerifiedTelemetry(const float volts[6], const bool available[6],
                                       const char* phase) {
  if (!validId(COFFEENOSE_DEVICE_ID) || !validId(COFFEENOSE_SAMPLE_ID) ||
      !volts || !available || !phase || !validPhase(phase)) return false;
  TelemetryRecord record{};
  record.cycleNo = ++nextCycle;
  record.phase = phase;
  for (uint8_t i = 0; i < 6; ++i) {
    record.available[i] = available[i];
    record.volts[i] = volts[i];
    record.countsAvailable[i] = false;
    if (available[i] && !isfinite(volts[i])) return false;
  }
  return queueTelemetry(record);
}

void setup() {
  Serial.begin(115200);
  const uint32_t start = millis();
  while (!Serial && millis() - start < 3000) delay(10);
  Serial.println("\nCoffeeNose ESP32-C3 Wi-Fi/MQTT firmware 0.1.0");
  Serial.println("GPIO outputs, relay, pump and heaters are never enabled by this firmware.");
#if COFFEENOSE_ENABLE_ADC
  Serial.println("WARNING: ADC acquisition build flag enabled; use only after supervised electrical verification.");
  initializeAdcs();
#else
  Serial.println("ADS1115 acquisition is compile-time disabled pending hardware verification.");
#endif
  bootNonce = (static_cast<uint64_t>(esp_random()) << 32) | esp_random();
  mqtt.begin(COFFEENOSE_MQTT_HOST, COFFEENOSE_MQTT_PORT, network);
  mqtt.setKeepAlive(30);
  startWifi();
}

void loop() {
  serviceNetwork();
#if COFFEENOSE_ENABLE_ADC
  sampleAdcs();
#endif
  delay(10);
}
