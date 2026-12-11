# GPT Luna — Execution Plan

## Approved architecture

Primary target: ESP32-C3 → Wi-Fi/MQTT → Eclipse Mosquitto → Node-RED → InfluxDB → Grafana. PCA + SVM remains a separate ML integration. See `architecture.md` and `development-roadmap.md`.

FastAPI + SQLite + React + HTTP simulator/export and the existing diagnostics scaffold are **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. Preserve all source/data. No dual production pipeline or cutover without explicit approval.

## Current phase and stop condition

Phase 1A infrastructure, Phase 1B MQTT telemetry ingestion, Phase 2 Grafana dashboard, and the user-approved Phase 3 ESP32 Wi-Fi/MQTT firmware work have been completed to their documented test limits. Stop after Phase 3. **Do not start Phase 4 hardware verification/acquisition or later work without separate approval.** No source/database migration or physical hardware action is included.

## Future execution order

1. Phase 1A infrastructure: implemented and runtime-verified.
2. Phase 1B MQTT simulation through validation, dedupe/error handling and Influx write: implemented and runtime-verified.
3. Phase 2 Grafana dashboard: implemented and runtime-verified.
4. Phase 3 ESP32 Wi-Fi/MQTT transport software and simulated pipeline check: implemented; no PlatformIO build or physical test.
5. Phase 4 hardware verification, safe diagnostics and acquisition: not started; physical unknowns block it.
6. Phase 5 supervised physical end-to-end integration.
7. Phase 6 separate PCA + SVM integration with model/sample traceability.
8. Phase 7 final validation/demo.

Follow exact acceptance gates in `development-roadmap.md`; never mark physical tests done from mocks or builds.

## Invariants

- Preserve current files and local database; no destructive clean/reset/overwrite.
- `s1`–`s6` are raw volts; no unvalidated ppm, invented hardware mapping or sensor values.
- Exact GPIOs, ADS1115 physical population, channel wiring, sensor models, ADC input limits, relay and pump remain UNKNOWN/PENDING. Rifky's source-level ADC addresses/channel mapping/gain are recorded in the hardware docs but are not verified on hardware.
- Keep `DEVICE` and `SIMULATED` distinct; no fake labels/predictions/metrics.
- No secrets in Git. Report exact checks, untested areas, physical status and blockers.
