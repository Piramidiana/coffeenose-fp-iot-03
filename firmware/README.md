# CoffeeNose ESP32-C3 Firmware — Phase 3 MQTT Transport

## Status

The prior PlatformIO/Arduino diagnostics scaffold is preserved verbatim as `legacy/diagnostics_main.cpp.reference` (not compiled). The firmware provides Wi-Fi/MQTT connectivity, retained availability status/LWT and a bounded telemetry queue. Source-mapped ADS1115 acquisition is integrated and compile-time disabled by default (`COFFEENOSE_ENABLE_ADC=0`); the code makes no GPIO output control. The user confirms the received PCB configuration matches the design, including intended ESP32-C3 SuperMini, GPIO6/7, ADS addresses and power distribution (**VERIFIED BY USER / DESIGN**, not independent measurement). The ADC path explicitly configures those pins and shares `Wire` across both ADS objects (**VERIFIED FROM SOURCE**). Both default and explicit ADC opt-in environments compile for generic `esp32-c3-devkitm-1`; this does not prove fitted-board upload, electrical measurements, ADC readings or sensor behavior.

Target telemetry transport is Wi-Fi/MQTT to Eclipse Mosquitto, then Node-RED → InfluxDB → Grafana. The previous HTTP ingestion notes are legacy only. MQTT topic/payload behavior is specified in `../docs/mqtt-specification.md`; field meanings remain in `../docs/data-contract.md`.

## Configuration and operation

1. Copy `include/coffeenose_secrets.h.example` to `include/coffeenose_secrets.h` (Git-ignored). Fill Wi-Fi settings, device-reachable MQTT host/port and provisioned per-device MQTT credentials, plus assigned device/sample IDs. Do not paste or commit secrets.
2. The broker address must be an IP/DNS name reachable from the ESP32 on the same permitted network. `127.0.0.1`, `localhost`, Docker service names such as `mosquitto`, and the host's loopback address will not work from the device. Current Compose Mosquitto is bound to host loopback only; there is no device-reachable broker endpoint yet. Do not widen the listener or firewall as part of this guide. LAN connectivity needs a separately approved secured broker endpoint, device account/ACL and firewall/network plan first.
3. From `firmware/`, build the default ADC-off firmware: `pio run -e esp32c3-mqtt`. Serial output is 115200 baud. Credentials are never printed.

### COM port and upload (user-operated; not performed here)

- Connect the ESP32-C3 SuperMini with a known data-capable USB cable. In Windows Device Manager, expand **Ports (COM & LPT)** and note the newly appearing COM port; unplug/reconnect to identify it if necessary. If no port appears, check cable, board USB-to-serial/USB driver and connector before proceeding.
- `..\\.venv\\Scripts\\python.exe -m platformio device list` lists PlatformIO-visible serial devices. It returned no devices in this workspace check; no board was connected/detected.
- Close any Serial Monitor using the port. From `firmware/`, explicitly build/upload only after the user decides to flash: `..\\.venv\\Scripts\\python.exe -m platformio run -e esp32c3-mqtt -t upload --upload-port COMx` (replace `COMx` with the detected port). If automatic bootloader entry fails, follow the exact board's documented BOOT/RESET procedure; do not assume button wiring from the generic profile.
- Monitor with `..\\.venv\\Scripts\\python.exe -m platformio device monitor -e esp32c3-mqtt --port COMx --baud 115200`. Expect startup/configuration messages, Wi-Fi connected, MQTT connected, UTC synchronization, and retained online status only when secrets and a reachable broker are correctly provisioned. Never share serial output until checked for private network identifiers; firmware does not log credential values.
- The PlatformIO target remains generic `esp32-c3-devkitm-1`, not a confirmed SuperMini-specific upload profile. Build success and COM-port presence do not prove correct board selection or safe electrical operation.

### Staged DEVICE telemetry check (after upload and secured broker reachability)

1. Keep ADC disabled for the first connectivity test. On serial, confirm `Wi-Fi connected.` then `MQTT connected.` and UTC synchronization. A retained `online` status is queued after the clock becomes credible. The default ADC-off build does not generate telemetry by itself.
2. For telemetry through the existing ADC source path, wait until the user explicitly declares readiness and review the electrical input range/gain first; then use the explicit ADC environment below. Do not fabricate readings through the firmware submission seam.
3. Confirm the unique device topic `coffeenose/{device_id}/status` and `/telemetry` reaches the secured broker/Node-RED. Verify `data_origin=DEVICE`, exact `device_id`, `message_id`, and timestamps. Confirm InfluxDB `sensor_telemetry` and Grafana with origin filter `DEVICE`; do not confuse existing SIMULATED fixture data with this device.
4. Record runtime evidence (redacted serial events, broker/Node-RED accepted result, Influx query result and Grafana view) before claiming **DEVICE CONNECTIVITY VERIFIED**. None has been supplied yet.

The firmware uses NTP UTC time with microsecond timestamp formatting and defers telemetry when a credible UTC clock is unavailable. `coffeeNoseSubmitVerifiedTelemetry()` remains the software submission boundary. The default build does not acquire or publish sensor data. When the explicitly gated ADC path is enabled after hardware verification, channel data are finite raw Volts or `null`; matching raw counts are included in optional `adc_counts`. A bounded eight-message RAM queue drops the newest record when full and is not durable across reset. The 256dpi MQTT client requests QoS 1 for telemetry/status publications and the retained QoS 1 Last Will; delivery remains at-least-once, not exactly-once.

Official user/design sensor metadata is S1 MQ-135/`0x48` A0/RL 10 kΩ; S2 MQ-3/`0x48` A1/RL 200 kΩ; S3 MQ-2/`0x48` A2/RL 20 kΩ; S4 MQ-7/`0x48` A3/RL 10 kΩ; S5 MQ-4/`0x49` A0/RL 10 kΩ; S6 MQ-8/`0x49` A1/RL 10 kΩ (**VERIFIED BY USER / DESIGN**). The compile-time-gated source table mirrors this order; RL is metadata only. The gated code uses Adafruit ADS1X15, `GAIN_ONE`, `computeVolts()`, and nominal 1000 ms sampling. `GAIN_ONE` selects a ±4.096 V PGA full-scale range, not a safe input guarantee. No numeric supply/input measurements or component-limit evidence were supplied. Before ADC use, consult exact component datasheets and review maximum input/transient limits against the circuit; user design conformity is not a numeric measurement. Address ACK does not prove device identity. Serial diagnostics report raw count and voltage per mapped channel; unavailable/non-finite readings remain null, while a valid zero remains numeric zero. These readings do not establish sensor response or gas concentration. Relay, pump and heaters remain disabled.

### Explicit ADC opt-in (do not upload until user says ready)

- Default environment remains `esp32c3-mqtt` with `COFFEENOSE_ENABLE_ADC=0`.
- `pio run -e esp32c3-mqtt-adc` explicitly compiles the ADC-enabled branch (`COFFEENOSE_ENABLE_ADC=1`) without changing the default. This compile passed, but performed no physical reads.
- Only after successful device connectivity and the user's explicit readiness for supervised ADC checks: test ADS address `0x48` first (S1–S4 at A0–A3), then `0x49` (S5–S6 at A0–A1). Inspect serial raw count/voltage and telemetry null-vs-zero behavior at each step. Address ACK is not identity proof. Do not connect test voltages or alter wiring without appropriate review.
- To flash this opt-in build, use `-e esp32c3-mqtt-adc` in the user-operated upload command. Return to the safe default by flashing `esp32c3-mqtt`. Do not run relay, pump, or MQ-7 heater tests.
- Raw voltage/counts alone do not establish **ADC VERIFIED**, **SENSOR RESPONSE VERIFIED**, or **GAS CALIBRATION VERIFIED**. No ppm conversion exists.

S4 is designated MQ-7 by user/design evidence. The checked-in infographic depicts the sensor/heater supply from J1 5 V and shows no separate heater switch/control path; GPIO10 is drawn for Q3/K1 relay control, not identified as an MQ-7 heater controller. Firmware has no MQ-7 heater cycle. The exact fitted sensor manufacturer/revision datasheet has not been verified in this workspace, so no heater-cycle requirement is asserted here and concentration measurement readiness is not claimed. Obtain the exact datasheet and schematic/BOM, then confirm a suitable independently controlled heater circuit before any MQ-7 operation.

Status messages are retained QoS 1 on `coffeenose/{device_id}/status`; an `offline` retained Will is configured on the same topic and `online` is published after connection. The current Node-RED status/LWT flow stores status using broker observation time; SIMULATED runtime evidence exists, not physical-device status evidence.

## Hardware caution

- ADC acquisition defaults compile-time disabled; explicit ADC environment is available. User confirms GPIO6/7 routing, addresses and mapping match design; no independent measurements are recorded.
- ADS1115 addresses/channel assignments are VERIFIED BY USER / DESIGN; actual ACK/readings remain untested.
- A generic I²C ACK does not establish ADS1115 identity.
- No relay, pump or output control is implemented.
- `esp32-c3-devkitm-1` targets the ESP32-C3 family and is retained as a provisional compile/upload profile; it does not prove exact SuperMini USB/upload behavior. No serial device was detected; no upload was performed.
- The PlatformIO `espressif32` platform is not version-pinned; the successful local build resolved `espressif32@9.0.0`, Arduino framework 4.0.0, ArduinoJson 7.4.3, MQTT 2.6.0, Adafruit ADS1X15 2.6.2 and Adafruit BusIO 1.17.4. These resolved local packages are not locked in the repository.
- Both ADC-off and ADC-opt-in compile-only builds pass. Flashing, Wi-Fi/MQTT from an ESP32 and physical ADC/sensor behavior remain **NOT TESTED**.

## Evidence required before firmware acquisition

Exact ESP32-C3 board/module; final schematic/BOM and populated-board photos; verified I²C GPIOs/voltage/pullups; scan evidence for ADS1115; ADC gain/range and channel mapping; sensor model per S1–S6 and datasheets; supply/load checks. Relay/pump remain disabled until driver, polarity and wiring are independently verified.

Never commit Wi-Fi/broker credentials. Do not publish `DEVICE` data unless it is genuinely acquired from hardware. A physical `DEVICE` message must have stable identity, UTC timestamp, canonical phase, raw volt values and truthful nulls; it must not imply validated ppm.
