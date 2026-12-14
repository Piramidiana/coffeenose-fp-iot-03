# Grafana Dashboard Specification

**Status:** Phase 2 Grafana dashboard implemented and locally provisioned from files. The legacy React dashboard remains preserved. The separate canonical CSV v1 export script has passed a 200-row SIMULATED reconciliation; the dashboard history table itself remains capped at 100 rows and is not the exporter.

## Datasource and variables

- InfluxDB datasource points to local `coffeenose_raw` bucket using credentials supplied outside Git.
- Dashboard variables: `device_id`, time range, `data_origin`; sample selector for comparisons. Defaults must not mix DEVICE and SIMULATED without a visible origin distinction.
- Show UTC/source time clearly and allow local display only as a presentation setting.

## Required panels

1. **Device status:** availability from status topic/Influx status record; last-seen age; stale/unknown state. Do not imply online solely from old retained status.
2. **Latest measurement:** timestamp, device/unit, sample, cycle, phase, origin, message ID; latest values with units and nulls.
3. **Six sensor time series:** S1–S6 as separate series/panels; y-axis labelled Volt; no ppm conversion; gaps for missing channels.
4. **Measurement history:** table with timestamp, IDs, cycle, phase, S1–S6, optional confirmed environment values, origin, message_id.
5. **Sampling phase:** phase timeline/state with canonical values; distinguish unknown/stale status.
6. **Sample comparison:** select sample IDs and compare raw voltage traces. Any alignment/aggregation must be labelled and must not modify source data.
7. **Data origin:** visible DEVICE/SIMULATED indicator/filter on overview, chart and table; simulated fixtures must never look like physical data.
8. **ML prediction (after integration only):** predicted label, sample ID, prediction timestamp, model name/version; no panel with fabricated outputs; no confidence unless agreed semantics/calibration exist.

## CSV/data export

The history query/export must preserve canonical CSV order from `data-contract.md`, including timestamp, unit/sample/cycle/phase, channels, optional fields, origin, message ID and ADC counts serialization. Export all rows selected by the user, not only the most recent 100. Acceptance gate: query and export a fixture containing **at least 200 records**, reconcile exported row count with selected query, verify required header/order, nulls, origin and `adc_counts` JSON. If Grafana UI/query limits truncate results, use a documented paged/chunked InfluxDB export; never call a truncated export complete.

Dashboard provisioning, panel JSON and query syntax are validated for the Phase 2 local deployment below. The separately implemented canonical exporter is described in `infrastructure/scripts/export-canonical-csv.js`; its SIMULATED 200-row check does not imply physical DEVICE data or remove the dashboard table's 100-row display limit.

## Phase 2 implementation

`infrastructure/grafana/dashboards/coffeenose-telemetry.json` is automatically loaded by the file provider in `infrastructure/grafana/provisioning/dashboards/coffeenose.yml`. Compose mounts both provisioning and dashboard directories read-only; the dashboard uses datasource UID `coffeenose-influxdb`.

- Time range: Grafana's native UTC time picker; default is the last 24 hours.
- Variables: `data_origin` (defaults to `SIMULATED`), schema-backed `unit_id` (sourced from the duplicate device identity tag and filtered by origin), and multi-select `sample_id` for comparing raw samples. Tag-value lookups cover retained history.
- Panels: visible selected-origin/provenance banner; six-channel raw-voltage time series; most recent 100 telemetry rows with timestamp, identity, sample, phase, cycle, message ID, populated channel/environment/count fields; a sample-phase state timeline derived from each point's required `cycle_no` marker (not a device status signal); and an explicit status/interpretation panel.
- Missing sensor values are not stored as zeros. The simulated fixture has no readings for S2/S4, so they correctly have no plotted samples/table cells; the populated channels are S1, S3, S5, and S6. The panel query includes all `s1`–`s6` values when present.
- The Phase 2 status/LWT path is deployed in Node-RED and its Grafana status panel query was runtime-tested against simulated `device_status` records, including offline after a broker Will. No real hardware status is present; no-data is UNKNOWN. It distinguishes offline, online, stale and retained/possibly-stale states and does not infer status from telemetry recency. There is no ML prediction panel.
- Validation against Grafana 11.4.0 and InfluxDB 2.7.12 confirmed the provisioned dashboard, datasource health, variable query results, populated chart/table queries, and empty results for unmatched unit/origin/sample/time selectors.

The table is deliberately limited to the latest 100 rows for this dashboard milestone. It is not a canonical CSV export and does **not** satisfy the separate ≥200-row complete-export acceptance gate. Pagination/full selected-range export and CSV header/row reconciliation remain outstanding. Hardware/DEVICE verification is not runtime-validated.

## Rifky dashboard artifact — not adopted

`progress_rifki/coffeenose-1796888133297.json` identifies itself as saved from **Grafana v13.4.0**; its Flux query targets bucket `sensor_data` and measurement `enose_readings`, and its dashboard title is `coffeenose`. The current Compose target pins Grafana **11.4.0**, with bucket `coffeenose_raw` and measurement `sensor_telemetry`. The Rifky dashboard JSON uses Grafana dashboard API schema v2; it is not provisioned and has not been compatibility-tested on Grafana 11.4.0. Do not replace the provisioned target dashboard with it in this documentation-only audit.

The accompanying `query.csv` is an annotated Influx query result (including `_start`, `_stop`, `_time`, `_field`, `_measurement` and `_value`), not canonical CSV v1. It lacks the required canonical column order and does not include `timestamp_iso`, `cycle_no`, `data_origin`, `message_id`, or `adc_counts`. It must not be presented as a compliant v1 export.
