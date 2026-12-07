import json
from pathlib import Path

import faiss
import numpy as np

from app.schemas.transcript import TranscriptChunk


class VectorStore:
    """FAISS vector store holding embeddings and corresponding chunks for a single video."""

    def __init__(self, dimension: int = 384):
        self.dimension = dimension
        self.index = faiss.IndexFlatL2(dimension)
        self.chunks: list = []

    def add(self, embeddings, chunks):
        if embeddings is None or chunks is None or len(embeddings) == 0 or len(chunks) == 0:
            return
        vectors = np.array(embeddings).astype("float32")
        if vectors.ndim == 1:
            vectors = vectors.reshape(1, -1)
        self.index.add(vectors)
        self.chunks.extend(chunks)

    def search_with_scores(self, embedding, k: int = 5) -> list[tuple]:
        if not self.chunks or self.index.ntotal == 0:
            return []
        effective_k = min(max(1, k), len(self.chunks))
        query = np.array([embedding]).astype("float32")
        distances, indices = self.index.search(query, effective_k)

        results = []
        for distance, idx in zip(distances[0], indices[0]):
            if 0 <= idx < len(self.chunks):
                # Convert squared L2 distance on normalized vectors to cosine similarity [0, 1]
                similarity = max(0.0, min(1.0, 1.0 - (float(distance) / 2.0)))
                results.append((self.chunks[idx], round(similarity, 4)))
        return results

    def search(self, embedding, k: int = 5) -> list:
        return [chunk for chunk, _score in self.search_with_scores(embedding, k=k)]

    def save(self, directory: Path) -> None:
        directory.mkdir(parents=True, exist_ok=True)
        # Use Python file I/O with serialize_index so non-ASCII Unicode paths on Windows (e.g. OneDrive) never fail C++ fopen
        index_bytes = faiss.serialize_index(self.index).tobytes()
        (directory / "index.faiss").write_bytes(index_bytes)
        serialized = [
            chunk.model_dump() if hasattr(chunk, "model_dump") else {"text": str(chunk), "start": 0.0, "end": 0.0, "chunk_index": i}
            for i, chunk in enumerate(self.chunks)
        ]
        (directory / "chunks.json").write_text(
            json.dumps(serialized, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    @classmethod
    def load(cls, directory: Path, dimension: int = 384) -> "VectorStore":
        index_path = directory / "index.faiss"
        chunks_path = directory / "chunks.json"
        if not index_path.exists() or not chunks_path.exists():
            raise FileNotFoundError(f"Vector store files missing in {directory}")

        store = cls(dimension=dimension)
        raw_bytes = np.frombuffer(index_path.read_bytes(), dtype="uint8")
        store.index = faiss.deserialize_index(raw_bytes)
        raw_chunks = json.loads(chunks_path.read_text(encoding="utf-8"))
        store.chunks = [TranscriptChunk(**item) for item in raw_chunks]
        return store
