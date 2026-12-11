"""Database operations for telemetry records."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database import Measurement


def get_measurement_by_message_id(session: Session, message_id: str) -> Measurement | None:
    return session.scalar(
        select(Measurement).where(Measurement.message_id == message_id)
    )


def add_measurement(session: Session, measurement: Measurement) -> Measurement:
    session.add(measurement)
    session.commit()
    return measurement


def list_measurements(
    session: Session,
    *,
    unit_id: str | None,
    since: datetime | None,
    until: datetime | None,
    limit: int,
    offset: int,
) -> list[Measurement]:
    query = select(Measurement).order_by(Measurement.timestamp_iso.desc())
    if unit_id is not None:
        query = query.where(Measurement.unit_id == unit_id)
    if since is not None:
        query = query.where(Measurement.timestamp_iso >= since)
    if until is not None:
        query = query.where(Measurement.timestamp_iso <= until)
    return list(session.scalars(query.limit(limit).offset(offset)).all())
