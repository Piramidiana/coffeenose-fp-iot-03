"""Telemetry ingestion rules separated from HTTP and persistence adapters."""

from __future__ import annotations

from datetime import timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.database import Measurement
from backend.app.repository import add_measurement, get_measurement_by_message_id
from backend.app.schemas import TelemetryCreate


class MessageIdConflict(Exception):
    """A message ID was reused for telemetry with different content."""


def ingest_telemetry(session: Session, payload: TelemetryCreate) -> str:
    values = payload.model_dump(mode="json")
    values.pop("schema_version")
    # SQLite stores UTC wall time as a naive datetime; API output restores UTC explicitly.
    values["timestamp_iso"] = payload.timestamp_iso.replace(tzinfo=None)

    existing = get_measurement_by_message_id(session, payload.message_id)
    if existing is not None:
        if measurement_to_payload(existing) != measurement_to_payload(
            Measurement(**values)
        ):
            raise MessageIdConflict(
                "message_id already exists with different content"
            )
        return "duplicate"

    try:
        add_measurement(session, Measurement(**values))
    except IntegrityError:
        # A concurrent retry may win the unique message_id constraint after our read.
        session.rollback()
        existing = get_measurement_by_message_id(session, payload.message_id)
        if existing is not None and measurement_to_payload(existing) == measurement_to_payload(
            Measurement(**values)
        ):
            return "duplicate"
        raise MessageIdConflict("message_id already exists with different content")
    return "stored"


def measurement_to_payload(record: Measurement) -> dict:
    timestamp = record.timestamp_iso
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    timestamp = timestamp.astimezone(timezone.utc)
    return {
        "schema_version": "1.0",
        "timestamp_iso": timestamp.isoformat().replace("+00:00", "Z"),
        "unit_id": record.unit_id,
        "sample_id": record.sample_id,
        "label": record.label,
        "cycle_no": record.cycle_no,
        "phase": record.phase,
        "s1": record.s1,
        "s2": record.s2,
        "s3": record.s3,
        "s4": record.s4,
        "s5": record.s5,
        "s6": record.s6,
        "co2_ppm": record.co2_ppm,
        "temp_c": record.temp_c,
        "rh_pct": record.rh_pct,
        "data_origin": record.data_origin,
        "message_id": record.message_id,
        "adc_counts": record.adc_counts,
    }
