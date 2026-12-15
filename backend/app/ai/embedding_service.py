import importlib.util
import threading
from typing import Any

import numpy as np

from app.core.config import logger, settings
from app.core.exceptions import AIServiceError


class EmbeddingService:
    """
    Thread-safe embedding service supporting both local SentenceTransformer models
    and Google Gemini API embeddings (`models/gemini-embedding-001`).
    Caches local models by name so existing workspaces indexed with an earlier model
    can still be inspected safely without vector-space mismatch.
    """

    _models: dict[str, Any] = {}
    _resolved_default_model: str | None = None
    _lock = threading.Lock()

    @classmethod
    def _has_sentence_transformers(cls) -> bool:
        return importlib.util.find_spec("sentence_transformers") is not None

    @classmethod
    def _is_gemini_model(cls, model_name: str | None) -> bool:
        if not model_name:
            return False
        lowered = model_name.strip().lower()
        return lowered.startswith("models/gemini-embedding") or lowered.startswith("gemini-embedding")

    @classmethod
    def _resolve_provider(cls) -> str:
        provider = (settings.EMBEDDING_PROVIDER or "auto").strip().lower()
        if provider == "gemini":
            return "gemini"
        if provider == "local":
            return "local"
        if cls._has_sentence_transformers():
            return "local"
        return "gemini"

    @classmethod
    def _load_model_instance(cls, model_name: str) -> Any:
        if model_name in cls._models:
            return cls._models[model_name]

        with cls._lock:
            if model_name in cls._models:
                return cls._models[model_name]

            try:
                from sentence_transformers import SentenceTransformer
            except ImportError as exc:
                raise AIServiceError(
                    f"Local embedding package 'sentence-transformers' is unavailable in this environment; "
                    f"cannot query workspace indexed with '{model_name}'. Re-index with Gemini embeddings."
                ) from exc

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
        Resolve the active embedding model based on `EMBEDDING_PROVIDER` and runtime
        capabilities. Uses Gemini embeddings in serverless/cloud environments without local ML
        dependencies, or local multilingual SentenceTransformers otherwise.
        """
        if cls._resolved_default_model is not None:
            return cls._resolved_default_model

        if cls._resolve_provider() == "gemini":
            if not settings.GEMINI_API_KEY:
                raise AIServiceError(
                    "GEMINI_API_KEY is required when using Gemini embeddings."
                )
            cls._resolved_default_model = settings.GEMINI_EMBEDDING_MODEL
            logger.info("Using Gemini embedding model: %s", cls._resolved_default_model)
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
    def get_model(cls, model_name: str | None = None) -> tuple[Any, str]:
        target = model_name or cls.resolve_active_model_name()
        return cls._load_model_instance(target), target

    @staticmethod
    def _normalize_vector(values: list[float]) -> list[float]:
        arr = np.asarray(values, dtype=np.float32)
        norm = float(np.linalg.norm(arr))
        if norm > 0:
            arr = arr / norm
        return arr.tolist()

    @classmethod
    def _embed_with_gemini(
        cls,
        texts: list[str],
        model_name: str,
        is_query: bool,
    ) -> list[list[float]]:
        if not texts:
            return []
        if not settings.GEMINI_API_KEY:
            raise AIServiceError("GEMINI_API_KEY is not configured for Gemini embeddings.")

        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options={"timeout": settings.GEMINI_TIMEOUT_MS},
        )
        task_type = "RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT"
        results: list[list[float]] = []
        batch_size = 64
        try:
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                response = client.models.embed_content(
                    model=model_name,
                    contents=batch,
                    config=types.EmbedContentConfig(
                        output_dimensionality=settings.EMBEDDING_DIMENSION,
                        task_type=task_type,
                    ),
                )
                embeddings = getattr(response, "embeddings", None) or []
                for item in embeddings:
                    results.append(cls._normalize_vector(list(item.values)))
        except Exception as exc:
            raise AIServiceError(f"Gemini embedding request failed: {exc}") from exc

        if len(results) != len(texts):
            raise AIServiceError(
                f"Gemini embedding count mismatch: expected {len(texts)}, got {len(results)}"
            )
        return results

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
        target = model_name or cls.resolve_active_model_name()
        if cls._is_gemini_model(target):
            return cls._embed_with_gemini([text], target, is_query=True)[0]

        model = cls._load_model_instance(target)
        formatted = cls._format_for_model(text, target, is_query=True)
        embedding = model.encode(formatted, normalize_embeddings=True)
        return embedding.tolist()

    @classmethod
    def embed_texts(cls, texts: list[str], model_name: str | None = None) -> list[list[float]]:
        """Generate normalized embedding vectors for a batch of transcript chunks."""
        if not texts:
            return []
        target = model_name or cls.resolve_active_model_name()
        if cls._is_gemini_model(target):
            return cls._embed_with_gemini(texts, target, is_query=False)

        model = cls._load_model_instance(target)
        formatted = [cls._format_for_model(t, target, is_query=False) for t in texts]
        embeddings = model.encode(formatted, normalize_embeddings=True)
        return embeddings.tolist()
