"""SQLAlchemy setup and telemetry persistence model."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, DateTime, Float, Integer, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


class Measurement(Base):
    __tablename__ = "measurements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    message_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    timestamp_iso: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    unit_id: Mapped[str] = mapped_column(String(128), index=True)
    sample_id: Mapped[str] = mapped_column(String(128), index=True)
    label: Mapped[str | None] = mapped_column(String(128), nullable=True)
    cycle_no: Mapped[int] = mapped_column(Integer, index=True)
    phase: Mapped[str] = mapped_column(String(16))
    s1: Mapped[float | None] = mapped_column(Float, nullable=True)
    s2: Mapped[float | None] = mapped_column(Float, nullable=True)
    s3: Mapped[float | None] = mapped_column(Float, nullable=True)
    s4: Mapped[float | None] = mapped_column(Float, nullable=True)
    s5: Mapped[float | None] = mapped_column(Float, nullable=True)
    s6: Mapped[float | None] = mapped_column(Float, nullable=True)
    co2_ppm: Mapped[float | None] = mapped_column(Float, nullable=True)
    temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    rh_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    data_origin: Mapped[str] = mapped_column(String(16))
    adc_counts: Mapped[dict[str, int | None] | None] = mapped_column(
        JSON, nullable=True
    )


def make_engine(database_url: str):
    if database_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
        if database_url in {"sqlite://", "sqlite:///:memory:"}:
            return create_engine(
                database_url,
                connect_args=connect_args,
                poolclass=StaticPool,
            )
        return create_engine(database_url, connect_args=connect_args)
    return create_engine(database_url)


def make_session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
