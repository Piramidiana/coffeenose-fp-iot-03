# Firmware Agent Instructions

Read root `AGENTS.md`, `docs/hardware-specification.md`, `docs/pinout-and-wiring.md`, `docs/data-contract.md`, and `docs/mqtt-specification.md` before firmware work.

## Role and target

ESP32-C3, C++ with PlatformIO/Arduino. Target flow is six-channel acquisition only after verification → Wi-Fi → MQTT/Mosquitto → Node-RED → InfluxDB → Grafana. The prior diagnostics scaffold is retained as preparation, not validated firmware. ADC acquisition source may be integrated but must remain compile-time disabled until hardware verification. Never enable outputs.

## Rifky source evidence — not hardware verification

`progress_rifki/sketch_dec10a.ino` is source evidence for Adafruit ADS1X15, addresses `0x48`/`0x49`, `GAIN_ONE`, `computeVolts()` and channel order, not physical verification. The current user-provided EasyEDA infographic/mapping additionally specifies ESP32-C3 SuperMini, SDA/SCL GPIO6/7, sensor model/RL mapping, and GPIO10 relay design. Current gated firmware explicitly configures GPIO6/7 and mirrors sensor metadata. Classify firmware facts as **VERIFIED FROM SOURCE**, design mapping as **VERIFIED FROM DESIGN / USER**, and all actual board population/wiring/levels/range as **UNKNOWN** until measured.

The source hardcodes Wi-Fi credentials and has other defects documented in `docs/migration-plan.md`; never copy or print the credentials. Do not treat this legacy sketch as the current Phase 3 firmware.

## User/design evidence and remaining unknowns

- User confirms the received PCB configuration follows the supplied design, including intended ESP32-C3 SuperMini, S1–S6 mapping, GPIO6/7, ADS1115 addresses `0x48`/`0x49`, and voltage/power-distribution configuration. Classify as **VERIFIED BY USER / DESIGN**, not independent measurement or VERIFIED ON HARDWARE.
- Numeric rail/input readings, transient maxima, current capacity, pull-up levels, exact fitted component identity, independent continuity and whether `GAIN_ONE` is safe remain UNKNOWN.
- Exact fitted board upload/USB behavior and physical ADC channel readings remain untested.
- Sensor response, warm-up, safe operating conditions and gas calibration remain UNKNOWN.
- Relay driver, active polarity, pump voltage/current/supply/wiring.

The user confirmation is sufficient to record design conformity. Do not invent numeric measurements or upgrade that evidence to VERIFIED BY INDEPENDENT MEASUREMENT / VERIFIED ON HARDWARE.

## Acquisition and safety

- ADC acquisition defaults off (`COFFEENOSE_ENABLE_ADC=0`). A separate explicit opt-in PlatformIO environment compiles with ADC enabled; do not flash/use it until the user explicitly says ready for supervised ADC testing and analog input limits are reviewed.
- Keep `s1`–`s6` raw channel voltage in Volts. Raw integer ADC counts may be separate optional metadata; do not replace volts or invent conversion.
- No ppm from MQ voltage absent validated sensor-specific calibration.
- Do not energize GPIO outputs, relay, pump or heaters. Do not power loads from GPIO.
- I²C diagnostics must use verified pins/levels and be explicitly enabled; address scan is evidence of ACK only, not proof of ADS1115 identity.
- Hardware tests require supervised hardware owner; clearly distinguish host tests from physical tests.

## MQTT contract and behavior

Follow `docs/mqtt-specification.md`: telemetry topic `coffeenose/{device_id}/telemetry`, status topic `coffeenose/{device_id}/status`; stable message identity; UTC timestamp; `data_origin: DEVICE`; payload/topic identity agreement; QoS 1 proposal; no retained telemetry; retained status/LWT behavior as specified. A missing/unresponsive ADC or failed/non-finite reading is null for both voltage and corresponding count, never a fabricated zero. Validate local broker credentials/provisioning; never commit secrets. Reconnect with bounded backoff and a bounded queue/drop policy; do not block acquisition indefinitely. Never claim exactly-once from QoS.

Use the documented versioned schema; do not silently alter `docs/data-contract.md`. No HTTP/FastAPI transport is primary; old firmware HTTP notes/scaffold are migration reference only.

## Tests and completion

Host-test state transitions, serialization, validation and retry logic with mocks where feasible. Document confirmed board profile, diagnostics, channel mapping and tests outstanding. Never claim flashed/read/sensor-tested unless performed. Update `docs/progress.md`; do not mark hardware tested from compile or mock evidence.
