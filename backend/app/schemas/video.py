from typing import Any, Literal
from pydantic import BaseModel, Field

VideoCategoryKey = Literal[
    "educational",
    "programming",
    "cooking",
    "travel",
    "fitness",
    "documentary",
    "product_review",
    "entertainment",
]

VIDEO_CATEGORY_LABELS: dict[str, str] = {
    "educational": "Educational / Academic",
    "programming": "Programming / Technical Tutorial",
    "cooking": "Cooking / Recipe",
    "travel": "Travel / Vlog",
    "fitness": "Fitness / Workout",
    "documentary": "Documentary / Informational",
    "product_review": "Product Review",
    "entertainment": "Entertainment / General",
}


class VideoCategoryInfo(BaseModel):
    category: VideoCategoryKey = "educational"
    label: str = "Educational / Academic"
    confidence: float = 0.0
    reasoning: str = ""
    source: Literal["ai", "manual"] = "ai"


class UpdateCategoryRequest(BaseModel):
    category: VideoCategoryKey


class VideoRequest(BaseModel):
    url: str = Field(..., min_length=1, description="YouTube video URL or video ID")
    force_reprocess: bool = Field(
        default=False,
        description="Re-fetch and re-index even if the video workspace already exists",
    )
    preferred_language: str | None = Field(
        default=None,
        description="Preferred YouTube caption language code (e.g. 'en', 'hi', 'es', 'fr').",
    )
    enable_audio_fallback: bool = Field(
        default=False,
        description="Opt-in local Whisper transcription fallback when YouTube captions are unavailable.",
    )
    confirm_audio_rights: bool = Field(
        default=False,
        description="User confirmation that they have rights/permission to transcribe audio for this video.",
    )
    fallback_language: str | None = Field(
        default=None,
        description="Optional explicit spoken language code for Whisper fallback when auto-detection is wrong.",
    )


class CaptionTrackInfo(BaseModel):
    language_code: str
    language_name: str
    is_generated: bool
    is_translatable: bool = False


class TranscriptStats(BaseModel):
    segment_count: int
    chunk_count: int
    word_count: int
    language_code: str | None = None
    language_name: str | None = None
    is_generated: bool | None = None
    transcript_source: str = "youtube_captions"
    available_tracks: list[CaptionTrackInfo] = Field(default_factory=list)


class VideoResponse(BaseModel):
    message: str
    video: dict[str, Any]
    already_processed: bool = False
    suggested_questions: list[str] = Field(default_factory=list)
    transcript_stats: TranscriptStats | None = None
    category_info: VideoCategoryInfo | None = None
    embedding_model: str | None = None
    needs_reindex: bool = False


class PlaylistRequest(BaseModel):
    url: str = Field(..., min_length=1, description="YouTube playlist URL")
    max_videos: int = Field(default=5, ge=1, le=5)
    preferred_language: str | None = None


class PlaylistVideoItemResult(BaseModel):
    video_id: str
    title: str | None = None
    status: str  # "processed" | "cached" | "failed"
    detail: str | None = None
    video: dict[str, Any] | None = None


class PlaylistResponse(BaseModel):
    message: str
    playlist_title: str | None = None
    total_found: int
    processed_count: int
    results: list[PlaylistVideoItemResult]


class VideoWorkspaceListItem(BaseModel):
    video_id: str
    title: str
    channel: str | None = None
    duration: int | float | None = None
    thumbnail: str | None = None
    language: str | None = None
    transcript_source: str = "youtube_captions"
    category_info: VideoCategoryInfo | None = None
    embedding_model: str | None = None
    needs_reindex: bool = False
    processed_at: str
    chunk_count: int
    word_count: int = 0
    has_summary: bool = False
    suggested_questions: list[str] = Field(default_factory=list)
