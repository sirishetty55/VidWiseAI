from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.core.exceptions import VidWiseError
from app.schemas.chat import ChatRequest, ChatResponse
from app.schemas.learning import (
    ContextInsightsRequest,
    ContextInsightsResponse,
    ExplainSimplyRequest,
    ExplainSimplyResponse,
    FlashcardRequest,
    FlashcardResponse,
    QuizRequest,
    QuizResponse,
    SummaryRequest,
    VideoSummaryResponse,
)
from app.schemas.video import (
    PlaylistRequest,
    PlaylistResponse,
    UpdateCategoryRequest,
    VideoRequest,
    VideoResponse,
    VideoWorkspaceListItem,
)
from app.services.transcript_service import TranscriptService
from app.services.video_pipeline import VideoPipeline
from app.utils.youtube_url import extract_video_id

router = APIRouter()
pipeline = VideoPipeline()


def _handle_error(exc: Exception) -> HTTPException:
    if isinstance(exc, VidWiseError):
        return HTTPException(status_code=exc.status_code, detail=exc.message)
    return HTTPException(status_code=500, detail=str(exc))


@router.get("/caption-tracks")
def get_caption_tracks(url: str):
    """Inspect available manual & auto-generated YouTube caption tracks for a URL."""
    try:
        video_id = extract_video_id(url)
        tracks = TranscriptService.list_available_tracks(video_id)
        return {
            "video_id": video_id,
            "tracks": [t.model_dump() for t in tracks],
        }
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/process-video", response_model=VideoResponse)
def process_video(request: VideoRequest):
    """Process a YouTube video using captions or opt-in Whisper audio fallback."""
    try:
        return pipeline.process_video_detailed(
            request.url,
            force_reprocess=request.force_reprocess,
            preferred_language=request.preferred_language,
            enable_audio_fallback=request.enable_audio_fallback,
            confirm_audio_rights=request.confirm_audio_rights,
            fallback_language=request.fallback_language,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/transcribe-audio", response_model=VideoResponse)
async def transcribe_uploaded_audio(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    language: str | None = Form(default=None),
    video_url: str | None = Form(default=None),
):
    """Transcribe an uploaded authorized audio/video file locally with faster-whisper."""
    try:
        content = await file.read()
        return pipeline.process_uploaded_audio(
            file_bytes=content,
            filename=file.filename or "audio.mp3",
            title=title,
            language=language,
            video_url=video_url,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/process-playlist", response_model=PlaylistResponse)
def process_playlist(request: PlaylistRequest):
    """Process up to 5 videos from a public/unlisted YouTube playlist."""
    try:
        return pipeline.process_playlist(
            request.url,
            max_videos=request.max_videos,
            preferred_language=request.preferred_language,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    """Ask a natural-language question grounded in a specific video's FAISS vector store."""
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    try:
        return pipeline.ask_question_detailed(
            question=question,
            video_id=request.video_id,
            top_k=request.top_k,
            history=request.history,
            answer_language=request.answer_language,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.get("/videos", response_model=list[VideoWorkspaceListItem])
def list_videos():
    """List all persisted video workspaces."""
    return pipeline.list_workspaces()


@router.get("/videos/{video_id}")
def get_video_workspace(video_id: str):
    """Fetch metadata, transcript segments, category, suggested questions, and cached insights."""
    try:
        return pipeline.get_workspace_details(video_id)
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/reindex")
def reindex_video_workspace(video_id: str):
    """Rebuild a workspace's FAISS index using the currently configured embedding model."""
    try:
        return pipeline.reindex_workspace(video_id)
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.patch("/videos/{video_id}/category")
def update_video_category(video_id: str, request: UpdateCategoryRequest):
    """Manually override the detected video category."""
    try:
        return pipeline.update_category(video_id, request.category)
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.delete("/videos/{video_id}")
def delete_video_workspace(video_id: str):
    """Delete a persisted video workspace and its isolated FAISS index."""
    try:
        pipeline.delete_workspace(video_id)
        return {"message": f"Deleted workspace for video {video_id}."}
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/summary", response_model=VideoSummaryResponse)
def summarize_video(video_id: str, request: SummaryRequest | None = None):
    """Generate or return cached transcript-grounded AI summary and key takeaways."""
    answer_lang = request.answer_language if request else "original"
    force = request.force_regenerate if request else False
    try:
        return pipeline.get_or_generate_summary(
            video_id,
            answer_language=answer_lang,
            force_regenerate=force,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/insights", response_model=ContextInsightsResponse)
def generate_context_insights(
    video_id: str,
    request: ContextInsightsRequest | None = None,
):
    """Generate category-specific structured insights grounded in the video transcript."""
    answer_lang = request.answer_language if request else "original"
    force = request.force_regenerate if request else False
    try:
        return pipeline.get_or_generate_context_insights(
            video_id,
            answer_language=answer_lang,
            force_regenerate=force,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/quiz", response_model=QuizResponse)
def generate_quiz(video_id: str, request: QuizRequest | None = None):
    """Generate an optional multiple-choice quiz grounded in the video transcript."""
    num_questions = request.num_questions if request else 5
    answer_lang = request.answer_language if request else "original"
    try:
        return pipeline.generate_quiz(
            video_id,
            num_questions=num_questions,
            answer_language=answer_lang,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/flashcards", response_model=FlashcardResponse)
def generate_flashcards(video_id: str, request: FlashcardRequest | None = None):
    """Generate optional study flashcards grounded in the video transcript."""
    num_cards = request.num_cards if request else 8
    answer_lang = request.answer_language if request else "original"
    try:
        return pipeline.generate_flashcards(
            video_id,
            num_cards=num_cards,
            answer_language=answer_lang,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc


@router.post("/videos/{video_id}/explain-simply", response_model=ExplainSimplyResponse)
def explain_simply(video_id: str, request: ExplainSimplyRequest):
    """Rewrite an AI answer in simple, beginner-friendly language."""
    try:
        return pipeline.explain_simply(
            video_id=video_id,
            answer_text=request.answer_text,
            question=request.question,
            answer_language=request.answer_language,
        )
    except Exception as exc:
        raise _handle_error(exc) from exc
