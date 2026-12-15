import logging
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(dotenv_path=BASE_DIR / ".env")


class Settings:
    """Centralized application configuration loaded from environment variables."""

    APP_NAME: str = "VidWiseAI API"
    APP_VERSION: str = "2.1.0"

    GEMINI_API_KEY: str | None = (os.getenv("GEMINI_API_KEY") or "").strip() or None
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "models/gemini-flash-latest")
    GEMINI_TIMEOUT_MS: int = int(os.getenv("GEMINI_TIMEOUT_MS", "20000"))
    GEMINI_VIDEO_TIMEOUT_MS: int = int(os.getenv("GEMINI_VIDEO_TIMEOUT_MS", "120000"))
    ENABLE_GEMINI_VIDEO_FALLBACK: bool = (
        os.getenv("ENABLE_GEMINI_VIDEO_FALLBACK", "true").lower() == "true"
    )

    @classmethod
    def get_gemini_fallback_models(cls) -> list[str]:
        raw = os.getenv(
            "GEMINI_FALLBACK_MODELS",
            "models/gemini-flash-lite-latest,models/gemini-3-flash-preview,models/gemini-3.1-flash-lite,models/gemini-3.5-flash-lite",
        )
        return [m.strip() for m in raw.split(",") if m.strip()]

    # Embedding provider:
    # - "auto": uses local sentence-transformers when installed, otherwise Gemini embeddings.
    # - "gemini": uses Google Gemini embedding API (ideal for serverless/cloud deployments).
    # - "local": forces local sentence-transformers model.
    EMBEDDING_PROVIDER: str = os.getenv("EMBEDDING_PROVIDER", "auto").strip().lower()
    GEMINI_EMBEDDING_MODEL: str = os.getenv(
        "GEMINI_EMBEDDING_MODEL",
        "models/gemini-embedding-001",
    )

    # Multilingual embedding model (384-dim, supports 50+ languages & cross-lingual retrieval).
    # Legacy English-only model BAAI/bge-small-en-v1.5 (also 384-dim) remains supported for existing indexes.
    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL",
        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    )
    LEGACY_ENGLISH_EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    EMBEDDING_DIMENSION: int = int(os.getenv("EMBEDDING_DIMENSION", "384"))

    # Whisper audio transcription fallback settings
    WHISPER_MODEL_SIZE: str = os.getenv("WHISPER_MODEL_SIZE", "base")
    WHISPER_DEVICE: str = os.getenv("WHISPER_DEVICE", "cpu")
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
    MAX_AUDIO_DURATION_SECONDS: int = int(os.getenv("MAX_AUDIO_DURATION_SECONDS", "1800"))
    MAX_AUDIO_FILE_MB: int = int(os.getenv("MAX_AUDIO_FILE_MB", "100"))
    ALLOW_YOUTUBE_AUDIO_FALLBACK: bool = (
        os.getenv("ALLOW_YOUTUBE_AUDIO_FALLBACK", "true").lower() == "true"
    )

    _DEFAULT_DATA_DIR = (
        Path("/tmp/vidwise_data") if os.getenv("VERCEL") else (BASE_DIR / "data")
    )
    DATA_DIR: Path = Path(os.getenv("VIDWISE_DATA_DIR", str(_DEFAULT_DATA_DIR)))
    VIDEOS_DIR: Path = DATA_DIR / "videos"
    TEMP_AUDIO_DIR: Path = DATA_DIR / "tmp_audio"

    MAX_PLAYLIST_VIDEOS: int = int(os.getenv("MAX_PLAYLIST_VIDEOS", "5"))
    DEFAULT_TOP_K: int = int(os.getenv("DEFAULT_TOP_K", "5"))
    CHUNK_MAX_WORDS: int = int(os.getenv("CHUNK_MAX_WORDS", "200"))
    CHUNK_OVERLAP_SEGMENTS: int = int(os.getenv("CHUNK_OVERLAP_SEGMENTS", "2"))

    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO").upper()

    @classmethod
    def get_cors_origins(cls) -> list[str]:
        raw = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000",
        )
        origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
        return origins or ["http://localhost:3000", "http://127.0.0.1:3000"]

    @classmethod
    def get_cors_origin_regex(cls) -> str | None:
        raw = os.getenv("CORS_ORIGIN_REGEX", r"https://.*\.vercel\.app").strip()
        return raw or None


settings = Settings()
try:
    settings.VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    settings.TEMP_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    # Read-only deployment filesystem (e.g. serverless container): fall back to /tmp
    settings.DATA_DIR = Path("/tmp/vidwise_data")
    settings.VIDEOS_DIR = settings.DATA_DIR / "videos"
    settings.TEMP_AUDIO_DIR = settings.DATA_DIR / "tmp_audio"
    settings.VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    settings.TEMP_AUDIO_DIR.mkdir(parents=True, exist_ok=True)


def configure_logging() -> logging.Logger:
    """Configure application logging without exposing secrets."""
    logging.basicConfig(
        level=getattr(logging, settings.LOG_LEVEL, logging.INFO),
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )
    return logging.getLogger("vidwise")


logger = configure_logging()
