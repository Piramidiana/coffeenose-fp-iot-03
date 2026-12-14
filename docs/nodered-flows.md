# Node-RED Flow Specification

**Status:** Telemetry ingestion is implemented and locally runtime-tested. Status/LWT validation/storage was deployed to the local flow and runtime-tested with simulated online/offline and abrupt-disconnect Will messages. Mosquitto password authentication and topic ACLs are active for the loopback-only local stack; some active-broker denial probes remain outstanding. Production-grade durable delivery remains unimplemented.

## Telemetry flow

1. **MQTT input:** subscribe QoS 1 to `coffeenose/+/telemetry`; retain topic alongside payload.
2. **Decode + validation:** require JSON object; validate schema version, topic/envelope identity, required fields, UTC-aware timestamp, phase, origin, finite volts/null, integers and message ID. Reject unknown/incompatible keys according to `data-contract.md` and `mqtt-specification.md`.
3. **Idempotency/conflict:** persistent context/ledger lookup by `(device_id,message_id)` and canonical payload hash. Identical replay is a no-op; same ID/different content is conflict. Storage implementation and retention need a tested choice; avoid volatile in-memory-only state for acceptance.
4. **Normalize:** convert event time to UTC; map `device_id` → `unit_id`; convert `adc_counts.s1..s6` to optional numeric fields without coercion; keep `s1`–`s6` in volts. Preserve canonical raw values and origin. Attach ingest diagnostics separately if required.
5. **InfluxDB write:** write `sensor_telemetry` to `coffeenose_raw` with tag/field schema in `influxdb-schema.md`; check write response before marking processed.
6. **Error route:** malformed, conflict, unsupported-version, broker parse, context-store, and Influx write errors go to bounded structured log and optional local quarantine/dead-letter store. Do not retry permanent invalid payloads indefinitely. Retry transient storage/network failure with bounded backoff; do not acknowledge/forget until durable handling is defined.
7. **Logging/metrics:** log event ID, device ID, outcome and reason; avoid full payload/credentials by default. Track counts for accepted, duplicate, invalid, conflict, retry and write failure. Rate-limit repeated failures.

## Status flow

The checked-in flow subscribes at QoS 1 to `coffeenose/+/status`, validates schema, topic/device identity, UTC event timestamp, availability, phase and firmware version, then writes measurement `device_status`. Influx point time uses flow-observation time; the device timestamp is stored separately, and `retained_delivery` marks retained replay where the MQTT node reports it. This distinguishes event time from broker observation, but a retained `online` update is not proof of a live connection. The dashboard query maps retained messages and old observations to stale states. Status is separate from canonical telemetry/CSV.

## Acceptance tests for Phase 2

- valid SIMULATED and DEVICE fixtures produce separate origin values;
- invalid schema/topic/origin/phase/non-finite data never reaches raw bucket;
- identical QoS redelivery produces one logical record;
- same `message_id` with changed payload is surfaced as conflict;
- transient Influx failure recovers without silent data loss (or documented bounded-loss behavior);
- restart preserves required dedupe state and data;
- raw volts/counts/timestamps/sample metadata match the input contract.

Keep Node-RED flow logic limited to validation, normalization, routing, idempotency/error handling, and storage; do not add unrequested business rules or ML transforms.

### Implemented flow and known limits

Source export is `infrastructure/nodered/flows.json`; validation/ledger/line-protocol logic is `infrastructure/nodered/telemetry-gate.js`. The flow subscribes to `coffeenose/+/telemetry` at QoS 1, rejects unknown/incompatible fields and identity mismatch, maps `device_id` to `unit_id`, and writes the raw measurement to InfluxDB. Invalid/conflict/duplicate/write outcomes are recorded as bounded diagnostics in Node-RED context and rate-limited in logs; payloads and credentials are not logged.

The localfilesystem context ledger uses a SHA-256 hash, has a hard limit of 100,000 identities, and does not evict entries. Filesystem context persistence is not a transactional WAL: abrupt process/host failure can occur before context flush or between Influx success and ledger commit. Writes are serialized within one Node-RED process, but this is not a distributed lock. There is no broker dead-letter queue, durable MQTT-to-Influx outbox, retry scheduler, ledger cleanup policy, or exactly-once guarantee. Failed writes remove the pending ledger entry so a redelivery can retry; operators must inspect bounded diagnostics and verify data after outages.

Status flow was deployed while preserving the existing Node-RED tabs and runtime-tested locally with SIMULATED records. The Grafana query was evaluated against InfluxDB. No physical device status is present or claimed; no physical-device credentials are provisioned.

## Rifky Progres 1 fragment — compatibility findings

`progress_rifki/flows.json` contains a Function Node only; its referenced downstream node is not included in the fragment. The accompanying setup text describes MQTT input on `coffeenose/U1/data` and an InfluxDB 2 output to `sensor_data` / `enose_readings`, with `unit_id`, `sample_id`, `label`, and `phase` tags. This differs from this target flow's `coffeenose/+/telemetry` subscription and `coffeenose_raw` / `sensor_telemetry` schema. The text's connection values and any embedded secrets are not reproduced.

The function fragment converts values with `Number(x) || 0`, defaults identity/label/phase values, and does not validate schema version, topic/payload identity, timestamps, origin, stable message IDs, replay or conflict. ADC failure is already converted to zero in the sketch. This means unavailable/error values can be stored as plausible zeros and missing metadata can be fabricated. The fragment is not a safe adapter and was not imported or deployed. See `mqtt-specification.md` and `migration-plan.md`.
