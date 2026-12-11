# Legacy React Dashboard Prototype

## Status

This React + TypeScript + Vite + Recharts dashboard is **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. The approved primary monitoring target is Grafana reading InfluxDB. Preserve this source; do not treat it as the main dashboard or delete it before approved migration/cutover.

Grafana is now provisioned as the target dashboard under `infrastructure/grafana/`; this legacy React app has not been migrated or removed. The target dashboard specification and Rifky compatibility notes are in `../docs/grafana-dashboard-specification.md`.

## Reproduce the legacy UI

From `dashboard/`:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

It reads the legacy FastAPI HTTP API at `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`) and polls the latest 100 rows. It does not connect to MQTT or InfluxDB.

## Legacy CSV limitation

The current React CSV export uses only the currently loaded API page (up to 100 records), with a filter for `DEVICE` / `SIMULATED`. It is retained for reference but does **not** meet the target requirement to export all selected records, including a verified dataset of at least 200 rows. Complete Grafana/InfluxDB export remains a separate outstanding acceptance task.

Legacy checks: `npm test` and `npm run build`. These do not validate Grafana or migration.

## Data truth

Legacy UI uses S1–S6 as raw Volts, labels simulation visibly and does not fabricate predictions. Target UI must meet `../docs/grafana-dashboard-specification.md`: device status, phase/history, six channels, sample comparison, origin and traceable ML output only when available.
