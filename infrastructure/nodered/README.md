# Node-RED — Phase 1B telemetry ingestion

The container provides a persistent Node-RED editor at `http://127.0.0.1:1880` and MQTT telemetry/status ingestion flows. The checked-in flow export and validation module are `flows.json` and `telemetry-gate.js`; `fixtures/telemetry-simulated.json` is an explicitly simulated MQTT fixture. No hardware or DEVICE-origin test data is generated.

## Persistence and credentials

- Compose stores flows, settings, installed nodes and credential data in named volume `nodered_data` mounted at `/data`.
- `settings.js` takes `NODE_RED_CREDENTIAL_SECRET` from `infrastructure/.env`, rejects the example placeholder, loads the telemetry module, and enables the `localfilesystem` context store. The dedupe ledger and up to 100 recent diagnostic records use that store.
- InfluxDB token, organization, and bucket are injected into this container from `infrastructure/.env` by Compose. The flow reads the token from the runtime environment and sets the HTTP Authorization header dynamically; never export it with a flow.
- Telemetry is validated/deduplicated and written to `sensor_telemetry`; status/LWT messages are separately validated and written to `device_status` using broker-observation time, with source `timestamp_iso` and retained-delivery indication retained as fields. Status is not a CSV telemetry row.
- MQTT broker credentials belong in Node-RED's encrypted credential store in the persistent volume, not in `flows.json`. The local stack uses `nodered.ingest` with read-only topic ACLs. The per-device credential examples are SIMULATED test identities only; physical device provisioning remains a hardware-owner action. Broker host binding remains loopback-only.
- Generate a long random secret locally and keep `.env` out of Git. If changing this secret after credentials exist, Node-RED may no longer decrypt stored credentials; back up `/data` and follow the Node-RED credential migration procedure.
- The editor is unauthenticated in this local-only scaffold, so its port is bound to loopback. Do not expose it to LAN/internet. Admin authentication is required before any wider exposure.
- When configuring future nodes, enter credentials through the editor's credential fields; never put tokens/passwords in flow JSON or exported files.

The MQTT input subscribes to `coffeenose/+/telemetry` at QoS 1. It validates v1 fields/topic identity, maps the transport `device_id` to canonical `unit_id`, deduplicates identical committed messages, reports changed-content conflicts, and writes valid raw points to `coffeenose_raw`. Containers use Docker DNS names `mosquitto:1883` and `influxdb:8086`; `localhost` inside Node-RED refers to the Node-RED container, not another service.

Deployment and end-to-end fixture steps are in [`../README.md`](../README.md#phase-1b-telemetry-flow). The ledger is limited to 100,000 identities and is not a transactional write-ahead log. Abrupt-crash, network-outage and exactly-once guarantees are not claimed; see `docs/nodered-flows.md`.
