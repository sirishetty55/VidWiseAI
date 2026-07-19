from fastapi import APIRouter

from app.schemas.video import VideoRequest, VideoResponse
from app.services.youtube_service import YouTubeService

router = APIRouter(
    prefix="/video",
    tags=["Video"]
)


@router.post(
    "/process",
    response_model=VideoResponse
)
def process_video(request: VideoRequest):
    return YouTubeService.get_video_info(
        str(request.url)
    )