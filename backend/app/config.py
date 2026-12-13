from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    api_key: str = ""
    database_url: str = "sqlite+aiosqlite:///./data/scraper.db"
    host: str = "0.0.0.0"
    port: int = 8000

    default_http_timeout_seconds: float = 10.0
    playwright_timeout_seconds: float = 25.0
    max_concurrent_polls: int = 25

    expo_push_url: str = "https://exp.host/--/api/v2/push/send"
    expo_access_token: str = ""

    default_user_agent: str = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    )


settings = Settings()
