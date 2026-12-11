import random

from backend.app.schemas import TelemetryCreate
from backend.scripts.simulate_telemetry import make_payload


def test_simulator_payload_matches_contract_and_is_marked_simulated():
    payload = make_payload(
        unit_id="SIMULATED-UNIT-01",
        sample_id="sim-sample-test",
        cycle_no=1,
        message_no=0,
        rng=random.Random(10),
    )

    validated = TelemetryCreate.model_validate(payload)

    assert validated.data_origin == "SIMULATED"
    assert validated.phase == "BASELINE"
    assert validated.message_id.startswith("sim-sample-test-")
    assert all(
        0.15 <= getattr(validated, f"s{channel}") <= 1.8
        for channel in range(1, 7)
    )
    assert validated.co2_ppm is None


def test_simulator_generates_unique_message_ids():
    kwargs = {
        "unit_id": "SIMULATED-UNIT-01",
        "sample_id": "sim-sample-test",
        "cycle_no": 1,
        "message_no": 0,
        "rng": random.Random(11),
    }
    assert make_payload(**kwargs)["message_id"] != make_payload(**kwargs)["message_id"]
