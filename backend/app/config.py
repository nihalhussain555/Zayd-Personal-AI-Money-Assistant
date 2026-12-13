from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    MONGODB_URI: str = "mongodb://localhost:27017"
    DATABASE_NAME: str = "zayd_finance"
    JWT_SECRET: str = "dev-insecure-secret-change-in-production-32bytes-min"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-20b"
    GROQ_TIMEOUT_SECONDS: float = 45.0
    FRONTEND_URL: str = "http://localhost:5173"
    ENVIRONMENT: str = "development"
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_CLAIM_EMAIL: str = "mailto:support@zayd.app"
    DEFAULT_CURRENCY: str = "INR"
    DEFAULT_TIMEZONE: str = "Asia/Kolkata"
    LOG_LEVEL: str = "INFO"
    REQUEST_TIMEOUT_SECONDS: float = 25.0
    RATE_LIMIT_PER_MINUTE: int = 120
    AUTH_RATE_LIMIT_PER_MINUTE: int = 30
    MONGO_SERVER_SELECTION_TIMEOUT_MS: int = 5000
    MONGO_CONNECT_TIMEOUT_MS: int = 10000
    MONGO_SOCKET_TIMEOUT_MS: int = 25000
    MONGO_MAX_POOL_SIZE: int = 20
    MONGO_MIN_POOL_SIZE: int = 2

    model_config = SettingsConfigDict(
        env_file=BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT == "production":
            if self.JWT_SECRET == "dev-insecure-secret-change-in-production-32bytes-min" or len(self.JWT_SECRET) < 32:
                raise ValueError("JWT_SECRET must be a unique secret of at least 32 characters in production.")
            if self.MONGODB_URI.startswith("mongodb://localhost"):
                raise ValueError("MONGODB_URI must point to the configured production database.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
