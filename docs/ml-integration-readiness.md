# CoffeeNose ML Integration Readiness — PCA + SVM Boundary

**Status: BLOCKED / design preparation only.** ML ownership, dataset contract, preprocessing, model artifact/runtime and prediction semantics have not been supplied. No model was trained, loaded or executed. SIMULATED telemetry is not training evidence and must not be relabelled as DEVICE data.

## Keep data stages separate

1. **Raw telemetry** — immutable canonical v1 records in `coffeenose_raw/sensor_telemetry`. Preserve `unit_id`, `sample_id`, `cycle_no`, `phase`, UTC `timestamp_iso`, raw `s1`–`s6` volts, `data_origin`, `message_id`, and optional ADC counts. Missing sensor values remain null/omitted, not zero.
2. **Ground-truth labels** — `label` is an actual team-assigned label only, with sample provenance and owner confirmation. Do not use an inference result as ground truth.
3. **Preprocessed data/features** — derived in a separately versioned and traceable dataset/artifact. Do not overwrite raw records. The six voltage channels are not assumed to be final PCA/SVM features.
4. **Predictions** — store separately from telemetry, in an ML-owned store or separately agreed Influx measurement/bucket. Never write prediction values into raw sensor fields or canonical `label`.

## Candidate training/inference input identity

An ML owner must define and approve the exact input and feature contract. At minimum, maintain traceability to:

- `unit_id` (and transport `device_id`, if available)
- `sample_id`
- `cycle_no`
- `phase`
- source UTC `timestamp_iso`
- `s1` … `s6` raw volt values with null semantics
- `data_origin` (`DEVICE` or `SIMULATED`)
- actual `label`, only for labelled training/evaluation records and only when supplied by the experiment owner
- source `message_id` for record-level traceability

Training eligibility and exclusion rules are **UNKNOWN**. Do not train/evaluate on simulated records unless the ML owner explicitly defines a separate simulation-only experiment; never combine them silently with physical data.

## Required ML-owner inputs (blocking)

- Feature names/order, units, channel selection, missing-value handling and admissible phases.
- Whether cycle/sample aggregation is needed and the exact alignment/window rules.
- Preprocessing, scaling/normalization and fitting scope; PCA artifact/parameters; SVM artifact and runtime.
- Label vocabulary and ground-truth provenance; class ordering and mapping to human-readable `predicted_class`.
- Train/validation/test split policy that avoids sample/device leakage; approved dataset/version and acceptance metrics.
- Model name/version, artifact format/hash, Python/runtime/library versions and upgrade/retraining process.
- Inference request/response schema, idempotency, error behavior, latency/availability requirements and owner of the Python service.
- Prediction timestamp semantics and confidence/probability semantics, if any. Do not emit confidence until calibrated/agreed.

All items above are currently **UNKNOWN / pending ML owner**. Do not invent classes, feature calculations, preprocessing, predictions or metrics.

## Python inference service and prediction storage (proposal only)

- Keep a Python service boundary separate from Node-RED's telemetry validation/storage and separate from firmware. No service/container/API is implemented by this document.
- The service should consume only an explicitly versioned ML input assembled from canonical raw records and owner-approved preprocessing artifacts. Preserve source IDs and provenance end-to-end.
- A prediction record should have its own schema/version and include source `device_id`/`unit_id`, `sample_id`, `cycle_no` where applicable, source timestamp, prediction timestamp (UTC), `model_name`, `model_version`, and owner-defined `predicted_class`. Include confidence only after semantics/calibration are approved.
- Persist predictions separately (for example, a separately agreed `ml_predictions` measurement/bucket or ML-owned database). This name is illustrative, not an approved schema. Preserve raw telemetry unchanged.
- Grafana prediction panels should be added only after real inference output, storage, model provenance and authorization are verified. SIMULATED output must remain visibly separate and must not be presented as experimental result.
- No ML-specific MQTT topic, telemetry field, or canonical CSV column is introduced; MQTT v1 and CSV v1 remain unchanged.

## Readiness decision

**BLOCKED** until the ML owner supplies the contract/artifact and the team approves dataset provenance, service boundary, prediction schema/storage and validation plan. Current Phase 3 work may verify telemetry transport and dashboards using SIMULATED data only; it does not verify ML.
