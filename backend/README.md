# Legacy FastAPI + SQLite Prototype

## Status

This code is retained as **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE** after the approved architecture decision. It is not the primary telemetry ingestion or database. The target path is ESP32 → MQTT/Mosquitto → Node-RED → InfluxDB → Grafana. Do not extend this backend as a parallel production pipeline, delete it, or migrate its database without explicit approval.

No source migration was made during the documentation phase. Existing source/tests/database remain preserved.

## Legacy local run

If you need to reproduce the initial prototype, from the repository root:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --reload
```

This runs the old HTTP endpoints `GET /health`, `POST /api/v1/measurements`, and `GET /api/v1/measurements` with local SQLite. Historical behavior, paging and tests describe the legacy contract only. The existing HTTP simulator is also legacy and marks fixtures `SIMULATED`.

## Target mapping

See `../docs/mqtt-specification.md`, `../docs/influxdb-schema.md`, and `../docs/migration-plan.md`. Target ingestion/validation/routing belongs in Node-RED; primary time-series persistence belongs in InfluxDB. The MQTT envelope's `device_id` maps to canonical `unit_id`. Preserve message identity, origin, raw volts, ADC metadata, UTC event time and sample/cycle/phase. Do not dual-write in production or infer ppm.

Legacy tests can still be run with `python -m pytest backend/tests -q`; passing them is not evidence that the target architecture or physical hardware is working.
