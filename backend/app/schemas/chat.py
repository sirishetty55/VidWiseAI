from pydantic import BaseModel, Field


class ChatHistoryItem(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str


class SourceCitation(BaseModel):
    chunk_index: int
    start: float
    end: float
    text_preview: str
    score: float


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    video_id: str | None = Field(
        default=None,
        description="Target video workspace ID. Uses the active video if omitted.",
    )
    top_k: int = Field(default=5, ge=1, le=12)
    history: list[ChatHistoryItem] = Field(default_factory=list)
    answer_language: str = Field(
        default="original",
        description="Preferred response language: 'original', 'en', 'auto', or a language name/code (e.g. 'Hindi', 'Spanish').",
    )


class ChatResponse(BaseModel):
    answer: str
    video_id: str | None = None
    answer_language: str = "original"
    sources: list[SourceCitation] = Field(default_factory=list)
    timestamps: list[float] = Field(default_factory=list)
