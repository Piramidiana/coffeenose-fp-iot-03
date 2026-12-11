# InfluxDB container

InfluxDB 2.x is initialized on first startup using the environment values in `infrastructure/.env`. The proposed local defaults are organization `coffeenose`, bucket `coffeenose_raw`, and retention `0s` (no automatic expiry). Review disk capacity and select a retention/backup policy before production use.

Data and config persist in named volumes `influxdb_data` and `influxdb_config`. The UI/API is available at `http://127.0.0.1:8086`. Initial admin username/password and bootstrap API token must be locally generated; no real credentials belong in Git.

## Token handling

`INFLUXDB_TOKEN` initializes the local admin token and is passed to Grafana through environment-based datasource provisioning. It is a powerful bootstrap token, acceptable only for the loopback-bound local prototype. In a later hardening task, create a least-privilege read token for Grafana and a separate write token for Node-RED, update `.env`, then restart affected services. Do not paste tokens into datasource files or flow exports.

After first start, sign in to the InfluxDB UI with the configured values. To create/retrieve tokens, use **Load Data → API Tokens** in the UI or `influx auth list` inside the container. The initialized token value is not generally recoverable in plaintext after it is lost; retain the local `.env` securely and rotate/create a replacement if needed.

The stack creates no measurements or buckets beyond the configured initial bucket and fabricates no telemetry.
