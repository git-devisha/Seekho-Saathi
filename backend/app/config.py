import secrets
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR.parent / ".env", BACKEND_DIR / ".env"), extra="ignore"
    )

    database_url: str = f"sqlite:///{(DATA_DIR / 'seekho.db').as_posix()}"
    secret_key: str = ""
    ai_provider: str = "mock"  # mock | gemini | openai
    ai_timeout_s: float = 10.0
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    allow_teacher_signup: bool = False
    demo_teacher_email: str = ""
    demo_teacher_password: str = ""
    cors_origins: list[str] = ["http://localhost:5173"]


def _dev_secret() -> str:
    """Generated once per install, kept out of source control."""
    path = DATA_DIR / ".secret"
    if not path.exists():
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_urlsafe(48))
    return path.read_text().strip()


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if not s.secret_key:
        s.secret_key = _dev_secret()
    return s
