"""Send explicitly simulated telemetry to the local CoffeeNose HTTP API."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import random
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import uuid4


PHASES = ("BASELINE", "SAMPLING", "RECOVERY", "IDLE")


def make_payload(
    *,
    unit_id: str,
    sample_id: str,
    cycle_no: int,
    message_no: int,
    rng: random.Random,
) -> dict:
    # Values only demonstrate the contract format; they are not sensor measurements.
    return {
        "schema_version": "1.0",
        "timestamp_iso": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "unit_id": unit_id,
        "sample_id": sample_id,
        "label": None,
        "cycle_no": cycle_no,
        "phase": PHASES[message_no % len(PHASES)],
        **{
            f"s{channel}": round(rng.uniform(0.15, 1.8), 3)
            for channel in range(1, 7)
        },
        "co2_ppm": None,
        "temp_c": None,
        "rh_pct": None,
        "data_origin": "SIMULATED",
        "message_id": f"{sample_id}-{uuid4()}",
        "adc_counts": None,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--url",
        default="http://127.0.0.1:8000/api/v1/measurements",
        help="HTTP ingestion endpoint",
    )
    parser.add_argument("--unit-id", default="SIMULATED-UNIT-01")
    parser.add_argument("--count", type=int, default=0, help="0 means run until Ctrl+C")
    parser.add_argument("--interval-seconds", type=float, default=2.0)
    parser.add_argument("--seed", type=int, help="optional seed for repeatable channel values")
    args = parser.parse_args()
    if args.count < 0 or args.interval_seconds < 0:
        parser.error("--count and --interval-seconds must be non-negative")

    sample_id = f"sim-sample-{uuid4()}"
    rng = random.Random(args.seed)
    message_no = 0
    print(f"SIMULATED telemetry only; POST {args.url}; Ctrl+C to stop.")
    try:
        while args.count == 0 or message_no < args.count:
            payload = make_payload(
                unit_id=args.unit_id,
                sample_id=sample_id,
                cycle_no=message_no // len(PHASES) + 1,
                message_no=message_no,
                rng=rng,
            )
            request = Request(
                args.url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urlopen(request, timeout=5) as response:
                    result = json.loads(response.read())
            except HTTPError as exc:
                print(f"HTTP {exc.code}: {exc.read().decode('utf-8', errors='replace')}")
                return 1
            except URLError as exc:
                print(f"Backend unavailable: {exc.reason}")
                return 1
            print(
                f"{payload['message_id']} {payload['phase']} "
                f"origin={payload['data_origin']} result={result['status']}"
            )
            message_no += 1
            if args.count == 0 or message_no < args.count:
                time.sleep(args.interval_seconds)
    except KeyboardInterrupt:
        print("\nSimulator stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
