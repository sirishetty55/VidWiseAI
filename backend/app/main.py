from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ai.embedding_service import EmbeddingService
from app.api.routes.video import router as video_router
from app.core.config import settings
from app.core.exceptions import VidWiseError
from app.services.audio_transcription_service import AudioTranscriptionService

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Multilingual, context-aware AI YouTube Research & Learning Platform using RAG, FAISS, SentenceTransformers, Whisper, and Gemini.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_origin_regex=settings.get_cors_origin_regex(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(VidWiseError)
async def vidwise_exception_handler(_request: Request, exc: VidWiseError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.get("/")
def home():
    return {
        "message": "VidWise AI Backend Running 🚀",
        "version": settings.APP_VERSION,
    }


@app.get("/health")
def health():
    try:
        resolved_emb = EmbeddingService.resolve_active_model_name()
    except Exception:
        resolved_emb = settings.EMBEDDING_MODEL

    return {
        "status": "ok",
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "embedding_model": resolved_emb,
        "configured_embedding_model": settings.EMBEDDING_MODEL,
        "gemini_model": settings.GEMINI_MODEL,
        "whisper_available": AudioTranscriptionService.is_available(),
        "whisper_model_size": settings.WHISPER_MODEL_SIZE,
    }


app.include_router(video_router)
