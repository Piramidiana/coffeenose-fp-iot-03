# CoffeeNose ESP32-C3 Firmware — Phase 3 MQTT Transport

## Status

The prior PlatformIO/Arduino diagnostics scaffold is preserved verbatim as `legacy/diagnostics_main.cpp.reference` (not compiled). The firmware provides Wi-Fi/MQTT connectivity, retained availability status/LWT and a bounded telemetry queue. Source-mapped ADS1115 acquisition is integrated but compile-time disabled by default (`COFFEENOSE_ENABLE_ADC=0`); the code makes no GPIO output control. The exact ESP32-C3 board and pinout remain unknown; `esp32-c3-devkitm-1` in `platformio.ini` is only the inherited provisional build profile, not proof of board identity. Do not enable ADC or flash until the module and electrical interface are verified.

Target telemetry transport is Wi-Fi/MQTT to Eclipse Mosquitto, then Node-RED → InfluxDB → Grafana. The previous HTTP ingestion notes are legacy only. MQTT topic/payload behavior is specified in `../docs/mqtt-specification.md`; field meanings remain in `../docs/data-contract.md`.

## Configuration and operation

1. Copy `include/coffeenose_secrets.h.example` to `include/coffeenose_secrets.h` (the latter is Git-ignored).
2. Set Wi-Fi SSID/password, a broker hostname/IP reachable from the device, optional MQTT credentials, an assigned stable device ID, and an assigned sample/session ID. Never use `localhost` for the broker from the ESP32.
3. Install PlatformIO and build with `pio run -e esp32c3-mqtt`. The example broker is the local development Mosquitto listener (anonymous, no TLS, loopback-published); an ESP32 needs a deliberate LAN-accessible broker configuration. Do not expose the anonymous listener to a LAN.
4. Serial output is 115200 baud. Credentials are never printed.

The firmware uses NTP UTC time with microsecond timestamp formatting and defers telemetry when a credible UTC clock is unavailable. `coffeeNoseSubmitVerifiedTelemetry()` remains the software submission boundary. The default build does not acquire or publish sensor data. When the explicitly gated ADC path is enabled after hardware verification, channel data are finite raw Volts or `null`; matching raw counts are included in optional `adc_counts`. A bounded eight-message RAM queue drops the newest record when full and is not durable across reset. The 256dpi MQTT client requests QoS 1 for telemetry/status publications and the retained QoS 1 Last Will; delivery remains at-least-once, not exactly-once.

The six-channel mapping follows Rifky's source only: S1–S4=`0x48/A0–A3`, S5–S6=`0x49/A0–A1`; Adafruit ADS1X15, `GAIN_ONE`, `computeVolts()`, nominal 1000 ms. All are **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE**. Do not set `COFFEENOSE_ENABLE_ADC=1` until the exact board, I²C pins/levels, ADS population, sensor wiring, safe input range and gain are confirmed by the hardware owner. The code uses Arduino `Wire.begin()` defaults rather than invented pins and checks address ACK before each conversion; ACK does not prove device identity. Missing/unresponsive ADC/channel and non-finite values produce null volts and null counts. Relay, pump and heaters remain disabled.

Status messages are retained QoS 1 on `coffeenose/{device_id}/status`; an `offline` retained Will is configured on the same topic and `online` is published after connection. The Will timestamp is the device's last synchronized clock value (or the explicit epoch fallback if NTP was unavailable), not the actual disconnect time. A future status consumer must use its broker-observation time for offline and treat retained online as potentially stale. The current Node-RED flow does not subscribe to/process status/LWT; only telemetry is currently processed into InfluxDB.

## Hardware caution

- ADC acquisition defaults compile-time disabled; SDA/SCL use board-core defaults if explicitly enabled, and those pins are unverified.
- ADS1115 addresses/channel assignments are source-derived only and are not hardware-verified.
- A generic I²C ACK does not establish ADS1115 identity.
- No relay, pump or output control is implemented.
- The provisional PlatformIO board profile is not proof of exact physical board identity. Do not flash/connect hardware until board, schematic and electrical conditions are confirmed.
- Firmware build, flashing, Wi-Fi/MQTT from an ESP32 and physical hardware remain **NOT TESTED** unless explicitly reported in the progress log.

## Evidence required before firmware acquisition

Exact ESP32-C3 board/module; final schematic/BOM and populated-board photos; verified I²C GPIOs/voltage/pullups; scan evidence for ADS1115; ADC gain/range and channel mapping; sensor model per S1–S6 and datasheets; supply/load checks. Relay/pump remain disabled until driver, polarity and wiring are independently verified.

Never commit Wi-Fi/broker credentials. Do not publish `DEVICE` data unless it is genuinely acquired from hardware. A physical `DEVICE` message must have stable identity, UTC timestamp, canonical phase, raw volt values and truthful nulls; it must not imply validated ppm.
