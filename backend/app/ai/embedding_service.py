import threading
from sentence_transformers import SentenceTransformer

from app.core.config import logger, settings
from app.core.exceptions import AIServiceError


class EmbeddingService:
    """
    Thread-safe embedding service supporting configurable multilingual and English models.
    Caches models by name so existing workspaces indexed with an earlier model can still
    be inspected safely without vector-space mismatch.
    """

    _models: dict[str, SentenceTransformer] = {}
    _resolved_default_model: str | None = None
    _lock = threading.Lock()

    @classmethod
    def _load_model_instance(cls, model_name: str) -> SentenceTransformer:
        if model_name in cls._models:
            return cls._models[model_name]

        with cls._lock:
            if model_name in cls._models:
                return cls._models[model_name]

            try:
                model = SentenceTransformer(model_name, local_files_only=True)
                logger.info("Loaded embedding model from local cache: %s", model_name)
                cls._models[model_name] = model
                return model
            except Exception:
                try:
                    model = SentenceTransformer(model_name)
                    logger.info("Downloaded and loaded embedding model: %s", model_name)
                    cls._models[model_name] = model
                    return model
                except Exception as exc:
                    raise AIServiceError(
                        f"Failed to load embedding model '{model_name}': {exc}"
                    ) from exc

    @classmethod
    def resolve_active_model_name(cls) -> str:
        """
        Resolve the configured embedding model. If the configured multilingual model is not
        cached and cannot be downloaded offline, fall back gracefully to the cached legacy
        model so the application remains usable while accurately tagging workspace metadata.
        """
        if cls._resolved_default_model is not None:
            return cls._resolved_default_model

        configured = settings.EMBEDDING_MODEL
        try:
            cls._load_model_instance(configured)
            cls._resolved_default_model = configured
            return configured
        except AIServiceError:
            legacy = settings.LEGACY_ENGLISH_EMBEDDING_MODEL
            if configured != legacy:
                logger.warning(
                    "Configured embedding model '%s' could not be loaded; falling back to '%s'.",
                    configured,
                    legacy,
                )
                cls._load_model_instance(legacy)
                cls._resolved_default_model = legacy
                return legacy
            raise

    @classmethod
    def get_model(cls, model_name: str | None = None) -> tuple[SentenceTransformer, str]:
        target = model_name or cls.resolve_active_model_name()
        return cls._load_model_instance(target), target

    @staticmethod
    def _format_for_model(text: str, model_name: str, is_query: bool) -> str:
        # E5 models require explicit query/passage prefixes for optimal retrieval
        if "e5" in model_name.lower():
            prefix = "query: " if is_query else "passage: "
            return prefix + text
        return text

    @classmethod
    def embed_text(cls, text: str, model_name: str | None = None) -> list[float]:
        """Generate a normalized embedding vector for a single query string."""
        model, resolved_name = cls.get_model(model_name)
        formatted = cls._format_for_model(text, resolved_name, is_query=True)
        embedding = model.encode(formatted, normalize_embeddings=True)
        return embedding.tolist()

    @classmethod
    def embed_texts(cls, texts: list[str], model_name: str | None = None) -> list[list[float]]:
        """Generate normalized embedding vectors for a batch of transcript chunks."""
        if not texts:
            return []
        model, resolved_name = cls.get_model(model_name)
        formatted = [cls._format_for_model(t, resolved_name, is_query=False) for t in texts]
        embeddings = model.encode(formatted, normalize_embeddings=True)
        return embeddings.tolist()
