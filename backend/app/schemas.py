"""Pydantic models matching the canonical CoffeeNose telemetry contract."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    StrictStr,
    field_validator,
)


class Phase(StrEnum):
    IDLE = "IDLE"
    BASELINE = "BASELINE"
    SAMPLING = "SAMPLING"
    RECOVERY = "RECOVERY"
    ERROR = "ERROR"


class DataOrigin(StrEnum):
    DEVICE = "DEVICE"
    SIMULATED = "SIMULATED"


class ADCCounts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    s1: StrictInt | None = Field(default=None, ge=0)
    s2: StrictInt | None = Field(default=None, ge=0)
    s3: StrictInt | None = Field(default=None, ge=0)
    s4: StrictInt | None = Field(default=None, ge=0)
    s5: StrictInt | None = Field(default=None, ge=0)
    s6: StrictInt | None = Field(default=None, ge=0)


FiniteReading = Annotated[float | None, Field(strict=True, allow_inf_nan=False)]


class TelemetryCreate(BaseModel):
    """One telemetry message; raw sensor fields are represented in volts."""

    model_config = ConfigDict(extra="forbid")

    schema_version: Literal["1.0"]
    timestamp_iso: datetime
    unit_id: Annotated[StrictStr, Field(min_length=1, max_length=128)]
    sample_id: Annotated[StrictStr, Field(min_length=1, max_length=128)]
    label: StrictStr | None = None
    cycle_no: Annotated[StrictInt, Field(ge=0)]
    phase: Phase
    s1: FiniteReading = None
    s2: FiniteReading = None
    s3: FiniteReading = None
    s4: FiniteReading = None
    s5: FiniteReading = None
    s6: FiniteReading = None
    co2_ppm: FiniteReading = None
    temp_c: FiniteReading = None
    rh_pct: FiniteReading = None
    data_origin: DataOrigin
    message_id: Annotated[StrictStr, Field(min_length=1, max_length=128)]
    adc_counts: ADCCounts | None = None

    @field_validator("timestamp_iso")
    @classmethod
    def require_timezone_and_normalize_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("timestamp_iso must include a timezone")
        return value.astimezone(timezone.utc)

    @field_validator("unit_id", "sample_id", "message_id")
    @classmethod
    def reject_whitespace_only(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be empty or whitespace")
        return value
