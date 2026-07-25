from fastapi import APIRouter, HTTPException

from app.schemas.video import VideoRequest, VideoResponse
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.video_pipeline import VideoPipeline

router = APIRouter()

pipeline = VideoPipeline()


@router.post(
    "/process-video",
    response_model=VideoResponse,
)
def process_video(request: VideoRequest):
    """
    Process a YouTube video and build the vector store.
    """

    try:
        video_info = pipeline.process_video(
            request.url
        )

        return VideoResponse(
            message="Video processed successfully!",
            video=video_info,
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e),
        )


@router.post(
    "/chat",
    response_model=ChatResponse,
)
def chat(request: ChatRequest):
    """
    Ask questions about the processed video.
    """

    try:
        answer = pipeline.ask_question(
            request.question
        )

        return ChatResponse(
            answer=answer
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e),
        )