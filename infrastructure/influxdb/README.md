# InfluxDB container

InfluxDB 2.x is initialized on first startup using the environment values in `infrastructure/.env`. The proposed local defaults are organization `coffeenose`, bucket `coffeenose_raw`, and retention `0s` (no automatic expiry). Review disk capacity and select a retention/backup policy before production use.

Data and config persist in named volumes `influxdb_data` and `influxdb_config`. The UI/API is available at `http://127.0.0.1:8086`. Initial admin username/password and bootstrap API token must be locally generated; no real credentials belong in Git.

## Token handling

`INFLUXDB_TOKEN` is an initialization-only admin token supplied to the InfluxDB container on first startup. Node-RED receives only `INFLUXDB_NODERED_TOKEN` (bucket-scoped write) and Grafana receives only `INFLUXDB_GRAFANA_TOKEN` (bucket-scoped read). Do not paste tokens into datasource files or flow exports. Editing initialization variables does not alter users/tokens already persisted in the InfluxDB volumes.

After first start, sign in to the InfluxDB UI with the configured values. To create/retrieve tokens, use **Load Data → API Tokens** in the UI or `influx auth list` inside the container. The initialized token value is not generally recoverable in plaintext after it is lost; retain the local `.env` securely and rotate/create a replacement if needed.

The stack creates no measurements or buckets beyond the configured initial bucket and fabricates no telemetry.
