# MQTT Specification — Proposed v1 Mapping

**Status:** Telemetry mapping and ESP32 transport are implemented to documented limits. Phase 2 Node-RED status/LWT validation/storage is runtime-tested with simulated status, including a broker Will. Mosquitto password authentication and explicit per-user ACLs are active. A U1 account passed software broker/Node-RED tests with SIMULATED telemetry; the host port remains loopback-only while a safe LAN/firewall scope is unresolved. No ESP32 upload or connectivity is claimed. Primary device transport is MQTT; old HTTP is legacy only.

## Topics

- Telemetry: `coffeenose/{device_id}/telemetry`
- Availability/process status: `coffeenose/{device_id}/status`
- Device ID must be a bounded MQTT-safe identifier (letters, digits, `_`, `-`); no wildcard characters or secrets.
- Node-RED subscribes to `coffeenose/+/telemetry` and `coffeenose/+/status`; validate the topic ID against payload identity.

## Telemetry JSON

Retain the v1 telemetry field meanings and required fields from `data-contract.md`. MQTT envelope adds required `device_id`; it MUST equal the topic `{device_id}` and maps to canonical `unit_id`. The recommended implementation payload is:

```json
{
  "schema_version": "1.0",
  "device_id": "device-identifier",
  "timestamp_iso": "2026-01-01T00:00:00Z",
  "unit_id": "device-identifier",
  "sample_id": "sample-session-id",
  "label": null,
  "cycle_no": 1,
  "phase": "SAMPLING",
  "s1": null, "s2": null, "s3": null,
  "s4": null, "s5": null, "s6": null,
  "co2_ppm": null, "temp_c": null, "rh_pct": null,
  "data_origin": "SIMULATED",
  "message_id": "stable-message-id",
  "adc_counts": null
}
```

Illustration only; nulls are not sensor data. A physical device must use `data_origin: "DEVICE"`. `s1`–`s6` remain raw volts. Optional environmental fields require confirmed sensors; do not derive ppm from MQ voltage. `adc_counts` is optional metadata.

### Field requirements and versioning

- Required: `schema_version`, `device_id`, `timestamp_iso` (UTC ISO-8601 with timezone), `unit_id`, `sample_id`, `cycle_no`, `phase`, `data_origin`, `message_id`, and channel keys `s1`–`s6` (each finite number in volts or null).
- Optional/null: `label` (team ground truth only), `co2_ppm`, `temp_c`, `rh_pct`, `adc_counts`.
- Firmware ADC failure/unavailability is encoded as null for the channel voltage and matching `adc_counts.sN`; a numeric zero is a reading only when the ADC responded and conversion completed. The ADS1115 library does not expose a distinct I²C conversion-error result, so firmware checks address ACK before each conversion; a communication race during conversion remains a limitation.
- `device_id == unit_id`; `device_id == topic segment`.
- Allowed phases: `IDLE`, `BASELINE`, `SAMPLING`, `RECOVERY`, `ERROR`; origin: `DEVICE`, `SIMULATED`.
- Reject unknown incompatible schema versions and malformed/non-finite values. Node-RED must not silently coerce units.
- The v1 canonical CSV/data model stays unchanged. `device_id` is MQTT envelope/topic identity; Node-RED maps it to `unit_id`. This is a proposed transport-level extension, not approval to mutate the canonical CSV. If duplicate `unit_id` is rejected by the team, revise envelope before implementation.
- Future incompatible JSON changes require a new `schema_version`; consumers must route/quarantine unsupported versions. Additive optional fields require documented compatibility policy and downstream tests.

## Status and Last Will

Status is a separate versioned message, not a measurement/CSV row:

```json
{
  "schema_version": "1.0",
  "device_id": "device-identifier",
  "timestamp_iso": "2026-01-01T00:00:00Z",
  "availability": "online",
  "phase": "IDLE",
  "firmware_version": "unknown"
}
```

Publish `online` on connect and configure a retained LWT `offline` on the same status topic. Status consumer must show last update time and stale/unknown when no recent status is observed; retained `online` alone is not proof of a currently connected device after broker restart. LWT timestamp should be broker/flow observation time if device cannot provide one; distinguish it from device telemetry time. Never include credentials.

## QoS, retain, delivery and reconnect

- Proposed telemetry QoS 1 (at-least-once); Node-RED must expect redelivery and deduplicate. QoS 2 is not assumed to make downstream Influx writes exactly-once.
- Status QoS 1 and retained; telemetry is **not retained** to avoid replaying stale sensor readings as fresh.
- Bounded exponential reconnect backoff with jitter; preserve unsent messages in a bounded device queue if memory permits and document drop policy. Never block acquisition indefinitely. Queue durability/capacity is TBD for confirmed board.
- Client IDs must be stable/unique per device. Use explicit per-device ACLs so each device publishes only its assigned telemetry/status topics; usernames need not equal `device_id`. U1 uses username `coffeenose-u1` and topics `coffeenose/U1/telemetry` and `/status`. Node-RED may subscribe to device telemetry/status patterns. Password hashes remain in the private Mosquitto auth volume; firmware credentials remain in the ignored local secrets header.
- On invalid payload, wrong topic identity, unsupported version or conflicting message ID: do not write to InfluxDB; route to a bounded error/quarantine/log path without echoing secrets or flooding logs.
- Phase 3 firmware keeps at most eight telemetry payloads in RAM, drops the newest when full, and does not claim persistence across reset. It never creates telemetry by itself: a later verified acquisition producer must call the submission boundary with real voltage readings. Status messages are independent of this telemetry queue.
- Current broker authentication/ACL configuration is active and host publication remains loopback-only with no TLS. U1 auth, allowed-topic publication, cross-device non-delivery, anonymous rejection, Node-RED/Influx receipt and existing SIMULATED account access were runtime-tested using software clients. The Windows Wi-Fi profile is Public and the ESP32 source IP is not known; a LAN binding/firewall rule is therefore not yet applied. Before device testing, establish a narrow device-source firewall scope and verify there is no internet/router exposure. Plaintext MQTT risk is explicitly accepted for the intended local network; never bind anonymous MQTT to LAN.
- The Will's `timestamp_iso` is serialized when the client configures its connection (or set to epoch if NTP has not synchronized); it cannot represent actual broker disconnect time. A status consumer must record broker observation time for offline and treat retained `online` state as potentially stale.

## Idempotency proposal

`message_id` is stable per measurement. Node-RED checks `(device_id, message_id)` using persistent dedup state and a canonical payload hash: identical replay is ignored; same identity with changed content is logged as a conflict. InfluxDB point overwrite semantics are a secondary idempotency aid, not a unique constraint. The local implementation and its tested limits are described below; production durability/retention remains an open gate.

### Phase 1B local implementation

The Node-RED telemetry flow uses the `localfilesystem` context store for a SHA-256 hash ledger keyed by `(device_id,message_id)`, serializes Influx writes through a bounded in-memory/persisted queue, ignores an identical committed replay, and rejects a changed payload as a conflict. The ledger is capped at 100,000 entries and then refuses new identities rather than evicting dedupe history. No ledger cleanup/retention policy is yet defined. Node-RED's filesystem context cache is not a transactional write-ahead log: abrupt termination during its flush interval or between Influx success and ledger commit leaves a crash window. The flow is at-least-once/best-effort dedupe, not exactly-once; same-point Influx overwrite is a secondary safeguard.

## Legacy HTTP mapping

The existing HTTP JSON already uses `unit_id`, `schema_version`, `timestamp_iso`, `message_id`, origin, phases, voltage channels and optional ADC counts. MQTT adds `device_id` at the envelope and topic; after validation Node-RED removes the transport-only duplicate and maps the record to the same canonical telemetry/CSV field order. Legacy HTTP remains only a migration/reference path, not a primary parallel pipeline.

## Rifky Progres 1 comparison — audit only

`progress_rifki/sketch_dec10a.ino` publishes to the legacy topic `coffeenose/U1/data` on port 1883 using PubSubClient. This is incompatible with the target `coffeenose/{device_id}/telemetry` and the current Node-RED subscription `coffeenose/+/telemetry`; the legacy message will not reach that flow unchanged. The firmware source shown does not add `schema_version`, `device_id`, `timestamp_iso`, `data_origin`, or `message_id`; it also fixes `cycle_no` to 1 and uses one hardcoded sample ID/label. It is not a valid payload for this v1 target contract. The six-channel acquisition mapping, Adafruit ADS1X15 / `GAIN_ONE` / `computeVolts()` method, and 1000 ms sampling interval have been carried into the current firmware source behind `COFFEENOSE_ENABLE_ADC=0`; they remain source-derived only, and the acquisition path is not enabled or hardware-verified.

The companion `progress_rifki/flows.json` is only a Function Node, not a complete importable MQTT→Influx flow. It converts missing, null, invalid and zero values using `Number(value) || 0`, defaults IDs/phase/label, and therefore can fabricate zeros/default metadata and conceal invalid readings. It does not implement target topic identity validation, schema version, deduplication, conflict handling, UTC event timestamps, or durable error handling. Do not merge or deploy it as the target flow.

The source also hardcodes Wi-Fi credentials (not reproduced here), waits indefinitely for Wi-Fi, and retries MQTT in a blocking loop with a fixed delay. There is no status topic, retained online state, or Last Will. ADC initialization failure maps the affected sensor values to `0.0`, which contradicts this contract's rule that unavailable values are null and not zero. Treat credentials in the provided evidence artifacts as exposed and rotate them. These findings are source-code review, not a claim that the specific hardware or network behavior was independently tested.

No contract or topic migration is approved by this audit. A future adapter must explicitly version/normalize the payload, source event timestamps, distinguish `DEVICE` from `SIMULATED`, preserve unavailable channels as null, assign stable message IDs and handle sample/label provenance before data enter the target pipeline.
