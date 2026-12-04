import json
import shutil
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from app.core.config import settings
from app.schemas.transcript import TranscriptSegment
from app.services.vector_store import VectorStore


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class VideoWorkspace:
    video_id: str
    video_info: dict
    transcript: list[TranscriptSegment]
    vector_store: VectorStore
    transcript_stats: dict
    processed_at: str
    suggested_questions: list[str]
    embedding_model: str = settings.LEGACY_ENGLISH_EMBEDDING_MODEL
    embedding_dimension: int = settings.EMBEDDING_DIMENSION
    category_info: dict | None = None
    summary: dict | None = None
    context_insights: dict[str, dict] = field(default_factory=dict)


class WorkspaceStore:
    """
    Manages isolated per-video workspaces on disk and in memory.
    Tracks the exact embedding model used to index each workspace so
    legacy indexes never mix vector spaces with newer multilingual models.
    """

    def __init__(self, base_dir: Path | None = None):
        self.base_dir = base_dir or settings.VIDEOS_DIR
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self._cache: dict[str, VideoWorkspace] = {}

    def _video_dir(self, video_id: str) -> Path:
        safe_id = "".join(ch for ch in video_id if ch.isalnum() or ch in ("-", "_"))
        return self.base_dir / safe_id

    def exists(self, video_id: str) -> bool:
        video_dir = self._video_dir(video_id)
        return (
            (video_dir / "metadata.json").exists()
            and (video_dir / "transcript.json").exists()
            and (video_dir / "index.faiss").exists()
            and (video_dir / "chunks.json").exists()
        )

    def _serialize_metadata(self, workspace: VideoWorkspace) -> dict:
        return {
            "video_id": workspace.video_id,
            "video_info": workspace.video_info,
            "transcript_stats": workspace.transcript_stats,
            "processed_at": workspace.processed_at,
            "suggested_questions": workspace.suggested_questions,
            "embedding_model": workspace.embedding_model,
            "embedding_dimension": workspace.embedding_dimension,
            "category_info": workspace.category_info,
            "summary": workspace.summary,
            "context_insights": workspace.context_insights,
        }

    def save_workspace(self, workspace: VideoWorkspace) -> None:
        video_dir = self._video_dir(workspace.video_id)
        video_dir.mkdir(parents=True, exist_ok=True)

        workspace.vector_store.save(video_dir)

        transcript_payload = [seg.model_dump() for seg in workspace.transcript]
        (video_dir / "transcript.json").write_text(
            json.dumps(transcript_payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        (video_dir / "metadata.json").write_text(
            json.dumps(self._serialize_metadata(workspace), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        self._cache[workspace.video_id] = workspace

    def update_metadata(
        self,
        video_id: str,
        *,
        summary: dict | None = None,
        suggested_questions: list[str] | None = None,
        category_info: dict | None = None,
        context_insights_entry: tuple[str, dict] | None = None,
    ) -> VideoWorkspace:
        workspace = self.get_workspace(video_id)
        if workspace is None:
            raise FileNotFoundError(f"Workspace for {video_id} not found")
        if summary is not None:
            workspace.summary = summary
        if suggested_questions is not None:
            workspace.suggested_questions = suggested_questions
        if category_info is not None:
            workspace.category_info = category_info
        if context_insights_entry is not None:
            cache_key, payload = context_insights_entry
            workspace.context_insights[cache_key] = payload

        video_dir = self._video_dir(video_id)
        (video_dir / "metadata.json").write_text(
            json.dumps(self._serialize_metadata(workspace), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return workspace

    def get_workspace(self, video_id: str) -> VideoWorkspace | None:
        if video_id in self._cache:
            return self._cache[video_id]

        if not self.exists(video_id):
            return None

        video_dir = self._video_dir(video_id)
        metadata = json.loads((video_dir / "metadata.json").read_text(encoding="utf-8"))
        raw_transcript = json.loads((video_dir / "transcript.json").read_text(encoding="utf-8"))
        transcript = [TranscriptSegment(**item) for item in raw_transcript]

        emb_dim = int(metadata.get("embedding_dimension") or settings.EMBEDDING_DIMENSION)
        vector_store = VectorStore.load(video_dir, dimension=emb_dim)

        workspace = VideoWorkspace(
            video_id=video_id,
            video_info=metadata.get("video_info", {}),
            transcript=transcript,
            vector_store=vector_store,
            transcript_stats=metadata.get("transcript_stats", {}),
            processed_at=metadata.get("processed_at") or _utc_now_iso(),
            suggested_questions=metadata.get("suggested_questions", []),
            embedding_model=metadata.get("embedding_model") or settings.LEGACY_ENGLISH_EMBEDDING_MODEL,
            embedding_dimension=emb_dim,
            category_info=metadata.get("category_info"),
            summary=metadata.get("summary"),
            context_insights=metadata.get("context_insights") or {},
        )
        self._cache[video_id] = workspace
        return workspace

    def list_workspaces(self, active_embedding_model: str | None = None) -> list[dict]:
        items: list[dict] = []
        if not self.base_dir.exists():
            return items

        for entry in self.base_dir.iterdir():
            if not entry.is_dir():
                continue
            meta_file = entry / "metadata.json"
            if not meta_file.exists():
                continue
            try:
                meta = json.loads(meta_file.read_text(encoding="utf-8"))
                info = meta.get("video_info", {})
                stats = meta.get("transcript_stats", {})
                ws_emb = meta.get("embedding_model") or settings.LEGACY_ENGLISH_EMBEDDING_MODEL
                items.append(
                    {
                        "video_id": meta.get("video_id") or entry.name,
                        "title": info.get("title") or entry.name,
                        "channel": info.get("channel"),
                        "duration": info.get("duration"),
                        "thumbnail": info.get("thumbnail"),
                        "language": stats.get("language_code") or info.get("language"),
                        "transcript_source": stats.get("transcript_source", "youtube_captions"),
                        "category_info": meta.get("category_info"),
                        "embedding_model": ws_emb,
                        "needs_reindex": bool(
                            active_embedding_model and ws_emb != active_embedding_model
                        ),
                        "processed_at": meta.get("processed_at") or "",
                        "chunk_count": stats.get("chunk_count", 0),
                        "word_count": stats.get("word_count", 0),
                        "has_summary": meta.get("summary") is not None,
                        "suggested_questions": meta.get("suggested_questions", []),
                    }
                )
            except Exception:
                continue

        items.sort(key=lambda item: item.get("processed_at", ""), reverse=True)
        return items

    def delete_workspace(self, video_id: str) -> bool:
        self._cache.pop(video_id, None)
        video_dir = self._video_dir(video_id)
        if not video_dir.exists():
            return False
        shutil.rmtree(video_dir)
        return True
