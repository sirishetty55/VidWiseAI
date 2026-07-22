from sentence_transformers import SentenceTransformer


class EmbeddingService:
    """
    Service for generating text embeddings.
    """

    # Load model only once when the application starts
    model = SentenceTransformer("BAAI/bge-small-en-v1.5")

    @classmethod
    def embed_text(cls, text: str) -> list[float]:
        """
        Generate an embedding for a single text.

        Args:
            text: Input text

        Returns:
            Embedding vector as a list of floats.
        """

        embedding = cls.model.encode(
            text,
            normalize_embeddings=True,
        )

        return embedding.tolist()

    @classmethod
    def embed_texts(cls, texts: list[str]) -> list[list[float]]:
        """
        Generate embeddings for multiple texts.
        """

        embeddings = cls.model.encode(
            texts,
            normalize_embeddings=True,
        )

        return embeddings.tolist()