# Infrastructure Agent Instructions

Read root `AGENTS.md`, `docs/architecture.md`, `docs/migration-plan.md`, `docs/mqtt-specification.md`, `docs/influxdb-schema.md`, `docs/nodered-flows.md`, `docs/grafana-dashboard-specification.md`, and `infrastructure/README.md`.

This directory owns only local Docker infrastructure configuration for Eclipse Mosquitto, Node-RED, InfluxDB 2.x and Grafana. Keep host ports bound to loopback until broker authentication/ACL and Windows Firewall rules are validated; use pinned images, named persistent volumes, environment-provided secrets and the shared project-scoped bridge network. Do not mark the network `internal: true` on Docker Desktop: that prevented host-published ports from being attached in the validated runtime.

Do not add telemetry flows, MQTT simulator, fake measurements, Grafana dashboard, Prometheus/Loki/Redis/Kubernetes or cloud services unless the user approves the corresponding roadmap phase. Never commit `infrastructure/.env`, passwords, API tokens, generated data, or private configuration.

Do not delete named volumes or reset service state without explicit user instruction and a clear data-loss warning. Distinguish config-render validation from actual container/service validation in all reports.

Never enable anonymous MQTT on a LAN binding. Device ACLs must restrict each device username to its matching `coffeenose/{device_id}/telemetry` and `/status` publish topics; Node-RED needs read-only access to those topic patterns. Do not store broker passwords in the flow export. Before credential rotation or service reconfiguration, inventory and back up persistent volumes; `.env` changes do not rotate initialized service credentials automatically.
