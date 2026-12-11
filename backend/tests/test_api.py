import json

from fastapi.testclient import TestClient
import pytest

from pydantic import ValidationError

from backend.app.main import create_app
from backend.app.schemas import TelemetryCreate


def make_client(database_url="sqlite://"):
    app = create_app(database_url=database_url)
    return TestClient(app)


def valid_payload(**overrides):
    payload = {
        "schema_version": "1.0",
        "timestamp_iso": "2026-12-10T12:00:00+07:00",
        "unit_id": "U1",
        "sample_id": "sample-001",
        "label": None,
        "cycle_no": 1,
        "phase": "SAMPLING",
        "s1": 0.42,
        "s2": None,
        "s3": None,
        "s4": None,
        "s5": None,
        "s6": None,
        "co2_ppm": None,
        "temp_c": None,
        "rh_pct": None,
        "data_origin": "SIMULATED",
        "message_id": "msg-001",
        "adc_counts": None,
    }
    payload.update(overrides)
    return payload


def test_health():
    with make_client() as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_ingest_and_read_preserves_null_and_normalizes_timestamp():
    with make_client() as client:
        response = client.post("/api/v1/measurements", json=valid_payload())
        results = client.get("/api/v1/measurements?unit_id=U1")

    assert response.status_code == 201
    assert response.json()["status"] == "stored"
    record = results.json()[0]
    assert record["timestamp_iso"] == "2026-12-10T05:00:00Z"
    assert record["s2"] is None
    assert record["co2_ppm"] is None
    assert record["data_origin"] == "SIMULATED"


def test_device_and_simulated_origins_are_ingested_and_remain_distinct():
    with make_client() as client:
        device = client.post(
            "/api/v1/measurements",
            json=valid_payload(data_origin="DEVICE", message_id="device-msg"),
        )
        simulated = client.post(
            "/api/v1/measurements",
            json=valid_payload(data_origin="SIMULATED", message_id="sim-msg"),
        )
        records = client.get("/api/v1/measurements")

    assert device.status_code == simulated.status_code == 201
    assert {record["data_origin"] for record in records.json()} == {
        "DEVICE",
        "SIMULATED",
    }


def test_duplicate_message_is_idempotent():
    with make_client() as client:
        first = client.post("/api/v1/measurements", json=valid_payload())
        duplicate = client.post("/api/v1/measurements", json=valid_payload())
        records = client.get("/api/v1/measurements")

    assert first.status_code == 201
    assert duplicate.status_code == 200
    assert duplicate.json()["status"] == "duplicate"
    assert len(records.json()) == 1


def test_reused_message_id_with_different_content_conflicts():
    with make_client() as client:
        client.post("/api/v1/measurements", json=valid_payload())
        conflict = client.post(
            "/api/v1/measurements", json=valid_payload(s1=0.5)
        )

    assert conflict.status_code == 409


def test_invalid_phase_and_naive_timestamp_rejected():
    with make_client() as client:
        invalid_phase = client.post(
            "/api/v1/measurements", json=valid_payload(phase="UNKNOWN")
        )
        naive_time = client.post(
            "/api/v1/measurements",
            json=valid_payload(message_id="msg-002", timestamp_iso="2026-12-10T12:00:00"),
        )

    assert invalid_phase.status_code == 422
    assert naive_time.status_code == 422


def test_non_finite_and_unknown_fields_rejected():
    with make_client() as client:
        non_finite = client.post(
            "/api/v1/measurements",
            content=json.dumps(valid_payload(s1=float("nan"))),
            headers={"content-type": "application/json"},
        )
        unknown_field = client.post(
            "/api/v1/measurements", json=valid_payload(extra_field=1)
        )

    assert non_finite.status_code == 422
    assert unknown_field.status_code == 422
    with pytest.raises(ValidationError):
        TelemetryCreate.model_validate(valid_payload(s1=float("nan")))


def test_adc_counts_validate_nonnegative_integers():
    with make_client() as client:
        invalid = client.post(
            "/api/v1/measurements",
            json=valid_payload(
                adc_counts={"s1": -1, "s2": None, "s3": None, "s4": None, "s5": None, "s6": None}
            ),
        )
        valid = client.post(
            "/api/v1/measurements",
            json=valid_payload(
                message_id="msg-002",
                adc_counts={"s1": 123, "s2": None, "s3": None, "s4": None, "s5": None, "s6": None},
            ),
        )

    assert invalid.status_code == 422
    assert valid.status_code == 201


def test_measurement_list_bounds_limit():
    with make_client() as client:
        response = client.get("/api/v1/measurements?limit=501")
    assert response.status_code == 422


def test_measurement_list_requires_bounded_timezone_aware_range():
    with make_client() as client:
        unpaired = client.get(
            "/api/v1/measurements?since=2026-12-01T00:00:00Z"
        )
        too_wide = client.get(
            "/api/v1/measurements?since=2026-01-01T00:00:00Z&until=2026-03-01T00:00:00Z"
        )
        naive = client.get(
            "/api/v1/measurements?since=2026-12-01T00:00:00&until=2026-12-02T00:00:00"
        )

    assert unpaired.status_code == 422
    assert too_wide.status_code == 422
    assert naive.status_code == 422


def test_measurement_list_filters_inside_valid_time_range():
    with make_client() as client:
        client.post("/api/v1/measurements", json=valid_payload())
        response = client.get(
            "/api/v1/measurements"
            "?since=2026-12-10T04:59:00Z&until=2026-12-10T05:01:00Z"
        )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_sqlite_data_survives_application_restart(tmp_path):
    database_url = f"sqlite:///{(tmp_path / 'persistent.sqlite3').as_posix()}"
    with make_client(database_url) as first_client:
        created = first_client.post(
            "/api/v1/measurements", json=valid_payload()
        )
    with make_client(database_url) as second_client:
        stored = second_client.get("/api/v1/measurements")

    assert created.status_code == 201
    assert len(stored.json()) == 1
    assert stored.json()[0]["message_id"] == "msg-001"


def test_contract_requires_schema_version_and_numeric_json_values():
    missing_version = valid_payload()
    missing_version.pop("schema_version")
    with pytest.raises(ValidationError):
        TelemetryCreate.model_validate(missing_version)
    with pytest.raises(ValidationError):
        TelemetryCreate.model_validate(valid_payload(s1="0.42"))
