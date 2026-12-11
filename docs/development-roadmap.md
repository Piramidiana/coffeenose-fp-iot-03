# CoffeeNose Development Roadmap

Follow the target architecture in `architecture.md`. Completion statements below reflect only their recorded verification evidence. Existing HTTP/FastAPI/SQLite/React work is preserved as **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**.

## Phase 0 — Documentation and architecture decision (completed)
- Record ESP32-C3 → Wi-Fi/MQTT → Mosquitto → Node-RED → InfluxDB → Grafana as the primary target.
- Align agent rules, data mapping, MQTT, InfluxDB, Node-RED, Grafana, migration, decision and progress documentation.
- Preserve all existing source and data; do not install dependencies, create Compose, migrate storage, or change firmware.

**Exit:** repository guidance consistently names target stack; unknown physical facts remain UNKNOWN; migration work is not claimed complete.

## Phase 1 — Infrastructure foundation (implemented locally)
- Docker Compose for Mosquitto, Node-RED, InfluxDB, Grafana.
- Persistent volumes; local environment variables and placeholder `.env.example`.
- Local-only networking, credentials/ACL design, service health and setup/backup notes.
- No old/new production dual pipeline.

Phase 1A creates the local Compose/configuration foundation. Phase 1B implements the approved MQTT telemetry flow and local simulated fixture path. The separately approved Phase 2 provides the Grafana dashboard; complete export remains a later milestone.

**Exit:** services restart with persistent state; secrets absent from Git; broker access is restricted; smoke tests/documentation pass.

## Phase 1B — MQTT simulation and Node-RED ingestion (delivered)
- MQTT simulator emits clearly `SIMULATED` versioned telemetry.
- Node-RED topic/payload validation, normalization, malformed-message route and logs.
- InfluxDB raw write and proposed dedupe/conflict handling.
- Test duplicate delivery, same-ID conflict, invalid payload, broker/flow/database restart and data consistency.

**Exit:** traceable simulated messages reach InfluxDB; raw fields are preserved; error and duplicate behavior demonstrated.

## Phase 2 — Grafana dashboard (implemented locally)
- InfluxDB datasource and six-channel Volt charts.
- UTC time range and schema-backed origin/unit/sample filters.
- Telemetry history/phase/quality metadata; explicitly indicate unavailable device status.
- Dashboard provisioning and fixture-backed panel/filter verification; no fake predictions.

**Exit:** provisioned dashboard renders stored SIMULATED fixture data and panels/filters are tested. Complete CSV export is excluded from this phase.

## Phase 3 — ESP32-C3 firmware and MQTT transport (implemented; hardware blocked)
- Configurable Wi-Fi/MQTT transport, v1 telemetry serialization boundary, stable message identity, UTC timestamp, QoS 1/no-retain telemetry, reconnect, bounded RAM queue, serial diagnostics, retained status and offline LWT.
- Source-mapped ADS1115 acquisition code is integrated but defaults off (`COFFEENOSE_ENABLE_ADC=0`); missing/error channels map to null. Do not enable reads or energize outputs until hardware is verified. Test MQTT compatibility with explicitly SIMULATED payloads only.
- Preserve the user's current ignored `.env` and all persistent volumes. No infrastructure changes or LAN exposure in this phase.
- Host/dependency availability may prevent PlatformIO compilation; physical Wi-Fi/MQTT and hardware testing are not implied.

**Exit:** transport code and SIMULATED broker→Node-RED→Influx path tested; hardware limits and build limitations documented.

The `progress_rifki/` artifacts remain legacy/reference material. D-019 authorizes source-level ADS acquisition integration behind a disabled-by-default build gate only. Mapping remains unverified on hardware. No infrastructure changes, LAN exposure, physical testing, or migration of Rifky data are authorized in this phase. See `migration-plan.md`.

## Phase 4 — Hardware verification and acquisition (not started)
- Verify exact board, schematic/BOM and safe electrical conditions.
- Supervised serial/I²C diagnostics using verified pins/levels; establish ADS1115 presence/address by evidence, never by assumption.
- Verify ADC input limits, gain, channels, sensor models/mapping before acquisition.
- Verify and then enable/test the already-integrated six-channel raw-Volt acquisition plus optional counts and sampling phases only after those facts are established.
- Keep GPIO outputs, relay and pump disabled unless separately verified/approved.

**Exit:** build for confirmed board and supervised hardware evidence; no physical claims based only on mocks or compilation.

## Phase 5 — Physical end-to-end integration (not started)
- Supervised ESP32 → Mosquitto → Node-RED → InfluxDB → Grafana verification.
- Test reconnect, QoS/redelivery, duplicate/conflicting IDs, sampling phases and field consistency against serial output.

**Exit:** documented physical records and restart/reconnect test evidence. Mark hardware tested only after performed.

## Phase 6 — ML integration
- Obtain PCA + SVM interface, feature order/units, preprocessing, artifact/runtime, class order and version from ML owner.
- Keep predictions separate from raw telemetry; bind each result to device/sample/time/model version.
- Show only actual outputs; test traceability and missing prediction state.

**Exit:** agreed real model output is traceable; no invented accuracy/confidence.

## Phase 7 — Final validation and demonstration
- Repeat supervised cycles and capture limitations, dataset export, backup/recovery, local setup and demo procedure.
- Validate data consistency and end-to-end operation; document any unresolved risks.

**Exit:** team-approved demo checklist completed. Do not claim scientific validity, shelf-life accuracy or reliability without evidence.
