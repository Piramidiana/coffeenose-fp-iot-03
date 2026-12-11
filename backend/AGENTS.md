# Backend Agent Instructions — Legacy Component

Read root `AGENTS.md`, `docs/architecture.md`, `docs/data-contract.md`, and `docs/migration-plan.md`.

## Status

This directory contains the **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE** FastAPI + SQLite + HTTP implementation. FastAPI is not primary telemetry ingestion; SQLite is not primary time-series persistence. Target processing/storage are Node-RED and InfluxDB. Preserve existing source, tests and local data. Do not extend this as a second production pipeline or delete/migrate it without explicit approval.

## Allowed work

- Maintain legacy tests or fix a directly requested compatibility/security issue without claiming it is target architecture.
- Document field mappings needed to migrate HTTP payloads to MQTT/InfluxDB.
- Do not add MQTT broker ingestion here unless a separately approved temporary bridge/migration test specifically requires it.

## Contract/safety

- `docs/data-contract.md` field meanings remain canonical; `s1`–`s6` are raw volts; optional values stay null/unavailable.
- `DEVICE` and `SIMULATED` remain distinct. No fake sensor data, ppm, labels, predictions, or credentials.
- Preserve stable `message_id`/idempotency semantics in legacy behavior.
- Do not run database migrations or delete `coffeenose.db` without explicit instruction and a backup plan.
- Physical hardware remains unverified; backend software tests are not physical integration evidence.

## Migration

Use `docs/mqtt-specification.md`, `docs/influxdb-schema.md`, and `docs/migration-plan.md` for target mapping. No dual production writes, cutover, or legacy removal until explicit user approval and migration acceptance gates pass.
