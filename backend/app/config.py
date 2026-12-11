"""Environment-backed application configuration."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    database_url: str
    api_prefix: str

    @classmethod
    def from_environment(cls) -> "Settings":
        return cls(
            database_url=os.getenv(
                "COFFEENOSE_DATABASE_URL", "sqlite:///./coffeenose.db"
            ),
            api_prefix=os.getenv("COFFEENOSE_API_PREFIX", "/api/v1"),
        )
