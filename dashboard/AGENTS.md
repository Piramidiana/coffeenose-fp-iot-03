# Dashboard Agent Instructions — Grafana Target

Read root `AGENTS.md`, `docs/architecture.md`, `docs/data-contract.md`, and `docs/grafana-dashboard-specification.md`.

## Status and target

Grafana is the primary monitoring dashboard in the approved target architecture and reads InfluxDB. The existing React + TypeScript + Vite + Recharts dashboard is **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. Preserve it; do not treat it as the main dashboard or remove it before approved cutover.

The provisioned Grafana dashboard is implemented for the user-approved Phase 2 milestone. Preserve its InfluxDB integration and keep the legacy React app intact. Do not expand into complete CSV export, status ingestion, ML panels, cutover, or later roadmap work without separate approval.

## Grafana requirements

- Show six channels separately in raw Volts; missing values remain gaps.
- Show device availability/last-seen, phase, sample/cycle history and visible origin.
- Permit comparison across selected samples without changing immutable raw values.
- Keep `DEVICE` and `SIMULATED` filter/identity visible.
- CSV must use canonical field order and all selected rows, including ≥200 records; verify no query/UI cap truncates.
- Predictions only after real PCA + SVM integration, traceable to sample and model version.
- No ppm from raw voltage, fabricated metrics or false online status based only on stale retained values.

## Legacy React constraints

If explicitly asked to maintain the old prototype, keep it reading the legacy backend/API and clearly identify it as legacy. Its current 100-row loaded-page CSV is not the target exporter. Do not connect browser directly to MQTT, broker, or database.

## Completion

Test Grafana against a local InfluxDB fixture once implementation is approved; document versions, provisioning, queries, CSV row-count verification and whether data is mocked or physical. Update progress truthfully.
