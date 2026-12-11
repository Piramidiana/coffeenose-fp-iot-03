# CoffeeNose Data Contract

**Canonical record contract:** v1.0 below. Its existing field meanings and CSV order remain unchanged. The approved MQTT transport mapping adds `device_id` at the envelope/topic and is implemented/tested by the target Node-RED fixture path; it does not add a column to canonical CSV. Do not treat legacy HTTP or Rifky's Progres 1 payload as the primary contract.

## Canonical CSV field order (v1.0)

```csv
timestamp_iso,unit_id,sample_id,label,cycle_no,phase,s1,s2,s3,s4,s5,s6,co2_ppm,temp_c,rh_pct,data_origin,message_id,adc_counts
```

This exact order applies to dataset exports. `adc_counts` is one compact JSON cell or blank. CSV must preserve all selected records and support ≥200 rows; the legacy React export's 100-record cap is not sufficient for the target.

## Canonical fields

| Field | Type | Meaning |
|---|---|---|
| `timestamp_iso` | string | UTC ISO-8601 timestamp with timezone; event time |
| `unit_id` | string | Stable device/unit identifier |
| `sample_id` | string | Stable sample/session identifier |
| `label` | string/null | Team-assigned ground-truth label only |
| `cycle_no` | integer | Non-negative measurement cycle |
| `phase` | enum | `IDLE`, `BASELINE`, `SAMPLING`, `RECOVERY`, `ERROR` |
| `s1`–`s6` | finite number/null | Raw channel voltage in **Volts**; no ppm inference |
| `co2_ppm` | finite number/null | Only if a confirmed CO₂ sensor and valid calibrated reading exist |
| `temp_c` | finite number/null | °C only if confirmed sensor and value exist |
| `rh_pct` | finite number/null | % only if confirmed sensor and value exist |
| `data_origin` | enum | `DEVICE` or `SIMULATED`; preserve visibly |
| `message_id` | non-empty string | Stable identity for one telemetry message |
| `adc_counts` | object/null | Optional counts keyed by `s1`–`s6`, non-negative integer/null; does not replace voltage |

`label` is not an ML prediction. Prediction records are separate and traceable to device/unit, sample, timestamp and model name/version.

## MQTT mapping proposal

MQTT topic is `coffeenose/{device_id}/telemetry`; payload is defined in `mqtt-specification.md`. The MQTT envelope includes `device_id`, which must match topic segment and canonical `unit_id`. Node-RED validates identity then maps to canonical record. `device_id` is transport metadata and is not added to the canonical CSV header in this phase. Topic/status messages are not measurement rows.

The existing JSON v1 field set (`schema_version`, timestamp, `unit_id`, sample/cycle/phase, channels, optional environment, origin, message ID, ADC counts) remains the data source of truth. MQTT adds only an identity envelope for routing. This proposal does not alter sensor units or field meaning. Contract changes beyond this transport mapping require versioning and cross-component approval.

## Required validation

- Timestamp parseable, timezone-aware and normalized to UTC; preserve event time.
- IDs non-empty; `device_id` must agree with topic and `unit_id`.
- `cycle_no` non-negative integer; phase and origin from enumerations above.
- `s1`–`s6` and optional numeric values finite number or null. Missing/unavailable is not zero.
- Do not report MQ voltages as ppm without documented, validated sensor-specific calibration.
- `adc_counts`, if present, contains only `s1`–`s6`; counts are non-negative integers or null.
- For firmware ADC acquisition, a channel with no responding configured ADC or a failed/non-finite conversion is represented by `null` in both that `sN` voltage and `adc_counts.sN`. A measured zero count/voltage is valid only when ADC communication and conversion succeeded; consumers must not infer failure from numeric zero.
- Stable `message_id`; identical redelivery is a no-op; same ID with different content is conflict/quarantine. MQTT QoS is not exactly-once.
- Unsupported schema version, malformed JSON, identity mismatch and invalid values are rejected before InfluxDB write.
- Keep raw values immutable. Any transformed/aggregated features are stored separately and labelled.

## Versioning and backward compatibility

- `schema_version: "1.0"` denotes canonical v1.0. Incompatible field meaning/type changes require a new version.
- MQTT envelope mapping is a transport extension; consumers of legacy HTTP continue using v1 canonical fields during the migration reference period.
- Node-RED performs the documented `device_id` → `unit_id` mapping. Do not require MQTT `device_id` in the legacy HTTP contract.
- During migration, do not merge old SQLite/HTTP and new Influx/MQTT records without source provenance, timestamp/id collision analysis and explicit approval.
- Additive fields require compatibility review; unknown fields are not silently repurposed.

## Prediction boundary (pending ML owner)

Keep predictions separate. Proposed identity/provenance fields: `device_id`/`unit_id`, `sample_id`, prediction timestamp, `predicted_label`, `model_name`, `model_version`, and optional confidence only if its semantics/calibration are agreed. Feature order, scaling, PCA, artifact, class order and confidence remain UNKNOWN.

## Historical decision context

The original v1 choices for `data_origin`, `message_id`, and optional `adc_counts` were approved 2026-12-10 (D-006–D-008). HTTP was once selected for the initial software slice (D-013), but is superseded as primary transport by the architecture migration decision; see `decision-log.md`. Existing API/CSV implementation remains preserved as legacy.

## Rifky Progres 1 compatibility note — non-normative

The source in `progress_rifki/sketch_dec10a.ino` does not emit the full v1 record: `schema_version`, `device_id`, `timestamp_iso`, `data_origin`, and `message_id` are absent; `cycle_no` is fixed; and the sample ID/label are hardcoded. Its legacy topic is `coffeenose/U1/data`. The companion Function Node substitutes zero/defaults for missing and invalid fields. These records are not v1-conforming and must not be relabelled or silently converted as though they were.

`progress_rifki/query.csv` is an annotated Influx query result, not canonical CSV v1. Its columns include Influx query metadata and `_field`/`_value`; it does not have the required canonical header/order or complete identity/origin/message/ADC-count fields. Keep the canonical header and field meanings above unchanged. Any future migration or additions require a separate documented contract decision, provenance, tests and explicit approval.
