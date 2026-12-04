class VidWiseError(Exception):
    """Base application exception with HTTP status code."""

    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class InvalidURLError(VidWiseError):
    """Raised when the provided YouTube URL is malformed or unsupported."""

    def __init__(self, message: str = "Please provide a valid YouTube video URL."):
        super().__init__(message, status_code=400)


class VideoUnavailableError(VidWiseError):
    """Raised when video metadata cannot be retrieved or the video is private/unavailable."""

    def __init__(self, message: str = "This YouTube video is unavailable or private."):
        super().__init__(message, status_code=404)


class TranscriptUnavailableError(VidWiseError):
    """Raised when no usable transcript exists for the video."""

    def __init__(
        self,
        message: str = "No transcript or captions are available for this video.",
    ):
        super().__init__(message, status_code=422)


class AudioTranscriptionError(VidWiseError):
    """Raised when optional Whisper audio transcription cannot run or fails."""

    def __init__(
        self,
        message: str = "Audio transcription fallback could not complete.",
        status_code: int = 422,
    ):
        super().__init__(message, status_code=status_code)


class WorkspaceNotFoundError(VidWiseError):
    """Raised when a requested video workspace has not been processed."""

    def __init__(
        self,
        message: str = "No processed video found. Please process a YouTube video first.",
    ):
        super().__init__(message, status_code=404)


class IndexMigrationRequiredError(VidWiseError):
    """Raised when a workspace's FAISS index uses a different embedding model and requires re-indexing."""

    def __init__(
        self,
        message: str = "This workspace was indexed with an older embedding model. Please re-index it to query with the current model.",
    ):
        super().__init__(message, status_code=409)


class AIServiceError(VidWiseError):
    """Raised when the LLM or embedding service fails."""

    def __init__(self, message: str = "AI generation service failed. Please try again."):
        super().__init__(message, status_code=502)
