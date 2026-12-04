from pydantic import BaseModel


class TranscriptSegment(BaseModel):
    text: str
    start: float
    end: float
    duration: float


class TranscriptChunk(BaseModel):
    text: str
    start: float
    end: float
    chunk_index: int = 0
