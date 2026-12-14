# InfluxDB Schema Proposal

**Status:** Phase 1B raw telemetry schema implemented locally; retention and cardinality still require review before production. InfluxDB is the target primary time-series store; SQLite remains legacy/reference until cutover.

The query examples use Flux syntax and therefore assume InfluxDB 2.x; select and pin the exact service version in Phase 1 before provisioning.

## Bucket and precision

- Organization: `coffeenose` (local configurable value).
- Raw bucket: `coffeenose_raw`.
- Measurement: `sensor_telemetry`.
- Timestamp: event `timestamp_iso`, UTC, nanosecond storage precision. Node-RED should parse offset-aware timestamps and write UTC; do not substitute ingest time for event time. Preserve ingest time separately only as diagnostic metadata if needed.
- Proposed raw retention: no automatic expiry for local prototype until team defines disk budget; before production/demo, choose an explicit retention period and backup/export policy. A named indefinite retention policy can exhaust local storage.

## Rifky Progres 1 schema comparison — legacy, not adopted

The accompanying setup instructions and artifacts describe a different Influx layout:

| Item | Rifky Progres 1 | Current target |
|---|---|---|
| InfluxDB image/version | `influxdb:2` in setup instructions; exact patch version not pinned | `influxdb:2.7.12` |
| Organization | `enose_org` in setup instructions | `coffeenose` |
| Bucket | `sensor_data` | `coffeenose_raw` |
| Measurement | `enose_readings` | `sensor_telemetry` |
| Declared tags | `unit_id`, `sample_id`, `label`, `phase` | `device_id`, `unit_id`, `sample_id`, `data_origin`, `phase` |
| Event timestamp | No `timestamp_iso` in sketch payload; query output has Influx `_time` | UTC event `timestamp_iso`, written at nanosecond precision |
| Identity/provenance | No `message_id`, `device_id`, or `data_origin` in shown payload | Versioned v1 MQTT envelope and dedupe identity |

The setup text describes the legacy tags; the supplied function-node fragment and CSV do not independently prove the runtime tag schema or a device measurement. `progress_rifki/query.csv` is an annotated query result, not the canonical export. Do not merge buckets or rename measurements in place; any future migration requires a read-only inventory, explicit field/tag mapping, origin/provenance policy, duplicate review and a tested export/rollback plan. `docs/data-contract.md` and CSV v1 remain unchanged.

## Tags

| Tag | Source | Notes |
|---|---|---|
| `device_id` | MQTT topic/envelope | Required; same identity as `unit_id` |
| `unit_id` | canonical contract | Required for CSV/API continuity; duplicate identity value |
| `sample_id` | payload | Needed for sample comparison; expect cardinality growth and review scale |
| `data_origin` | payload | `DEVICE` or `SIMULATED`; never conflate |
| `phase` | payload | Canonical phase enum |

Do not use `message_id` as a tag by default because per-record uniqueness drives series cardinality. Do not put unbounded free text, labels, or firmware diagnostics in tags.

## Fields

- `s1` … `s6`: float volts; preserve incoming raw value. Null/missing channel is omitted from the point and rendered as unavailable, never zero.
- Optional `co2_ppm`, `temp_c`, `rh_pct`: write only provided, confirmed sensor values.
- `cycle_no`: integer; preserve exact integer semantics.
- `label`: optional team-assigned ground-truth string (field, not prediction).
- `message_id`: required string field for traceability/dedupe.
- `adc_s1` … `adc_s6`: optional integer fields if counts are available; preserve counts and do not replace voltage.
- Optional `schema_version`, firmware/software version and ingest diagnostic timestamp as fields only if agreed and useful for traceability.

Influx points omit JSON object `adc_counts`; Node-RED maps its keys to `adc_s1` … `adc_s6`. CSV export reconstructs the single compact JSON `adc_counts` cell. Mapping must be tested for null counts.

### Phase 1B implementation notes

The Node-RED telemetry flow writes line protocol to `/api/v2/write` with nanosecond precision using the event timestamp. A bucket-scoped write token is provided to Node-RED via `INFLUXDB_NODERED_TOKEN`; it is not stored in the flow export. Null channel/environment/count values are omitted. Phase 2 deploys `device_status` points using broker-observation time and stores device event time/retained-delivery state as fields; simulated status and LWT writes were runtime-tested. CSV reconstruction/export and automatic ledger pruning are not implemented.

### Phase 2 dashboard notes

The provisioned Grafana dashboard filters `sensor_telemetry` by the schema-backed `unit_id`, `data_origin`, and `sample_id` tags and native dashboard time range. It queries raw `s1`–`s6` values in Volts and pivots recent points into a metadata/history table. Omitted nullable fields remain absent/blank; dashboard queries do not synthesize zeros. Phase 2 adds a separate `device_status` flow; status/LWT has been runtime-tested with SIMULATED messages only and does not verify physical-device availability.

## Device status point

Use measurement `device_status` for broker availability/process state, separate from telemetry:

- Tags: `device_id`, `unit_id`.
- Fields: `availability` (`online`/`offline` string), `phase` (canonical enum), optional `firmware_version`.
- Timestamp: status event/flow-observed time; document which source is used.
- Retained broker state is an input signal, not proof of current reachability after restart; Grafana must show stale/unknown by age.

The status flow uses observation time as the point timestamp and records `device_timestamp` and `retained_delivery` fields. The Grafana query treats retained `online` as potentially stale and uses observation age. The Flux was tested directly against the local InfluxDB service; physical status is not available.

## Duplicate and conflict strategy

InfluxDB identifies a point by measurement + tag set + timestamp; writing the same point key merges/overwrites fields. It has no general unique constraint for `message_id`. Use the durable Node-RED `(device_id,message_id)` + payload-hash ledger proposed in `mqtt-specification.md`: same hash is a no-op; different hash is quarantined. Set ledger retention/cleanup consistently with the raw data retention. Test crash/restart and concurrent/redelivery cases. Do not claim exactly-once delivery.

Potential collision: distinct messages for same device/sample/phase at identical timestamp would map to one point. Either ensure trustworthy timestamp resolution/identity construction or revise point tags after cardinality review; never silently lose data.

## Query patterns (Flux examples; adapt to installed InfluxDB version)

Six-channel series over selected range:

```flux
from(bucket: "coffeenose_raw")
  |> range(start: v.timeRangeStart, stop: v.timeRangeStop)
  |> filter(fn: (r) => r._measurement == "sensor_telemetry")
  |> filter(fn: (r) => r._field == "s1" or r._field == "s2" or r._field == "s3" or
                       r._field == "s4" or r._field == "s5" or r._field == "s6")
  |> filter(fn: (r) => r.device_id == "${device_id}")
  |> aggregateWindow(every: v.windowPeriod, fn: mean, createEmpty: false)
```

Raw history for CSV should query all required fields over an explicitly selected range, pivot fields into rows by `_time` plus tags, preserve original points and sort ascending. Avoid aggregation/downsampling for dataset exports. Query every matching row; configure Grafana query/result limits above 200 and verify at least 200 exported records. For long ranges, use InfluxDB/API pagination or chunked export rather than silently truncating.

Sample comparison: filter `sample_id` to chosen IDs and plot `s1`…`s6` against time or compare phase-aligned raw readings. Any resampling/normalization must be a separate derived view, clearly named; raw data stays immutable.

## Dataset export

Export canonical columns in exact order from `data-contract.md`, plus the selected contract metadata (`data_origin`, `message_id`, `adc_counts`). Include all selected records, timestamp in UTC, nullable values as blank cells and `adc_counts` compact JSON. No 100-row cap; the outstanding export acceptance requires an export of at least 200 records and row-count reconciliation against the query. Export must identify filter/range and must not silently aggregate.
