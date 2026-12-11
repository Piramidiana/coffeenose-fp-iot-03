# CoffeeNose Local Infrastructure — Phase 1A / 1B / Phase 2 dashboard

Docker Compose defines four local services: Eclipse Mosquitto, Node-RED, InfluxDB 2.x, and Grafana. Phase 2 uses password authentication and topic ACLs on Mosquitto while keeping the host listener loopback-only. Test credentials are explicitly SIMULATED; no physical device credentials are provisioned. No hardware is configured. FastAPI/SQLite/React remain preserved legacy components and are not changed by this stack.

## Prerequisites

- Windows 11 with Docker Desktop installed, running with Linux containers enabled.
- Docker Compose v2 (`docker compose` command).
- At least several GB free memory/disk; this laptop has 8 GB RAM and 512 GB SSD. Only these four required services are started; InfluxDB is the most resource-intensive.
- PowerShell terminal opened at repository root, then change directory to `infrastructure`.

## First-time setup and secrets

From repository root:

```powershell
Copy-Item infrastructure/.env.example infrastructure/.env
notepad infrastructure/.env
```

Replace the entire right-hand side of **every** `CHANGE_ME` entry with a unique random value before startup. For password variables, use exactly the generated 64 hexadecimal characters (8–72 characters are accepted by InfluxDB); do not append labels, quotes, or other suffix text. Generate and copy a value without printing it to the terminal:

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()
Set-Clipboard -Value $secret
```

Run the generator separately for InfluxDB password, InfluxDB bootstrap token, Grafana password, and Node-RED credential secret. Create `INFLUXDB_NODERED_TOKEN` (write-only to `coffeenose_raw`) and `INFLUXDB_GRAFANA_TOKEN` (read-only to `coffeenose_raw`) through InfluxDB's API-token UI and paste each value into the corresponding local `.env` entry. These are the tokens named `nodered-coffenose-write` and `grafana-coffenose-read`; the names themselves are not credentials. Keep `infrastructure/.env` private; Git ignores it. Never paste credentials into source, flow JSON, provisioning files or logs. The bootstrap token is used only for InfluxDB first-run initialization, not by Node-RED/Grafana.

Run Compose from `infrastructure/` so it loads `infrastructure/.env`, not the legacy root `.env`. If invoking from the repository root, specify both explicitly:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml config
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d
```

The configured raw bucket is `coffeenose_raw`, organization `coffeenose`, retention `0s` (no automatic expiry, as proposed by `docs/influxdb-schema.md` pending a storage budget decision). The named volumes preserve data across container recreation.

## Start and verify config

```powershell
Set-Location infrastructure
docker compose config
docker compose up -d
docker compose ps
```

`docker compose config` requires the local `.env` and validates Compose interpolation/rendering; it does not prove images start or services interoperate. `depends_on` orders startup only; applications may need time to become ready. Check status/logs and open each UI.

If ports or environment values changed after containers were created, recreate containers without deleting named volumes:

```powershell
docker compose up -d --force-recreate
```

Run this from `infrastructure/`. Do **not** use `down --volumes` to apply port or environment changes.

## Local access

| Service | URL / endpoint | Notes |
|---|---|---|
| Mosquitto | `127.0.0.1:1883` | MQTT TCP, anonymous development access only |
| Node-RED | `http://127.0.0.1:1880` | Editor has no login in this local scaffold; loopback only |
| InfluxDB | `http://127.0.0.1:8086` | Initial admin account from `.env` |
| Grafana | `http://127.0.0.1:3000` | Admin account from `.env`; datasource provisioned to `http://influxdb:8086` |

Open the automatically provisioned **CoffeeNose / CoffeeNose - Telemetry** dashboard from Grafana's Dashboards menu (UID `coffeenose-telemetry`).

### Troubleshooting browser/login access

- `127.0.0.1:1883` is the native MQTT TCP listener, not an HTTP website. Opening it in a browser may show `ERR_EMPTY_RESPONSE`; test with an MQTT client or the Node-RED broker connection instead. TCP reachability alone does not prove MQTT authentication or ACL behavior.
- Grafana's `GF_SECURITY_ADMIN_USER` and `GF_SECURITY_ADMIN_PASSWORD` initialize the first-run admin account; they do not overwrite an account in an existing `grafana_data` volume. If the current `.env` pair is rejected, retain the volume and back up `/var/lib/grafana` before resetting the stored admin password.
- A successful Grafana login does not guarantee its InfluxDB datasource token works. The current Compose passes `INFLUXDB_TOKEN` to both Node-RED and Grafana; if InfluxDB accepts the `.env` username/password but API requests return 401, the token in `.env` may not be the token initialized in the persistent InfluxDB state. Create scoped read/write service tokens in InfluxDB, then update dependent service configuration and recreate only those containers after backup. Do not paste token values into chat or logs.

Safe password reset after a verified backup (PowerShell, from `infrastructure/`; it applies the current local `.env` value without printing it):

```powershell
docker compose up -d --no-deps --force-recreate grafana
docker compose exec -T grafana sh -c 'test -n "$GF_SECURITY_ADMIN_PASSWORD"'
docker compose exec -T grafana sh -c 'grafana cli admin reset-admin-password "$GF_SECURITY_ADMIN_PASSWORD"'
```

Then retry Grafana using the current `GRAFANA_ADMIN_USER` and password from the local `.env`. This resets the persisted password for Grafana's admin user (normally user ID 1); it does not rename an existing database user. If login still fails, stop and identify the persisted admin username through an approved recovery procedure—do not edit/delete `grafana_data` or use `down --volumes`.

All published host ports bind to loopback. Containers communicate over the shared project-scoped Docker bridge network by service names (`mosquitto`, `nodered`, `influxdb`, `grafana`); do not use `localhost` between containers. The network is not configured with Docker's `internal: true`, because Docker Desktop did not attach published host ports for that mode. Host-port loopback binding still prevents LAN exposure; containers on the bridge may have outbound access.

## Operations

Run from `infrastructure/`:

```powershell
docker compose ps
docker compose logs --tail 100
docker compose logs -f mosquitto
docker compose logs -f nodered
docker compose logs -f influxdb
docker compose logs -f grafana
docker compose restart
docker compose stop
docker compose up -d
```

Mosquitto logs to container stdout; its data is persisted in `mosquitto_data`. Node-RED flows/settings/credential store and context persist in `nodered_data`. InfluxDB state/config persist in `influxdb_data`/`influxdb_config`. Grafana state persists in `grafana_data`. `docker compose down` removes containers/network but preserves named volumes. The datasource file is provisioned read-only from this repository.

## Backup and recovery before credential/configuration changes

No backup is considered available until the operator verifies an archive exists and can be listed/restored. Before rotation or secure-broker activation:

1. Inventory actual project volume names with `docker volume ls` and `docker inspect`; do not assume Compose's project prefix.
2. Use an InfluxDB-native backup/export for database consistency, plus a protected offline copy of all named volumes (including `mosquitto_data`, `nodered_data`, `influxdb_data`, `influxdb_config`, and `grafana_data`). Quiesce writes in a planned maintenance window for a consistent filesystem-level snapshot; never remove the originals.
3. Store archives outside Git in access-controlled encrypted storage. Node-RED and Mosquitto backups contain credentials; InfluxDB backups contain telemetry and tokens/configuration. Verify checksums, archive listings, required file permissions, and a restore into isolated throwaway volumes before declaring recovery ready.
4. Record which `.env` version and service credential API state correspond to the backup without copying secret values into the log. Keep the last known-good config and backup until the new setup is validated.

Recovery must restore into the original volume names only after stopping the matching stack and confirming the target project. Never use `docker compose down --volumes` as part of backup, credential rotation, or recovery. This repository has no verified runtime backup artifact yet.

## Reset — destructive

**Warning: this permanently deletes all local broker, Node-RED, InfluxDB and Grafana state, including any future real measurements and configuration. Back up first and verify the target project.**

Only when intentionally discarding all local stack data:

```powershell
docker compose down --volumes
```

This removes the Compose named volumes. Do not run this as routine cleanup.

## Security and limitations

- Mosquitto allows anonymous access for the initial local prototype. It is only published on loopback and must not be exposed to LAN/internet. `mosquitto/config/mosquitto-secure.conf.example` and `acl.example` are unactivated templates for per-device publish ACLs and a read-only Node-RED service account. Do not copy/activate them until password-file provisioning, Node-RED encrypted broker credentials, ACL tests, backup and firewall checks are ready.
- A secure LAN rollout must keep the host port bound to a specific trusted LAN interface (not `0.0.0.0`), restrict Windows Defender Firewall inbound TCP 1883 to the ESP32/test subnet, and verify there is no router port-forward/internet exposure. Prefer TLS with managed CA/device trust; if a trusted isolated LAN is selected for a temporary demo, record the residual plaintext risk. Anonymous MQTT must never be exposed.
- Device broker usernames must equal assigned `device_id`; generated Mosquitto password files are private and ignored by Git. Device users publish only `coffeenose/%u/telemetry` and `coffeenose/%u/status`. A separate username `nodered.ingest` reads those topic patterns only. Store Node-RED's broker password in its encrypted credentials store, not the flow export. Firmware credentials belong only in its ignored secrets header.
- `mosquitto_auth` is a named volume mounted read-only by Mosquitto. It contains the hashed `password_file` and runtime `acl.conf` with owner `1883:1883` and mode `0600`; the source ACL policy is `mosquitto/config/acl.conf`. Re-provision the ACL copy and refresh the tested full-volume backup after changing that policy. The `.env` stores only local SIMULATED test account passwords; no physical-device password is present.
- Node-RED editor has no admin authentication; loopback binding is the protection for this local-only milestone. Do not widen the port binding. Broker/Influx credentials for future flows must use Node-RED's encrypted credential fields and must not be exported into flow JSON.
- Grafana datasource uses `INFLUXDB_GRAFANA_TOKEN` from environment; Node-RED receives the separate `INFLUXDB_NODERED_TOKEN`. The InfluxDB bootstrap token is no longer passed to either application. Ensure both scoped token variables are set before recreating those services.
- The shared network is a project-scoped bridge, not Docker `internal: true`: on the validated Docker Desktop setup, `internal: true` left runtime published ports unattached and host URLs unreachable even though rendered Compose config showed bindings. Host publications remain explicitly loopback-only.
- No healthchecks are configured because portable, reliable probes across the pinned images were not established in this milestone. Compose dependency ordering is not a readiness guarantee.
- The checked-in Node-RED flow handles telemetry and status/LWT separately; status uses observation time and retained-delivery metadata. The local deployment was tested with SIMULATED online/offline and Will messages. Hardware and ML remain unimplemented.
- The Phase 2 dashboard is provisioned from `grafana/provisioning/dashboards/coffeenose.yml` and `grafana/dashboards/coffeenose-telemetry.json`. It includes an explicit origin banner, UTC time picker, origin/unit/sample filters, raw S1–S6 trend plot, latest-100 telemetry/quality table, measurement-phase timeline, and an UNKNOWN status explanation. The current SIMULATED fixture has readings for S1/S3/S5/S6 only; missing S2/S4 remain absent rather than zero.
- Dashboard status is intentionally UNKNOWN: Phase 1B does not ingest `device_status`/LWT and no hardware has been verified. The 100-row table is not a CSV export; complete ≥200-row canonical export remains unimplemented.
- Version tags are explicit; review pinned image updates/security advisories deliberately rather than using `latest`.

## Phase 1B telemetry flow

Source files:

- `nodered/flows.json` — importable Node-RED telemetry tab and local broker configuration.
- `nodered/telemetry-gate.js` — strict v1 payload validation, identity mapping, serialized writes, bounded diagnostics, SHA-256 dedupe/conflict ledger, and Influx line-protocol conversion.
- `nodered/fixtures/telemetry-simulated.json` — sample fixture. Its `SIMULATED` origin and simulator device identity must not be changed to imply hardware.

The flow listens on `coffeenose/+/telemetry`, validates the topic and envelope, maps `device_id` to canonical `unit_id`, omits unavailable null values, and writes `sensor_telemetry` to the configured InfluxDB bucket using the event timestamp at nanosecond precision. InfluxDB token/org/bucket are injected into the Node-RED container from the ignored `infrastructure/.env`; they are not embedded in the flow export.

### Deploy or update the flow without replacing other flows

Start the stack, then in Node-RED at `http://127.0.0.1:1880` use **Menu → Import → select a file** and choose `nodered/flows.json`. Deploy the imported tab. Do not clear/reset the editor or replace the existing flow set. On redeployment, first remove only the existing `CoffeeNose MQTT telemetry` tab (if present), import the file, and deploy. Restart Node-RED after Compose environment or bind-mounted module changes:

```powershell
docker compose up -d --force-recreate nodered
```

### Publish and verify a simulated telemetry fixture

From `infrastructure/`, with the containers running and the flow deployed:

```powershell
$payload = Get-Content .\nodered\fixtures\telemetry-simulated.json -Raw
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($payload))
docker compose exec -T mosquitto sh -c "echo '$encoded' | base64 -d > /tmp/fixture.json && mosquitto_pub -h 127.0.0.1 -q 1 -t coffeenose/simulator-phase1b/telemetry -f /tmp/fixture.json"
```

Expected test behavior:

1. Publish the fixture once: one `sensor_telemetry` point with `data_origin=SIMULATED`, the six raw-voltage fields (nulls omitted), `cycle_no`, `message_id`, and available `adc_s1`…`adc_s6` fields.
2. Publish it unchanged again: Node-RED records an identical replay and performs no second logical write.
3. Change only `s1` but retain the same `message_id` and publish: Node-RED records a conflict and does not write.
4. Try a wrong topic/device ID, unknown field, unsupported schema, malformed JSON, or non-finite numeric value: Node-RED records an invalid outcome and does not write.
5. Query `coffeenose_raw` in InfluxDB Data Explorer or the authenticated query API. Do not use a hardware device or represent this fixture as `DEVICE`.

Node-RED keeps at most 100 recent diagnostic entries and rate-limits its logs. Its localfilesystem dedupe ledger is bounded at 100,000 identities; when full, new identities are rejected rather than evicting history. It is not a transactional write-ahead log: abrupt termination around context flush/write completion can produce a replay or require manual verification. There is no durable broker dead-letter queue or automatic retry scheduler, and exactly-once delivery is not claimed. Review `docs/nodered-flows.md` before treating this local flow as production-ready.

## Phase 2 Grafana dashboard

Dashboard provisioning is automatic at Grafana startup/reprovisioning:

- Provider: `grafana/provisioning/dashboards/coffeenose.yml`
- Dashboard JSON: `grafana/dashboards/coffeenose-telemetry.json`
- Dashboard UID: `coffeenose-telemetry`
- Datasource UID: `coffeenose-influxdb` (provisioned separately from the same environment file)

Compose mounts the provider and dashboard directories read-only. `docker compose up -d` provisions/updates the dashboard without removing the existing `grafana_data` volume. Open Grafana at `http://127.0.0.1:3000`, then **Dashboards → CoffeeNose → CoffeeNose - Telemetry**.

The dashboard defaults to origin `SIMULATED`; its native time picker is UTC. `unit_id` options come from the Influx `unit_id` tag (the MQTT device identity is the same tag); `sample_id` supports multi-select comparison. All plotted sensor values are raw Volts. The history table shows at most 100 recent matching rows and available fields; it is not the full-range CSV export. The phase timeline is measurement metadata only. Device status remains explicitly UNKNOWN because the pipeline has no status/LWT points.

## Troubleshooting password and stale port bindings

- InfluxDB's `DOCKER_INFLUXDB_INIT_PASSWORD` must be 8–72 characters. Compose maps `INFLUXDB_PASSWORD` to that variable; replace the **entire** `.env` value with the copied generator output and do not append labels/suffix text. Initialization variables apply during initial setup; changing them after successful setup does not reset an existing InfluxDB user.
- If rendered config shows a published port but `docker compose ps` only shows `1880/tcp`/`3000/tcp` without `127.0.0.1:...->...`, inspect the actual container/runtime network. Recreate services with `docker compose up -d --force-recreate` to apply changed ports/config; this preserves named volumes. Do not use `down --volumes`.
- Run commands from `infrastructure/` or explicitly provide `--env-file infrastructure/.env -f infrastructure/docker-compose.yml`; the root `.env` is legacy configuration and may not define infrastructure variables.

## Manual verification checklist

After starting, verify `docker compose ps` shows all four services running; inspect logs; open the web UIs; confirm Grafana's **Data sources** shows the provisioned InfluxDB URL and organization/bucket without datasource errors, then open the provisioned CoffeeNose dashboard and verify selectors/panels. MQTT-to-Influx behavior is verified in the Phase 1B fixture procedure above.
