# Firmware Agent Instructions

Read root `AGENTS.md`, `docs/hardware-specification.md`, `docs/pinout-and-wiring.md`, `docs/data-contract.md`, and `docs/mqtt-specification.md` before firmware work.

## Role and target

ESP32-C3, C++ with PlatformIO/Arduino. Target flow is six-channel acquisition only after verification → Wi-Fi → MQTT/Mosquitto → Node-RED → InfluxDB → Grafana. The prior diagnostics scaffold is retained as preparation, not validated firmware. ADC acquisition source may be integrated but must remain compile-time disabled until hardware verification. Never enable outputs.

## Rifky source evidence — not hardware verification

`progress_rifki/sketch_dec10a.ino` documents ESP32-C3, Adafruit ADS1X15, implicit-pin `Wire.begin()`, two requested ADS1115 instances (`0x48`, `0x49`), `GAIN_ONE`, `computeVolts()`, and the S1–S6 channel mapping recorded in `docs/pinout-and-wiring.md`. Classify all of these as **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE** until board/PCB/electrical evidence confirms them.

The source hardcodes Wi-Fi credentials and has other defects documented in `docs/migration-plan.md`; never copy or print the credentials. Do not treat this legacy sketch as the current Phase 3 firmware.

## Hardware facts — UNKNOWN/PENDING

- Exact board variant and actual GPIO pinout.
- S1–S6 sensor models, population and mapping.
- SDA/SCL GPIOs (the source calls default `Wire.begin()`); I²C voltage/pullups and actual ADS1115 population/addresses.
- Physical ADC channel wiring, electrical voltage range/front-end and whether `GAIN_ONE` is safe for the connected signals.
- Load resistors/topology and safe sensor power/warm-up.
- Relay driver, active polarity, pump voltage/current/supply/wiring.

Infographic references such as GPIO6/7, GPIO10 or ADS1115 `0x48`/`0x49` are not confirmed. Do not assume them.

## Acquisition and safety

- ADC acquisition defaults off (`COFFEENOSE_ENABLE_ADC=0`). Do not change this for device operation until exact device, circuit, range, gain, mapping, I²C pins/levels and safe voltage are confirmed.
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
