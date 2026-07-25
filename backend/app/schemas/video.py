from pydantic import BaseModel


class VideoRequest(BaseModel):
    url: str


class VideoResponse(BaseModel):
    message: str
    video: dict