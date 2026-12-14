# CoffeeNose Decision Log

Approved decisions define the target. Historical approvals remain for provenance but may be superseded. Architecture/source migration is documented, not implemented.

| ID | Topic | Decision | Status |
|---|---|---|---|
| D-001 | Firmware | ESP32-C3, C++ PlatformIO + Arduino | Approved target |
| D-002 | Backend | FastAPI + Pydantic | Superseded; legacy prototype only |
| D-003 | Primary database | SQLite | Superseded; legacy prototype only |
| D-004 | Primary dashboard | React + TypeScript + Vite + Recharts | Superseded; legacy prototype only |
| D-005 | Telemetry transport | MQTT via Eclipse Mosquitto | Approved target |
| D-006 | Origin field | `data_origin` is `DEVICE` or `SIMULATED` | Approved |
| D-007 | Message identity | Stable `message_id`; identical retry idempotent, changed content conflict | Approved |
| D-008 | ADC metadata | Optional `adc_counts`; `s1`–`s6` remain volts | Approved |
| D-009 | GPIO | Do not set until schematic/PCB verified | Blocked |
| D-010 | Relay/pump | Keep disabled until driver, polarity, supply/wiring verified | Blocked |
| D-011 | Sensor mapping | Do not map S1–S6 to sensor models without evidence | Blocked |
| D-012 | ML | PCA + SVM separate; no invented model/results | Approved boundary; contract pending ML owner |
| D-013 | Initial HTTP transport | HTTP selected for initial local software slice | Superseded as primary; historical only |
| D-014 | Target architecture migration | ESP32 → MQTT/Mosquitto → Node-RED → InfluxDB → Grafana; preserve old work as migration reference | Approved target; implementation pending |
| D-015 | MQTT envelope | Topic includes `{device_id}` and payload identity maps to canonical `unit_id` | Proposed contract detail; validate before implementation |
| D-016 | InfluxDB schema/retention/dedup | See `influxdb-schema.md`; retention and durable dedup implementation require review | Proposed |
| D-017 | Local infrastructure | Docker Compose recommended for local Mosquitto/Node-RED/InfluxDB/Grafana with persistent volumes | Approved direction; Phase 1 implemented locally |
| D-018 | Rifky Progres 1 evidence | Record source-level configuration and incompatibilities as migration evidence only; no automatic adoption, canonical CSV/data-contract change, or implementation authorization | Audit baseline; hardware unverified |
| D-019 | Phase 1 firmware integration | Integrate source-mapped ADS1115 acquisition behind a disabled-by-default build gate; preserve v1 MQTT/CSV and defer infrastructure/LAN security changes | Software source only; build/hardware unverified |
| D-020 | Phase 2 infrastructure/security | Prepare authenticated broker/ACL configuration and status ingestion; preserve loopback-only broker until secure MQTT credentials/ACL are provisioned and tested | PARTIALLY COMPLETE; see latest `progress.md` entry |

## D-014 — Architecture migration

- Status: Approved by Yusuf (user instruction).
- Decision: Primary target is ESP32-C3 → Wi-Fi/MQTT → Eclipse Mosquitto → Node-RED → InfluxDB → Grafana.
- Legacy handling: Keep FastAPI, SQLite, React, HTTP simulator/export, existing contract and diagnostics source. Do not delete, migrate or dual-write without explicit approval and acceptance gates.
- Rationale: Set one architecture as source of truth for subsequent development.
- Implementation state: Phase 1A/1B, Phase 2 dashboard and Phase 3 MQTT transport code have been locally implemented/tested to the limits in `progress.md`; generic ESP32-C3 compile-only build passed with ADC disabled, while exact SuperMini compatibility, upload and physical integration remain unverified. Rifky's separate legacy topic/schema/dashboard remain migration evidence only. No source/data migration or cutover.
- Date: 2026-12-10.

### D-019 — Phase 1 firmware integration

- Status: Authorized by the user's Phase 1 instruction.
- Decision: Integrate the source-level six-channel map (`0x48/A0-A3`, `0x49/A0-A1`), Adafruit ADS1X15, `GAIN_ONE`, `computeVolts()` and nominal 1000 ms sampling into the current firmware. Keep ADC disabled by default until electrical verification. Missing/unresponsive ADCs and invalid values map to null in both voltage and per-channel count metadata.
- Constraints: Preserve MQTT topics/envelope, canonical CSV v1, transport/reconnect/queue/status/LWT behavior and secret separation. Do not enable actuators, edit infrastructure or migrate data. Local anonymous broker remains loopback-only; LAN authentication/ACL work is deferred to Phase 2.
- Date: 2026-12-10.

### D-020 — Phase 2 security and status integration

- Status: Authorized by the user's Phase 2 instruction; authenticated broker, simulated status/scoped-token path, and 200-row CSV export have runtime evidence. Current full-backup encryption/restore, active ACL negative probes, and owner-side credential actions remain open.
- Decision: Keep Mosquitto loopback-only; use authenticated broker access and per-device/Node-RED ACLs. Do not expose LAN until owner provisioning, active auth/ACL tests, and firewall review pass. Add separate status/LWT validation/storage and status dashboard query without changing canonical telemetry/CSV.
- Constraints: Do not alter `.env` or rotate persisted service credentials without verified backups and access to the initialized services. No volume deletion, database migration, ADC enablement, actuator operation, or Phase 3 start.
- Date: 2026-12-10.

## Historical approvals

### D-018 — Rifky Progres 1 audit baseline

- Status: Documentation-only baseline; not approval to change firmware, Docker/services, the canonical data contract, or physical hardware.
- Decision: Preserve the source evidence as a separate legacy/reference line. Classify ADS1115 addresses, source channel mapping, library, gain, conversion call and sample interval as **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE**. Keep the current MQTT topic, Influx schema and canonical CSV v1 unchanged.
- Rationale: Rifky's artifacts expose useful source configuration but differ from target topic/payload/schema and include unsafe defaults/secret handling; source does not prove physical wiring or valid measurement provenance.
- Impact: Hardware/migration findings documented in `hardware-specification.md`, `pinout-and-wiring.md`, `mqtt-specification.md`, `data-contract.md`, `influxdb-schema.md`, `nodered-flows.md`, `grafana-dashboard-specification.md`, and `migration-plan.md`. No implementation changes performed.
- Date: 2026-12-10.

### D-006 — `data_origin`
Approved by Yusuf, 2026-12-10: include `DEVICE`/`SIMULATED` in telemetry and CSV to distinguish origin downstream.

### D-007 — `message_id`
Approved by Yusuf, 2026-12-10: stable message ID; identical redelivery is idempotent; same ID/different content is conflict.

### D-008 — ADC counts
Approved by Yusuf, 2026-12-10: optional raw counts remain separate metadata; channel fields remain volts.

### D-013 — HTTP initial slice (superseded)
Approved by Yusuf, 2026-12-10 for the original local prototype only. HTTP/FastAPI are now legacy references and are not the primary device transport/ingestion.

## Decision rules

- D-018 alone does not authorize implementation or physical tests. D-019 authorizes firmware source integration only; it does not authorize enabling ADC acquisition, flashing, hardware tests, infrastructure changes or data migration.
- D-009/D-010 remain blocked. D-011's sensor-model mapping remains blocked; Rifky's ADC channel assignments are only VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE.
- D-015/016 implementation details must be validated with fixtures and service versions; they do not authorize a silent canonical schema change.
- Record later changes with date, approver, reason, affected docs/code and migration impact.
