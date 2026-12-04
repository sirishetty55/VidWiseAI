import hashlib
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app.ai.embedding_service import EmbeddingService
from app.ai.llm_service import LLMService
from app.core.config import logger, settings
from app.core.exceptions import (
    AIServiceError,
    AudioTranscriptionError,
    IndexMigrationRequiredError,
    TranscriptUnavailableError,
    WorkspaceNotFoundError,
)
from app.schemas.chat import SourceCitation
from app.schemas.video import VIDEO_CATEGORY_LABELS
from app.services.audio_transcription_service import AudioTranscriptionService
from app.services.transcript_service import TranscriptService
from app.services.vector_store import VectorStore
from app.services.workspace_store import VideoWorkspace, WorkspaceStore
from app.services.youtube_service import YouTubeService
from app.utils.chunker import Chunker
from app.utils.youtube_url import extract_video_id


class VideoPipeline:
    """
    End-to-end multilingual RAG & context-aware video learning pipeline.
    Supports isolated per-video FAISS workspaces, caption + Whisper fallback
    transcription, embedding model tracking/re-indexing, and category-specific outputs.
    """

    def __init__(self, workspace_store: WorkspaceStore | None = None):
        self.workspace_store = workspace_store or WorkspaceStore()
        self.active_video_id: str | None = None

        # Backward-compatible attributes populated for the active video
        self.vector_store = VectorStore(dimension=settings.EMBEDDING_DIMENSION)
        self.video_info = None
        self.transcript = []
        self.chunks = []

    def _sync_active_attributes(self, workspace: VideoWorkspace) -> None:
        self.active_video_id = workspace.video_id
        self.video_info = workspace.video_info
        self.transcript = workspace.transcript
        self.vector_store = workspace.vector_store
        self.chunks = workspace.vector_store.chunks

    def _resolve_workspace(self, video_id: str | None = None) -> VideoWorkspace:
        target_id = video_id or self.active_video_id
        if not target_id:
            raise WorkspaceNotFoundError(
                "No video is currently active. Please process or select a YouTube video first."
            )

        workspace = self.workspace_store.get_workspace(target_id)
        if workspace is None:
            raise WorkspaceNotFoundError(
                f"Video workspace '{target_id}' was not found. Please process the video first."
            )
        return workspace

    def _build_and_save_workspace(
        self,
        *,
        video_id: str,
        video_info: dict,
        transcript_result,
    ) -> VideoWorkspace:
        segments = transcript_result.segments
        chunks = Chunker.create_chunks(
            segments,
            max_words=settings.CHUNK_MAX_WORDS,
            overlap_segments=settings.CHUNK_OVERLAP_SEGMENTS,
        )

        active_model = EmbeddingService.resolve_active_model_name()
        texts = [chunk.text for chunk in chunks]
        embeddings = EmbeddingService.embed_texts(texts, model_name=active_model)

        store = VectorStore(dimension=settings.EMBEDDING_DIMENSION)
        store.add(embeddings, chunks)

        word_count = sum(len(seg.text.split()) for seg in segments)
        transcript_stats = {
            "segment_count": len(segments),
            "chunk_count": len(chunks),
            "word_count": word_count,
            "language_code": transcript_result.language_code,
            "language_name": transcript_result.language_name,
            "is_generated": transcript_result.is_generated,
            "transcript_source": transcript_result.transcript_source,
            "available_tracks": [
                t.model_dump() if hasattr(t, "model_dump") else t
                for t in transcript_result.available_tracks
            ],
        }

        category_info = LLMService.classify_video(segments, video_info)
        suggested_questions = LLMService.generate_suggested_questions(
            segments,
            video_info.get("title", ""),
            transcript_language=transcript_result.language_code,
        )

        workspace = VideoWorkspace(
            video_id=video_id,
            video_info=video_info,
            transcript=segments,
            vector_store=store,
            transcript_stats=transcript_stats,
            processed_at=datetime.now(timezone.utc).isoformat(),
            suggested_questions=suggested_questions,
            embedding_model=active_model,
            embedding_dimension=settings.EMBEDDING_DIMENSION,
            category_info=category_info,
            summary=None,
            context_insights={},
        )
        self.workspace_store.save_workspace(workspace)
        self._sync_active_attributes(workspace)
        return workspace

    def process_video_detailed(
        self,
        url: str,
        force_reprocess: bool = False,
        preferred_language: str | None = None,
        enable_audio_fallback: bool = False,
        confirm_audio_rights: bool = False,
        fallback_language: str | None = None,
    ) -> dict:
        video_id = extract_video_id(url)
        active_model = EmbeddingService.resolve_active_model_name()

        if not force_reprocess and self.workspace_store.exists(video_id):
            existing = self.workspace_store.get_workspace(video_id)
            if existing is not None:
                existing_lang = (
                    existing.transcript_stats.get("language_code") or ""
                ).lower()
                pref_matches = (
                    not preferred_language
                    or existing_lang == preferred_language.strip().lower()
                    or existing_lang.startswith(
                        f"{preferred_language.strip().lower().split('-')[0]}-"
                    )
                )
                if pref_matches:
                    if not existing.category_info:
                        cat_info = LLMService.classify_video(
                            existing.transcript, existing.video_info
                        )
                        existing = self.workspace_store.update_metadata(
                            video_id, category_info=cat_info
                        )
                    self._sync_active_attributes(existing)
                    return {
                        "message": "Loaded existing video workspace.",
                        "video": existing.video_info,
                        "already_processed": True,
                        "suggested_questions": existing.suggested_questions,
                        "transcript_stats": existing.transcript_stats,
                        "category_info": existing.category_info,
                        "embedding_model": existing.embedding_model,
                        "needs_reindex": existing.embedding_model != active_model,
                    }

        logger.info("Processing YouTube video: %s (preferred_lang=%s)", video_id, preferred_language)
        video_info = YouTubeService.get_video_info(url)

        try:
            transcript_result = TranscriptService.get_transcript_with_meta(
                video_info["video_id"],
                preferred_language=preferred_language,
            )
        except TranscriptUnavailableError as caption_err:
            if not enable_audio_fallback:
                raise TranscriptUnavailableError(
                    f"{caption_err.message} You can enable the opt-in Whisper audio fallback (for content you have rights to transcribe) or upload an authorized audio file."
                ) from caption_err

            logger.info("Captions unavailable for %s; running opt-in Whisper fallback.", video_id)
            transcript_result = AudioTranscriptionService.transcribe_youtube_fallback(
                video_info["video_id"],
                duration_seconds=video_info.get("duration"),
                language=fallback_language or preferred_language,
                confirm_rights=confirm_audio_rights,
            )

        workspace = self._build_and_save_workspace(
            video_id=video_info["video_id"],
            video_info=video_info,
            transcript_result=transcript_result,
        )

        return {
            "message": "Video processed successfully!",
            "video": workspace.video_info,
            "already_processed": False,
            "suggested_questions": workspace.suggested_questions,
            "transcript_stats": workspace.transcript_stats,
            "category_info": workspace.category_info,
            "embedding_model": workspace.embedding_model,
            "needs_reindex": False,
        }

    def process_uploaded_audio(
        self,
        *,
        file_bytes: bytes,
        filename: str,
        title: str | None = None,
        language: str | None = None,
        video_url: str | None = None,
    ) -> dict:
        """Transcribe a user-provided audio/video file locally via Whisper and create an isolated workspace."""
        max_bytes = settings.MAX_AUDIO_FILE_MB * 1024 * 1024
        if not file_bytes:
            raise AudioTranscriptionError("Uploaded audio file is empty.", status_code=400)
        if len(file_bytes) > max_bytes:
            raise AudioTranscriptionError(
                f"Uploaded file exceeds the {settings.MAX_AUDIO_FILE_MB} MB limit.",
                status_code=413,
            )

        suffix = Path(filename or "audio.mp3").suffix.lower()
        allowed_exts = {".mp3", ".wav", ".m4a", ".mp4", ".webm", ".ogg", ".flac", ".aac"}
        if suffix not in allowed_exts:
            raise AudioTranscriptionError(
                f"Unsupported audio format '{suffix}'. Supported: {', '.join(sorted(allowed_exts))}.",
                status_code=400,
            )

        video_info: dict
        if video_url and video_url.strip():
            video_info = YouTubeService.get_video_info(video_url.strip())
            target_id = video_info["video_id"]
        else:
            digest = hashlib.sha1(file_bytes[:65536] + filename.encode("utf-8")).hexdigest()[:11]
            target_id = f"local_{digest}"
            video_info = {
                "video_id": target_id,
                "title": (title or Path(filename).stem or "Uploaded Audio").strip(),
                "channel": "Local Audio Upload",
                "duration": None,
                "thumbnail": None,
                "language": language,
                "url": None,
            }

        job_dir = settings.TEMP_AUDIO_DIR / f"upload_{uuid.uuid4().hex[:8]}"
        job_dir.mkdir(parents=True, exist_ok=True)
        temp_path = job_dir / f"input{suffix}"

        try:
            temp_path.write_bytes(file_bytes)
            transcript_result = AudioTranscriptionService.transcribe_audio_file(
                temp_path,
                language=language,
                source_label="uploaded_audio",
            )
            if video_info.get("duration") is None and transcript_result.segments:
                video_info["duration"] = int(transcript_result.segments[-1].end)
            workspace = self._build_and_save_workspace(
                video_id=target_id,
                video_info=video_info,
                transcript_result=transcript_result,
            )
        finally:
            shutil.rmtree(job_dir, ignore_errors=True)

        return {
            "message": "Audio transcribed and workspace created successfully!",
            "video": workspace.video_info,
            "already_processed": False,
            "suggested_questions": workspace.suggested_questions,
            "transcript_stats": workspace.transcript_stats,
            "category_info": workspace.category_info,
            "embedding_model": workspace.embedding_model,
            "needs_reindex": False,
        }

    def process_video(self, url: str) -> dict:
        """Backward-compatible wrapper returning `video_info` dict."""
        return self.process_video_detailed(url)["video"]

    def reindex_workspace(self, video_id: str) -> dict:
        """Safely rebuild a workspace's FAISS index using the active multilingual embedding model."""
        workspace = self._resolve_workspace(video_id)
        active_model = EmbeddingService.resolve_active_model_name()

        chunks = Chunker.create_chunks(
            workspace.transcript,
            max_words=settings.CHUNK_MAX_WORDS,
            overlap_segments=settings.CHUNK_OVERLAP_SEGMENTS,
        )
        embeddings = EmbeddingService.embed_texts(
            [c.text for c in chunks],
            model_name=active_model,
        )
        new_store = VectorStore(dimension=settings.EMBEDDING_DIMENSION)
        new_store.add(embeddings, chunks)

        workspace.vector_store = new_store
        workspace.embedding_model = active_model
        workspace.embedding_dimension = settings.EMBEDDING_DIMENSION
        workspace.transcript_stats["chunk_count"] = len(chunks)
        self.workspace_store.save_workspace(workspace)
        self._sync_active_attributes(workspace)

        return {
            "message": f"Re-indexed workspace '{video_id}' with {active_model}.",
            "video_id": video_id,
            "embedding_model": active_model,
            "chunk_count": len(chunks),
            "needs_reindex": False,
        }

    def ask_question_detailed(
        self,
        question: str,
        video_id: str | None = None,
        top_k: int = 5,
        history: list | None = None,
        answer_language: str = "original",
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        query_model = workspace.embedding_model or settings.LEGACY_ENGLISH_EMBEDDING_MODEL

        try:
            question_embedding = EmbeddingService.embed_text(
                question,
                model_name=query_model,
            )
        except AIServiceError as exc:
            raise IndexMigrationRequiredError(
                f"Workspace '{workspace.video_id}' requires re-indexing before querying ({exc.message})."
            ) from exc

        scored_chunks = workspace.vector_store.search_with_scores(
            question_embedding,
            k=top_k,
        )
        retrieved_chunks = [chunk for chunk, _score in scored_chunks]

        transcript_lang = workspace.transcript_stats.get("language_code")
        answer = LLMService.generate_rag_answer(
            question=question,
            retrieved_chunks=retrieved_chunks,
            video_title=workspace.video_info.get("title", ""),
            history=history,
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )

        sources = [
            SourceCitation(
                chunk_index=chunk.chunk_index,
                start=chunk.start,
                end=chunk.end,
                text_preview=(chunk.text[:220] + "...") if len(chunk.text) > 220 else chunk.text,
                score=score,
            )
            for chunk, score in scored_chunks
        ]

        timestamps = sorted({round(chunk.start, 1) for chunk in retrieved_chunks})

        return {
            "answer": answer,
            "video_id": workspace.video_id,
            "answer_language": answer_language,
            "sources": sources,
            "timestamps": timestamps,
        }

    def ask_question(self, question: str, top_k: int = 5) -> str:
        """Backward-compatible wrapper returning only the answer string."""
        return self.ask_question_detailed(question=question, top_k=top_k)["answer"]

    def update_category(self, video_id: str, category: str) -> dict:
        workspace = self._resolve_workspace(video_id)
        if category not in VIDEO_CATEGORY_LABELS:
            raise ValueError(f"Unsupported category: {category}")
        cat_info = {
            "category": category,
            "label": VIDEO_CATEGORY_LABELS[category],
            "confidence": 1.0,
            "reasoning": "Manually selected by user.",
            "source": "manual",
        }
        self.workspace_store.update_metadata(video_id, category_info=cat_info)
        return cat_info

    def get_or_generate_summary(
        self,
        video_id: str,
        *,
        answer_language: str = "original",
        force_regenerate: bool = False,
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        cached = workspace.summary
        if (
            not force_regenerate
            and cached is not None
            and cached.get("answer_language", "original") == answer_language
        ):
            return {"video_id": workspace.video_id, **cached}

        transcript_lang = workspace.transcript_stats.get("language_code")
        summary = LLMService.generate_summary(
            workspace.transcript,
            workspace.video_info.get("title", ""),
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )
        summary_payload = {**summary, "answer_language": answer_language}
        self.workspace_store.update_metadata(video_id, summary=summary_payload)
        return {"video_id": workspace.video_id, **summary_payload}

    def get_or_generate_context_insights(
        self,
        video_id: str,
        *,
        answer_language: str = "original",
        force_regenerate: bool = False,
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        if not workspace.category_info:
            cat_info = LLMService.classify_video(workspace.transcript, workspace.video_info)
            workspace = self.workspace_store.update_metadata(video_id, category_info=cat_info)

        category = workspace.category_info.get("category", "educational")
        label = VIDEO_CATEGORY_LABELS.get(category, "Educational / Academic")
        cache_key = f"{category}:{answer_language}"

        if not force_regenerate and cache_key in workspace.context_insights:
            return {
                "video_id": workspace.video_id,
                "category": category,
                "category_label": label,
                "answer_language": answer_language,
                "data": workspace.context_insights[cache_key],
            }

        transcript_lang = workspace.transcript_stats.get("language_code")
        data = LLMService.generate_context_insights(
            category=category,
            transcript_segments=workspace.transcript,
            video_title=workspace.video_info.get("title", ""),
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )
        self.workspace_store.update_metadata(
            video_id,
            context_insights_entry=(cache_key, data),
        )
        return {
            "video_id": workspace.video_id,
            "category": category,
            "category_label": label,
            "answer_language": answer_language,
            "data": data,
        }

    def generate_quiz(
        self,
        video_id: str,
        num_questions: int = 5,
        answer_language: str = "original",
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        transcript_lang = workspace.transcript_stats.get("language_code")
        questions = LLMService.generate_quiz(
            workspace.transcript,
            workspace.video_info.get("title", ""),
            num_questions=num_questions,
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )
        return {
            "video_id": workspace.video_id,
            "questions": questions,
            "answer_language": answer_language,
        }

    def generate_flashcards(
        self,
        video_id: str,
        num_cards: int = 8,
        answer_language: str = "original",
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        transcript_lang = workspace.transcript_stats.get("language_code")
        flashcards = LLMService.generate_flashcards(
            workspace.transcript,
            workspace.video_info.get("title", ""),
            num_cards=num_cards,
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )
        return {
            "video_id": workspace.video_id,
            "flashcards": flashcards,
            "answer_language": answer_language,
        }

    def explain_simply(
        self,
        video_id: str,
        answer_text: str,
        question: str | None = None,
        answer_language: str = "original",
    ) -> dict:
        workspace = self._resolve_workspace(video_id)
        transcript_lang = workspace.transcript_stats.get("language_code")
        simplified = LLMService.simplify_explanation(
            answer_text=answer_text,
            video_title=workspace.video_info.get("title", ""),
            question=question,
            answer_language=answer_language,
            transcript_language=transcript_lang,
        )
        return {"video_id": workspace.video_id, "simplified_answer": simplified}

    def process_playlist(
        self,
        url: str,
        max_videos: int = 5,
        preferred_language: str | None = None,
    ) -> dict:
        playlist = YouTubeService.get_playlist_videos(url, max_videos=max_videos)
        results = []
        processed_count = 0

        for entry in playlist["videos"]:
            try:
                res = self.process_video_detailed(
                    entry["url"],
                    preferred_language=preferred_language,
                )
                processed_count += 1
                results.append(
                    {
                        "video_id": entry["video_id"],
                        "title": res["video"].get("title") or entry.get("title"),
                        "status": "cached" if res["already_processed"] else "processed",
                        "detail": res["message"],
                        "video": res["video"],
                    }
                )
            except Exception as exc:
                results.append(
                    {
                        "video_id": entry["video_id"],
                        "title": entry.get("title"),
                        "status": "failed",
                        "detail": str(exc),
                        "video": None,
                    }
                )

        return {
            "message": f"Processed {processed_count} of {len(playlist['videos'])} playlist videos.",
            "playlist_title": playlist.get("title"),
            "total_found": len(playlist["videos"]),
            "processed_count": processed_count,
            "results": results,
        }

    def list_workspaces(self) -> list[dict]:
        active_model = EmbeddingService.resolve_active_model_name()
        return self.workspace_store.list_workspaces(active_embedding_model=active_model)

    def get_workspace_details(self, video_id: str) -> dict:
        workspace = self._resolve_workspace(video_id)
        active_model = EmbeddingService.resolve_active_model_name()
        self._sync_active_attributes(workspace)
        return {
            "video": workspace.video_info,
            "transcript_stats": workspace.transcript_stats,
            "processed_at": workspace.processed_at,
            "suggested_questions": workspace.suggested_questions,
            "category_info": workspace.category_info,
            "embedding_model": workspace.embedding_model,
            "needs_reindex": workspace.embedding_model != active_model,
            "summary": workspace.summary,
            "context_insights": workspace.context_insights,
            "transcript": [seg.model_dump() for seg in workspace.transcript],
        }

    def delete_workspace(self, video_id: str) -> bool:
        if self.active_video_id == video_id:
            self.active_video_id = None
        deleted = self.workspace_store.delete_workspace(video_id)
        if not deleted:
            raise WorkspaceNotFoundError(f"Video workspace '{video_id}' does not exist.")
        return True
