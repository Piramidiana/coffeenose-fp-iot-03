# Legacy-to-Target Migration Plan

## Decision

Target primary architecture:

```text
ESP32-C3 → Wi-Fi/MQTT → Mosquitto → Node-RED → InfluxDB → Grafana
                                      └─────── ML boundary (separate PCA + SVM)
```

The previous HTTP → FastAPI → SQLite → React stack is **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. It is retained as-is during this documentation phase. No source migration, dual production pipeline, database migration, or deletion is authorized by this document.

## Preserve and classify existing work

- FastAPI + SQLite and API tests: retain for historical reference; not primary ingestion/persistence.
- HTTP simulator: retain; label legacy. New simulator must publish MQTT through the target pipeline.
- React dashboard and its CSV exporter: retain; legacy monitoring prototype. It currently exports only loaded latest-page records (up to 100); it does not meet ≥200-row target.
- `docs/data-contract.md` v1 and firmware diagnostics scaffold: preserve; use documented field meanings and hardware unknowns.
- Existing local SQLite database: do not delete or migrate without explicit plan/backup and approval.
- Keep old path isolated from new pipeline; no device dual publish/dual write in production/demo without approved temporary test plan.
- Preserve `progress_rifki/` as user-supplied migration evidence; do not deploy its Function Node fragment, import its Grafana JSON, or mix its Influx records into `coffeenose_raw` without an approved migration plan.

## Migration gates

1. **Documentation/decision gate:** agent rules and docs align; decisions and proposed transport/data mappings explicit. Completed.
2. **Infrastructure gate (Phase 1A):** Compose/config files and volumes are prepared; runtime rendering/startup, secrets and connectivity were validated locally. Backup/restore behavior remains untested.
3. **Simulation gate (Phase 1B):** MQTT fixtures pass Node-RED validation, replay/conflict/error handling and Influx persistence tests. Local flow is implemented; filesystem ledger crash durability and outage recovery remain limited and are not production sign-off.
4. **Dashboard/export gate:** Phase 2 Grafana panels, datasource, origin/unit/sample/time filters, and fixture queries are locally validated. The ≥200-record complete canonical CSV export/reconciliation acceptance remains outstanding; dashboard completion is not a cutover gate pass.
5. **Phase 3 firmware software:** configurable ESP32 Wi-Fi/MQTT transport and simulated broker→Node-RED→Influx compatibility checked; compile-only build passed for the generic `esp32-c3-devkitm-1` target with ADC disabled. This does not establish exact SuperMini compatibility, upload, or physical integration. **Hardware gate:** exact board and physical electronics must be verified before ADC acquisition and supervised MQTT delivery.
6. **Cutover gate:** end-to-end tests, runbook, data integrity and recovery reviewed; Yusuf explicitly approves migration/cutover.

Only after the cutover gate may a separate approved task deprecate or archive legacy code. Do not remove old data/source in the migration implementation without explicit approval.

## Data continuity and CSV

Map existing HTTP fields to the MQTT envelope using `mqtt-specification.md`; keep `s1`–`s6` raw volts and preserve sample/cycle/phase/origin/message identity. Preserve old SQLite files and exports as legacy datasets, clearly label their origin and provenance. Do not mix old and new records without a source/system identifier and duplicate review. New Grafana export must meet complete selected-range ≥200-row requirement (see `influxdb-schema.md` and `grafana-dashboard-specification.md`).

## Rifky Progres 1 audit — no migration performed

The incoming source/configuration is a separate legacy line and conflicts with current target conventions:

| Layer | Rifky evidence | Current target | Required decision before future integration |
|---|---|---|---|
| Board/build profile | Step guide says “ESP32C3 Dev Module”; sketch itself does not establish the exact fitted module | `platformio.ini` uses provisional `esp32-c3-devkitm-1` | Identify exact board/module and reconcile build profile before compile/flash |
| Firmware libraries | Adafruit ADS1X15 + PubSubClient + Arduino `Wire`/Wi-Fi | ArduinoJson + 256dpi MQTT transport + Adafruit ADS1X15; source-mapped acquisition is compile-time disabled | Keep transport separate from hardware proof; compile and host-test first, then enable only after electrical verification |
| MQTT topic | `coffeenose/U1/data`; port 1883; PubSubClient default publish QoS is 0 | `coffeenose/{device_id}/telemetry`; QoS 1 | Confirm device identity/topic and QoS; do not broaden Node-RED subscription implicitly |
| Local service setup/security | Guide uses anonymous Mosquitto and host-wide published ports; service tags include floating `latest`/major tags | Pinned local services; host ports bind to loopback; anonymous broker is explicitly local-only | Do not expose either configuration to a network as-is; select secured broker auth/ACL/TLS and pin versions for device tests |
| Telemetry envelope | `unit_id` only; no `device_id`, schema version, event timestamp, origin or message ID | Versioned MQTT envelope, `DEVICE`/`SIMULATED`, UTC event time and stable ID | Add a reviewed adapter; preserve source provenance and reject ambiguous labels/values |
| Sensor values | `computeVolts()` output; ADS init failure represented as `0.0`; optional environment fields emitted as zero | Raw Volts; unavailable is null; optional sensors only if confirmed | Resolve physical input limits, source failures, sensor presence and calibration; never reinterpret zeros after the fact |
| Sample metadata | `cycle_no` fixed at 1; static sample ID and `FRESH` label | Per-measurement cycle, stable sample identity; `label` is team ground truth only | Assign run/session identity and verify label provenance; no retroactive ground-truth claim |
| Node-RED | Partial Function Node; defaults and `Number(...) || 0` coercion | Strict topic/schema validation, identity mapping, dedupe/conflict and bounded errors | Rebuild/test a complete flow separately; do not import partial fragment |
| Influx | `sensor_data` / `enose_readings`; setup says tags `unit_id`, `sample_id`, `label`, `phase` | `coffeenose_raw` / `sensor_telemetry`; distinct fields/tags and nanosecond event time | Inventory actual retained data, organization, field/tag types and time semantics before any copy/export |
| Dashboard/export | Dashboard JSON saved from Grafana 13.4.0; query CSV is Influx annotated output | Provisioned Grafana 11.4.0; canonical CSV v1 is unchanged | Convert/test dashboard API compatibility; rebuild canonical exporter and reconcile rows |

Source review also found plaintext Wi-Fi credentials and example database credentials/tokens in the supplied Rifky source/setup artifacts; values are intentionally not copied here. Treat them as exposed: rotate the Wi-Fi credential and revoke/rotate any usable database token, and avoid committing these reference files unredacted. The supplied file list contains a Function Node fragment, CSV query output, dashboard JSON and two HEIC images; no standalone Node-RED/Influx/Grafana screenshots or complete flow export were present in `progress_rifki/` at audit time. The source-level hardware mapping remains **NOT VERIFIED ON HARDWARE**. Phase 1 firmware source integration now exists behind a disabled-by-default gate; no firmware has been built/flashed and no hardware reading is claimed.

### Phase 1 reconciliation update

The main firmware now includes the documented S1–S6 ADS1115 mapping and emits null for unavailable channels/counts; the checked-in build profile sets `COFFEENOSE_ENABLE_ADC=0`. Topic, v1 envelope, sample ID configuration, UTC/message identity, QoS 1, queue/reconnect, retained status/LWT are preserved. `adc_counts` is emitted as an object keyed by `s1`–`s6`; no canonical CSV columns or meanings changed. The legacy topic, bucket `sensor_data`, measurement `enose_readings`, tags/field layout, PubSubClient behavior and Grafana 13.4.0 artifact are not adopted. Node-RED's `coffeenose/+/telemetry` consumer remains the target; any legacy-data import requires a separately tested adapter.

The local `infrastructure/.env` was inspected without revealing values and was not modified. Variable names and set/blank/placeholder classifications were checked; all current entries are set rather than generic placeholders. Its keys include InfluxDB, Grafana and Node-RED secrets. Rotation/recovery checklist:

- Rotate the Wi-Fi password found in Rifky's source/setup; revoke any reusable database token and rotate any example database username/password that may have been active.
- Current local InfluxDB admin/bootstrap password and token are secret-bearing; rotate with the running service's supported account/token APIs, then update the ignored `.env` and recreate only affected containers. A newly edited `.env` does not change initialized credentials in `influxdb_data`/`influxdb_config`.
- Grafana admin credentials may persist in `grafana_data`; changing Compose environment values alone may not reset an existing admin password. Use Grafana's authenticated password-rotation procedure.
- `NODE_RED_CREDENTIAL_SECRET` protects encrypted credentials in `nodered_data`; rotating it without a migration/re-encryption plan can make stored credentials unreadable. Back up and follow Node-RED's supported secret migration process before rotation.
- Mosquitto is currently anonymous, so it has no broker password to rotate; introduce per-device users and topic ACLs only in approved Phase 2.

Do not remove volumes. Mosquitto currently allows anonymous access but host-publishes only to loopback. LAN testing is blocked until a separately approved Phase 2 supplies authenticated per-device users, ACLs, device-reachable endpoint and TLS/trusted-network decision.

### Phase 2 security/pipeline source update

Phase 2 added unactivated Mosquitto secure-config/ACL templates, deployed Node-RED status/LWT validation and `device_status` writes, and a Grafana status panel query. The active anonymous Mosquitto configuration and loopback port binding remain unchanged; no LAN port was opened. The user created scoped Influx writer/reader tokens and added their local values to `.env`; Compose now maps them only to Node-RED and Grafana respectively, while the bootstrap token is retained for Influx initialization. The scoped read/write tokens were verified without exposing values, Compose config passed, and only Node-RED/Grafana were recreated after their volumes were archived and verified. A SIMULATED QoS 1 telemetry record reached `sensor_telemetry`; null/zero behavior passed; simulated online/offline and abrupt-disconnect LWT reached `device_status`; the Grafana datasource and status Flux query returned healthy results. Node-RED flow deployment preserved the existing tab and added the status nodes.

Backup archives are under the user's Documents `CoffeeNoseBackups/phase2-2026-12-11` folder, outside Git. Archive listing was verified. Windows EFS encryption was unsupported on this location; current files inherit user/SYSTEM/Administrators-only ACLs but are **not encrypted**. Keep them local/protected and move to encrypted backup storage before off-device retention. No restore rehearsal was done. The exposed Progress 1 Wi-Fi/database credentials have not been rotated/revoked. Mosquitto auth/ACL tests, Windows Firewall review, LAN access, complete CSV export ≥200 rows, and physical hardware remain pending.

### Recommended order for a separately approved implementation

1. Rotate exposed Wi-Fi credentials and establish safe secret provisioning.
2. Obtain schematic/BOM, exact board/module and datasheets; verify actual SDA/SCL, ADS population/addresses, ADC wiring/range, sensor population/models and relay/pump circuits under hardware-owner supervision.
3. Agree identity (`device_id`/`unit_id`), sample/session ID, timestamp source, cycle/phase semantics, label provenance, null/error representation, origin and message identity. Preserve CSV v1 unless a separately reviewed/versioned decision approves otherwise.
4. Build a strict compatibility adapter/test fixtures; test malformed, missing, ADC-failure, duplicate/conflicting and timestamp cases before any production publish.
5. Resolve broker reachability/security and QoS, status/LWT receipt-time semantics, then test reconnect behavior without blocking sampling.
6. Inventory/export old Influx data read-only, compare Grafana 13.4 dashboard requirements with 11.4, and validate a migration/export in a separate test bucket before any production import.
7. Only after those gates, implement and physically test the approved integration; retain legacy applications and all existing data until explicit cutover approval.

## Risks and mitigations

- **Schema drift:** version payloads; contract tests in simulator/Node-RED; explicit device/topic identity mapping.
- **At-least-once delivery and Influx overwrite:** durable dedupe/hash/conflict handling; test restart and same-time collisions.
- **Influx tag cardinality/storage:** keep message IDs out of tags; review sample/device tag cardinality and raw retention.
- **Legacy/new duplicate data:** do not dual-publish or merge by default; label source and use explicit cutover window.
- **Operational secrets/network exposure:** local-only ports/ACLs; environment placeholders; no credentials in Git.
- **False hardware confidence:** retain UNKNOWN statuses; do not turn on GPIO/relay/pump or infer ADC wiring.
- **Export truncation:** verify ≥200 records and use pagination/chunking if Grafana limits.
- **ML traceability:** predictions remain separate and keyed to device/sample/time/model version.
