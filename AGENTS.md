# CoffeeNose — Repository Agent Instructions

## Architecture source of truth

The approved target primary architecture is:

```text
ESP32-C3 → Wi-Fi/MQTT → Eclipse Mosquitto → Node-RED → InfluxDB → Grafana
                                                    └─ separate PCA + SVM ML boundary
```

The current FastAPI + SQLite + React + HTTP simulator/export implementation is **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. Preserve it; do not treat it as the primary architecture or delete it. MQTT → Node-RED → InfluxDB → Grafana is the target production/demo path. Do not run dual production pipelines without explicit approval. Phase 1A/1B, Phase 2 dashboard and Phase 3 firmware/MQTT software work are approved milestones; stop at the current user-approved phase.

Read `docs/architecture.md`, `docs/data-contract.md`, `docs/development-roadmap.md`, `docs/mqtt-specification.md`, `docs/influxdb-schema.md`, `docs/nodered-flows.md`, `docs/grafana-dashboard-specification.md`, and `docs/migration-plan.md` before architecture work.

## Scope and boundaries

- Firmware: ESP32-C3 C++ PlatformIO/Arduino; source-mapped six-channel ADS1115 acquisition code may be integrated behind a disabled-by-default build gate; do not enable/read hardware until electrical/sensor verification; Wi-Fi and MQTT.
- Broker: Eclipse Mosquitto.
- Processing: Node-RED MQTT validation, minimal normalization/routing, InfluxDB writes and error handling.
- Primary time-series persistence: InfluxDB.
- Primary dashboard/CSV: Grafana.
- ML: separate PCA + SVM team boundary; never take over training or invent outputs.
- Docker Compose is the approved local infrastructure foundation. Further work beyond the current explicitly approved milestone requires approval.

## Hardware evidence baseline — Rifky progress (source only)

`progress_rifki/` is an untracked user-supplied evidence/reference folder. Its `sketch_dec10a.ino` documents this software configuration:

- ESP32-C3; Adafruit ADS1X15 library; `Wire.begin()` with implicit/default pins; ADS1115 instances initialized at `0x48` and `0x49`; `GAIN_ONE`; readings converted using `computeVolts()`.
- Source mapping: S1=`0x48/A0`, S2=`0x48/A1`, S3=`0x48/A2`, S4=`0x48/A3`, S5=`0x49/A0`, S6=`0x49/A1`; loop delay 1000 ms.
- Legacy MQTT topic is `coffeenose/U1/data`, not the target `coffeenose/{device_id}/telemetry`.

These are **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE**. PCB photos establish board-layout evidence only (six sensor positions, ESP32-C3 footprint, labelled 3V3/GND/SCL/SDA header and relay circuit); they do not prove populated sensors, electrical net mapping, voltage limits, or safe operation. See `docs/hardware-specification.md` and `docs/pinout-and-wiring.md`.

Rifky's source/setup artifacts contain hardcoded Wi-Fi credentials and example database credentials/tokens. Never copy, quote, log, or commit those values; consider them exposed and rotate/revoke them. `progress_rifki/` is evidence/reference material, not production firmware or a production pipeline. Do not silently copy its legacy topic, payload, Influx schema, or flow into the target stack.

## Mandatory safeguards

- Inspect Git status and existing work before changes. Preserve untracked/user files; no broad rewrites or deletion without approval.
- Source-of-truth for physical facts: verified hardware/measurements, schematic/BOM and datasheets, confirmed team updates, then repository docs. Design graphics do not verify population/pinout.
- From Rifky's source, ADS1115 addresses/channel map, library/gain and voltage-conversion method are identified. The user-provided EasyEDA infographic and mapping additionally specify the design/user S1–S6 MQ models/RL values, ESP32-C3 SuperMini SDA/SCL GPIO6/7 and relay GPIO10 active-HIGH design. Firmware now mirrors the sensor metadata and configures GPIO6/7 inside the disabled ADC path. These are **VERIFIED FROM SOURCE / USER / DESIGN**, not hardware verification. Physical population, continuity, analog range/safety, pull-ups/level shifting, relay implementation/wiring and pump wiring/voltage remain UNKNOWN.
- Never invent GPIO, sensor, ADC config, calibration, ppm, credentials, test results, ML metrics or predictions.
- Never enable unverified outputs, relay or pump; never connect ADC without verifying voltage limits. Physical tests require supervision and must be reported separately from software tests.
- Keep ADC acquisition compile-time disabled until exact I²C pins/levels, ADS identity, wiring, input range, and gain safety are verified; address ACK alone does not establish ADC identity.
- `s1`–`s6` are raw volts; do not convert MQ outputs to ppm without a validated sensor-specific calibration. Null is unavailable, not zero.
- Keep `DEVICE` and `SIMULATED` distinguishable. Never present simulation as experiment.
- Use UTC timestamps and stable `message_id`; handle duplicate delivery, same-ID conflicts, malformed payload, stale status and restart/reconnect behavior explicitly.
- No credentials, tokens, private keys or personal/sample data in Git. Use placeholders in `.env.example`.

## Data and integration rules

`docs/data-contract.md` remains canonical for field meanings and CSV order. Proposed MQTT envelope additions and legacy HTTP mapping are in `docs/mqtt-specification.md`; do not silently mutate the canonical schema. Version incompatible changes and review cross-layer impact.

InfluxDB schema, retention, cardinality and dedup proposals are in `docs/influxdb-schema.md`. Grafana export must include all selected rows (acceptance at ≥200), not inherit the legacy dashboard's 100-row API cap. Node-RED must validate before storage and preserve raw values.

Predictions remain separate from telemetry and trace to `device_id`/`unit_id`, sample, timestamp, model name/version. Feature order, preprocessing, artifact format, class mapping and confidence semantics remain UNKNOWN until supplied by ML owner.

## Workflow

1. Follow `docs/development-roadmap.md` and current approved phase.
2. State scope/files before implementation; keep changes small.
3. Add tests for behavior and report exact commands/results and limitations.
4. Update `docs/progress.md`; do not claim migration or physical integration complete based on docs, mocks or compilation.
5. Follow the currently authorized milestone exactly; documentation/source evidence does not itself authorize firmware, infrastructure, or hardware changes.

Nested agent instructions may add constraints but must not contradict this target architecture.
