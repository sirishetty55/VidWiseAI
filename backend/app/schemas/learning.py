from typing import Any
from pydantic import BaseModel, Field


class SummaryRequest(BaseModel):
    answer_language: str = Field(default="original")
    force_regenerate: bool = Field(default=False)


class VideoSummaryResponse(BaseModel):
    video_id: str
    main_topic: str
    overview: str
    important_ideas: list[str] = Field(default_factory=list)
    key_takeaways: list[str] = Field(default_factory=list)
    important_concepts: list[str] = Field(default_factory=list)
    answer_language: str = "original"


class ContextInsightsRequest(BaseModel):
    answer_language: str = Field(default="original")
    force_regenerate: bool = Field(default=False)


class ContextInsightsResponse(BaseModel):
    video_id: str
    category: str
    category_label: str
    answer_language: str = "original"
    data: dict[str, Any] = Field(default_factory=dict)


class QuizRequest(BaseModel):
    num_questions: int = Field(default=5, ge=3, le=10)
    answer_language: str = Field(default="original")


class QuizQuestion(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    explanation: str
    timestamp_seconds: float | None = None


class QuizResponse(BaseModel):
    video_id: str
    questions: list[QuizQuestion]
    answer_language: str = "original"


class FlashcardRequest(BaseModel):
    num_cards: int = Field(default=8, ge=4, le=15)
    answer_language: str = Field(default="original")


class Flashcard(BaseModel):
    concept: str
    front: str
    back: str
    timestamp_seconds: float | None = None


class FlashcardResponse(BaseModel):
    video_id: str
    flashcards: list[Flashcard]
    answer_language: str = "original"


class ExplainSimplyRequest(BaseModel):
    answer_text: str = Field(..., min_length=1, max_length=8000)
    question: str | None = None
    answer_language: str = Field(default="original")


class ExplainSimplyResponse(BaseModel):
    video_id: str
    simplified_answer: str
