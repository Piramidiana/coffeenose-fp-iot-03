"""FastAPI application factory and HTTP telemetry endpoints."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.middleware.cors import CORSMiddleware

from backend.app.config import Settings
from backend.app.database import Base, make_engine, make_session_factory
from backend.app.repository import list_measurements as query_measurements
from backend.app.schemas import TelemetryCreate
from backend.app.services import (
    MessageIdConflict,
    ingest_telemetry,
    measurement_to_payload,
)


def create_app(settings: Settings | None = None, *, database_url: str | None = None) -> FastAPI:
    settings = settings or Settings.from_environment()
    engine = make_engine(database_url or settings.database_url)
    session_factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        Base.metadata.create_all(engine)
        yield
        engine.dispose()

    app = FastAPI(title="CoffeeNose API", version="1.0.0", lifespan=lifespan)
    app.state.session_factory = session_factory
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_, exc: RequestValidationError):
        # Do not echo malformed input (which could include NaN/Infinity) into JSON errors.
        errors = [
            {
                "loc": list(error.get("loc", ())),
                "msg": error.get("msg", "Invalid input"),
                "type": error.get("type", "value_error"),
            }
            for error in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": errors})

    def get_session():
        with session_factory() as session:
            yield session

    @app.get("/health")
    def health(session: Session = Depends(get_session)):
        session.execute(text("SELECT 1"))
        return {"status": "ok", "database": "ok"}

    @app.post(
        f"{settings.api_prefix}/measurements",
        status_code=status.HTTP_201_CREATED,
    )
    def ingest_measurement(
        payload: TelemetryCreate,
        response: Response,
        session: Session = Depends(get_session),
    ):
        try:
            outcome = ingest_telemetry(session, payload)
        except MessageIdConflict as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail=str(exc)
            ) from exc
        if outcome == "duplicate":
            response.status_code = status.HTTP_200_OK
        return {"status": outcome, "message_id": payload.message_id}

    @app.get(f"{settings.api_prefix}/measurements")
    def list_measurements(
        session: Session = Depends(get_session),
        *,
        unit_id: str | None = None,
        since: datetime | None = None,
        until: datetime | None = None,
        limit: Annotated[int, Query(ge=1, le=500)] = 100,
        offset: Annotated[int, Query(ge=0)] = 0,
    ):
        if (since is None) != (until is None):
            raise HTTPException(
                status_code=422,
                detail="since and until must be provided together",
            )
        if since is not None and until is not None:
            if (
                since.tzinfo is None
                or since.utcoffset() is None
                or until.tzinfo is None
                or until.utcoffset() is None
            ):
                raise HTTPException(
                    status_code=422,
                    detail="since and until must include a timezone",
                )
            since = since.astimezone(timezone.utc)
            until = until.astimezone(timezone.utc)
            if until <= since:
                raise HTTPException(
                    status_code=422, detail="until must be later than since"
                )
            if until - since > timedelta(days=31):
                raise HTTPException(
                    status_code=422,
                    detail="time range must not exceed 31 days",
                )
            since = since.replace(tzinfo=None)
            until = until.replace(tzinfo=None)
        records = query_measurements(
            session,
            unit_id=unit_id,
            since=since,
            until=until,
            limit=limit,
            offset=offset,
        )
        return [measurement_to_payload(record) for record in records]

    return app


app = create_app()
