# ML Integration Boundary — Agent Instructions

Read root `AGENTS.md`, `docs/data-contract.md`, `docs/architecture.md`, and `docs/migration-plan.md`.

The target architecture is ESP32 → MQTT/Mosquitto → Node-RED → InfluxDB → Grafana. PCA + SVM remains a separate team-owned integration; the old FastAPI/React integration notes are legacy references, not the target architecture.

## Responsibilities and boundary

- Coordinate feature and prediction contracts with the ML owner before implementation.
- Consume raw, traceable telemetry/dataset exports from InfluxDB; keep raw telemetry immutable.
- Keep predictions in a separate measurement/bucket or agreed store, never overwrite raw telemetry fields.
- Bind every prediction to `device_id`/`unit_id`, `sample_id`, prediction timestamp, `model_name`, and `model_version`.
- Use a contract agreed with the ML owner for feature list/order/units, preprocessing/scaler/PCA, artifact/runtime, class order and confidence meaning.
- Grafana displays only actual prediction output with model/version provenance.

## Do not

- Train/evaluate on invented measurements or labels.
- Generate fake predictions, accuracy, confidence, validation metrics, or shelf-life estimates.
- Assume six raw channels are sufficient model inputs or alter scaling/PCA/class ordering.
- Silently change the telemetry contract or confuse team-assigned ground truth `label` with `predicted_label`.

## Pending inputs

Model artifact/runtime, feature schema/order/units, preprocessing/scaler/PCA parameters, class mapping (`FRESH`, `AGING`, `STALE` intended only), prediction schema, confidence semantics, versioning/retraining procedure: **UNKNOWN / pending ML owner**.
