# CoffeeNose Target Architecture

**Status:** approved architecture decision. Phase 1A infrastructure, Phase 1B telemetry ingestion, Phase 2 dashboard/security work and Phase 3 ESP32 transport source were implemented/tested to documented limits. Local Mosquitto authentication/ACL configuration, scoped Influx tokens, status/LWT flow and SIMULATED pipeline have runtime evidence; some active-broker negative ACL probes and owner-side credential actions remain open. The canonical CSV v1 exporter passed a 200-row SIMULATED reconciliation. ADS1115 acquisition remains behind a disabled build gate; firmware build/device/hardware integration status is recorded in `progress.md`. Existing FastAPI, SQLite, React, HTTP simulator/export and diagnostics remain preserved as **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**.

Rifky's Progres 1 artifacts remain a separate legacy/reference implementation, not a replacement for the approved path. The user-approved Phase 1 now integrates its source-level ADS1115 mapping behind a disabled-by-default gate; this does not verify hardware. Topic, JSON format, Influx bucket/measurement, Function Node and Grafana version remain incompatible. See `hardware-specification.md`, `mqtt-specification.md`, and `migration-plan.md`.

## Primary local demo/production path

```text
ESP32-C3 (C++ / PlatformIO / Arduino)
  └─ Wi-Fi + MQTT telemetry
       → Eclipse Mosquitto
       → Node-RED (validate, normalize, route, error handling)
       → InfluxDB (primary raw time-series store)
       → Grafana (primary monitoring, history, comparison, CSV)
       → ML integration boundary (separate PCA + SVM; pending)
```

Supporting telemetry simulation uses an explicitly `SIMULATED` MQTT fixture through the same Mosquitto → Node-RED → InfluxDB path as the device. Do not operate a second production pipeline in parallel without explicit approval. The old HTTP/API/SQLite/React code is retained for migration reference and is not the target telemetry route, database, or dashboard.

## Responsibilities

- **Firmware:** Configurable Wi-Fi/MQTT transport provides UTC/message identity, QoS 1, bounded queue/reconnect, retained status/LWT. User/design mapping is represented in source; the gated ADC path requests SDA/SCL GPIO6/7 and uses external ADS1115 addresses `0x48`/`0x49`, but acquisition remains disabled by default (`COFFEENOSE_ENABLE_ADC=0`). Physical population, continuity, ADS identity, electrical wiring/range and safe ADC limits remain unverified. Output control stays disabled.
- **Mosquitto:** local MQTT broker and decoupling boundary. Password authentication/topic ACLs are active for SIMULATED identities and a dedicated U1 account. U1 ACL/pipeline software probes pass, but host listener remains loopback-only pending a safe LAN/firewall scope; no ESP32 connection is verified.
- **Node-RED:** subscribe, validate schema/version/topic identity, reject or quarantine malformed/conflicting messages, apply only documented normalization, write raw telemetry and status to InfluxDB, and log operational errors.
- **InfluxDB:** primary time-series database for raw telemetry, metadata and device status. Retention, bucket names and schema proposals are specified in `influxdb-schema.md`.
- **Grafana:** primary dashboard using InfluxDB; telemetry, device/process status, sample comparison, origin, history and CSV export.
- **ML:** separate PCA + SVM owner; no fabricated inference. A prediction must retain sample/device identity, timestamp and model/version provenance.

## Legacy status

| Existing component | Status after this decision | Target replacement |
|---|---|---|
| FastAPI HTTP ingestion/backend | LEGACY / INITIAL SOFTWARE PROTOTYPE; retain, do not extend as primary | Mosquitto → Node-RED |
| SQLite | LEGACY local persistence/reference; preserve existing DB | InfluxDB primary |
| React + TypeScript + Recharts | LEGACY initial dashboard; preserve source | Grafana |
| HTTP telemetry simulator | LEGACY test fixture for old path | MQTT simulator through target flow |
| React CSV export (current API page only) | LEGACY; target exporter must support full selected range, including ≥200 records | Grafana/InfluxDB export |
| PlatformIO diagnostics scaffold | Retained preparation code; no physical diagnostics claimed | Hardware-verified acquisition in Phase 4 |
| `docs/data-contract.md` v1 | Existing canonical data meaning and CSV columns retained; MQTT mapping documented without silently changing meaning | Versioned MQTT envelope proposal |

Do not delete or claim migrated/complete until replacement tests and agreed cutover criteria pass. Do not send the same production device messages through both pipelines without an approved dual-write test plan.

## Data boundaries and units

The stable v1 telemetry fields and their meanings remain defined in `data-contract.md`. In particular, `s1`–`s6` are raw channel voltages in **Volts**, not ppm. `adc_counts` is optional raw metadata. `DEVICE` and `SIMULATED` remain distinguishable. The MQTT topic uses `{device_id}`; the approved Phase 1B transport mapping to existing `unit_id` is explicit in `mqtt-specification.md` and does not alter canonical CSV v1.

## Local infrastructure target

Docker Compose is the approved local foundation for Mosquitto, Node-RED, InfluxDB and Grafana, with named persistent volumes and placeholder-only environment examples. Phase 1A establishes infrastructure; Phase 1B adds the local telemetry flow and simulated fixture; the approved Phase 2 dashboard is file-provisioned. None authorizes source/database migration or hardware changes. Local development is the first target; Grafana Cloud is optional and not required.

Rifky's legacy stack uses topic `coffeenose/U1/data`, bucket `sensor_data`, measurement `enose_readings`, and a Grafana 13.4.0 dashboard export. The current pinned local target uses `coffeenose/{device_id}/telemetry`, bucket `coffeenose_raw`, measurement `sensor_telemetry`, and Grafana 11.4.0. The old dashboard JSON uses Grafana's v2 dashboard schema and needs compatibility conversion/testing before reuse on the pinned target. No Docker or service configuration was changed by the evidence audit.

## Cross-cutting requirements

- Validate external data at Node-RED boundary; keep raw input available for audit/export.
- UTC timestamps; preserve missing readings as null/absent rather than zero.
- Redelivery/idempotency behavior must be explicit; MQTT QoS is not exactly-once.
- Never infer sensor identity, pin mapping, calibration, ppm, or physical test results.
- No secrets in source control; do not expose unauthenticated broker/database/admin ports beyond intended local scope.
- See `mqtt-specification.md`, `influxdb-schema.md`, `nodered-flows.md`, `grafana-dashboard-specification.md` and `migration-plan.md`.
