# CoffeeNose — FP IoT ITS, Kelompok 3

## Target architecture

The approved target primary production/demo architecture is:

```text
ESP32-C3 → Wi-Fi/MQTT → Eclipse Mosquitto → Node-RED → InfluxDB → Grafana
                                                    └→ separate PCA + SVM ML integration
```

Phase 0 documentation, Phase 1A/1B local infrastructure and MQTT ingestion, the Phase 2 Grafana dashboard, and Phase 3 MQTT transport source are present. Phase 2 scoped Influx tokens, status/LWT flow, and dashboard status query have been runtime-tested with simulated data; authenticated Mosquitto/ACL and LAN rollout remain pending. Exact limits and hardware blockers are recorded in `docs/progress.md`; firmware is not built/flashed and no hardware integration is claimed.

## Preserved legacy prototype

The existing **HTTP → FastAPI → SQLite → React** software slice, HTTP simulator, current CSV export, tests, local DB and PlatformIO diagnostics scaffold are **LEGACY / INITIAL SOFTWARE PROTOTYPE / MIGRATION REFERENCE**. They are preserved, not deleted or migrated. FastAPI/HTTP are not primary ingestion, SQLite is not primary time-series storage, React is not the primary dashboard. Do not build two production pipelines or cut over until migration tests pass and Yusuf approves.

The legacy prototype instructions remain in [backend/README.md](backend/README.md), [dashboard/README.md](dashboard/README.md), and [firmware/README.md](firmware/README.md). Its current CSV export is limited to the latest 100 API rows and does **not** satisfy the target ≥200-row export requirement.

## Target design documents

- [Architecture](docs/architecture.md)
- [Canonical data contract and MQTT mapping](docs/data-contract.md)
- [MQTT/Mosquitto specification](docs/mqtt-specification.md)
- [InfluxDB schema proposal](docs/influxdb-schema.md)
- [Node-RED flow specification](docs/nodered-flows.md)
- [Grafana dashboard/export requirements](docs/grafana-dashboard-specification.md)
- [Migration gates and risks](docs/migration-plan.md)
- [Roadmap](docs/development-roadmap.md)
- [Hardware unknowns](docs/hardware-specification.md), [pinout register](docs/pinout-and-wiring.md)

## Safety / data truth

S1–S6 remain raw voltages in **Volts**, never inferred ppm. Rifky source documents ADS1115 addresses and channel assignments; these are **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE**. GPIO, sensor models/population and physical mapping, I²C pins, ADC wiring/input range, load resistors and pump/relay wiring remain UNKNOWN/PENDING. No output may be enabled before verification. No physical sensor reading or hardware test is claimed. `SIMULATED` and `DEVICE` must remain distinct; no fake predictions or labels.

Never commit Wi-Fi/MQTT passwords, tokens or private keys. Local infrastructure uses Docker Compose, persistent named volumes and `infrastructure/.env` (ignored by Git); start only after replacing all example secrets. Mosquitto anonymous access and Node-RED without editor login are development-only and loopback-bound. Grafana Cloud is not required.

## Roadmap state

Phase 0 documentation/decision, Phase 1A infrastructure, Phase 1B MQTT → Node-RED → InfluxDB ingestion, Phase 2 Grafana dashboard, and Phase 3 ESP32-C3 Wi-Fi/MQTT transport software are implemented to their documented limits. The firmware is not built/flashed and no hardware is tested; MQTT path testing uses `SIMULATED` fixtures only. Complete ≥200-row CSV export and hardware verification remain outstanding. See [firmware/README.md](firmware/README.md), [infrastructure/README.md](infrastructure/README.md), and `docs/progress.md`.

Rifky Progres 1 materials under `progress_rifki/` remain migration evidence. Phase 1 integrated only the source-derived ADS1115 mapping/conversion path into current firmware, disabled by default until electrical verification; no legacy topic, flow, dashboard, database or data was adopted. Canonical MQTT v1 and CSV v1 remain unchanged.
