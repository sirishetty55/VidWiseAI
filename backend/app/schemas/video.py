from pydantic import BaseModel, HttpUrl


class VideoRequest(BaseModel):
    url: HttpUrl


class VideoResponse(BaseModel):
    video_id: str
    title: str
    channel: str
    duration: int
    thumbnail: str
    language: str | None = None