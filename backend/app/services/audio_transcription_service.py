import shutil
import threading
import uuid
from pathlib import Path

import numpy as np
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError

from app.core.config import logger, settings
from app.core.exceptions import AudioTranscriptionError
from app.schemas.transcript import TranscriptSegment
from app.services.transcript_service import TranscriptResult
from app.utils.transcript_cleaner import TranscriptCleaner
from app.utils.youtube_url import canonical_watch_url

# Common ISO 639-1 language display names for Whisper language codes
LANGUAGE_DISPLAY_NAMES: dict[str, str] = {
    "en": "English",
    "hi": "Hindi",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "pt": "Portuguese",
    "ja": "Japanese",
    "ko": "Korean",
    "zh": "Chinese",
    "ar": "Arabic",
    "ru": "Russian",
    "it": "Italian",
    "nl": "Dutch",
    "tr": "Turkish",
    "pl": "Polish",
    "uk": "Ukrainian",
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "bn": "Bengali",
    "mr": "Marathi",
    "ur": "Urdu",
}


class AudioTranscriptionService:
    """
    Optional local Whisper transcription fallback using `faster-whisper`.

    Terms & Compliance Guardrails:
    - Never runs automatically without explicit user opt-in (`confirm_rights=True`)
      when extracting audio from YouTube, or via user-uploaded authorized audio files.
    - Enforces maximum video duration and audio file size limits to protect CPU/RAM.
    - Always deletes temporary extracted audio files immediately after transcription.
    """

    _models: dict[str, object] = {}
    _lock = threading.Lock()

    @classmethod
    def is_available(cls) -> bool:
        try:
            import faster_whisper  # noqa: F401
            return True
        except ImportError:
            return False

    @classmethod
    def get_whisper_model(cls, model_size: str | None = None):
        size = model_size or settings.WHISPER_MODEL_SIZE
        if size not in cls._models:
            with cls._lock:
                if size not in cls._models:
                    try:
                        from faster_whisper import WhisperModel
                    except ImportError as exc:
                        raise AudioTranscriptionError(
                            "faster-whisper is not installed on the backend. Run `pip install faster-whisper` to enable audio transcription.",
                            status_code=501,
                        ) from exc

                    try:
                        cls._models[size] = WhisperModel(
                            size,
                            device=settings.WHISPER_DEVICE,
                            compute_type=settings.WHISPER_COMPUTE_TYPE,
                            local_files_only=True,
                        )
                        logger.info("Loaded Whisper model '%s' from local cache.", size)
                    except Exception:
                        try:
                            cls._models[size] = WhisperModel(
                                size,
                                device=settings.WHISPER_DEVICE,
                                compute_type=settings.WHISPER_COMPUTE_TYPE,
                            )
                            logger.info("Downloaded and loaded Whisper model '%s'.", size)
                        except Exception as exc:
                            logger.error("Failed to initialize Whisper model '%s': %s", size, exc)
                            raise AudioTranscriptionError(
                                f"Could not load Whisper model '{size}'. Verify model cache or network connectivity.",
                                status_code=503,
                            ) from exc
        return cls._models[size]

    @staticmethod
    def _decode_audio_16k_mono(audio_path: Path) -> np.ndarray:
        """
        Decode an audio/video file to 16kHz mono float32 samples using PyAV directly,
        avoiding faster-whisper's internal `av.open(..., metadata_errors=...)` call
        which is incompatible with PyAV 19+.
        """
        import av

        resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
        chunks: list[np.ndarray] = []
        with av.open(str(audio_path)) as container:
            if not container.streams.audio:
                raise AudioTranscriptionError("No audio stream found in the provided file.")
            for frame in container.decode(audio=0):
                for rframe in resampler.resample(frame):
                    chunks.append(rframe.to_ndarray().reshape(-1))
            for rframe in resampler.resample(None):
                chunks.append(rframe.to_ndarray().reshape(-1))

        if not chunks:
            raise AudioTranscriptionError("Audio stream decoded zero audio samples.")
        return np.concatenate(chunks).astype(np.float32) / 32768.0

    @classmethod
    def transcribe_audio_file(
        cls,
        audio_path: Path,
        *,
        language: str | None = None,
        source_label: str = "whisper_audio",
        model_size: str | None = None,
    ) -> TranscriptResult:
        """Transcribe a local audio/video file using faster-whisper, preserving timestamps."""
        if not audio_path.exists():
            raise AudioTranscriptionError("Audio file could not be found for transcription.")

        size_mb = audio_path.stat().st_size / (1024 * 1024)
        if size_mb > settings.MAX_AUDIO_FILE_MB:
            raise AudioTranscriptionError(
                f"Audio file ({size_mb:.1f} MB) exceeds the {settings.MAX_AUDIO_FILE_MB} MB processing limit.",
                status_code=413,
            )

        model = cls.get_whisper_model(model_size=model_size)
        explicit_lang = language.strip().lower().split("-")[0] if language else None

        try:
            audio_samples = cls._decode_audio_16k_mono(audio_path)
            sample_duration = len(audio_samples) / 16000.0
            if sample_duration > settings.MAX_AUDIO_DURATION_SECONDS:
                raise AudioTranscriptionError(
                    f"Audio duration ({int(sample_duration)}s) exceeds the {settings.MAX_AUDIO_DURATION_SECONDS}s limit for CPU transcription.",
                    status_code=413,
                )

            segments_iter, info = model.transcribe(
                audio_samples,
                language=explicit_lang or None,
                vad_filter=True,
                beam_size=5,
            )

            duration = float(getattr(info, "duration", 0.0) or sample_duration or 0.0)
            if duration > settings.MAX_AUDIO_DURATION_SECONDS:
                raise AudioTranscriptionError(
                    f"Audio duration ({int(duration)}s) exceeds the {settings.MAX_AUDIO_DURATION_SECONDS}s limit for CPU transcription.",
                    status_code=413,
                )

            segments: list[TranscriptSegment] = []
            for seg in segments_iter:
                cleaned = TranscriptCleaner.clean(seg.text)
                if not cleaned:
                    continue
                start = float(seg.start)
                end = float(seg.end)
                segments.append(
                    TranscriptSegment(
                        text=cleaned,
                        start=start,
                        end=end,
                        duration=max(0.0, end - start),
                    )
                )
        except AudioTranscriptionError:
            raise
        except ValueError as exc:
            raise AudioTranscriptionError(
                f"Unsupported audio language or format: {exc}",
                status_code=400,
            ) from exc
        except Exception as exc:
            logger.error("Whisper transcription error: %s", exc)
            raise AudioTranscriptionError(
                f"Audio transcription failed: {exc}",
                status_code=500,
            ) from exc

        if not segments:
            raise AudioTranscriptionError(
                "Whisper processed the audio but detected no intelligible speech."
            )

        detected_code = getattr(info, "language", None) or explicit_lang or "unknown"
        lang_name = LANGUAGE_DISPLAY_NAMES.get(detected_code, detected_code.upper())

        return TranscriptResult(
            segments=segments,
            language_code=detected_code,
            language_name=f"{lang_name} (AI Transcribed)",
            is_generated=True,
            transcript_source=source_label,
            available_tracks=[],
        )

    @classmethod
    def transcribe_youtube_fallback(
        cls,
        video_id: str,
        *,
        duration_seconds: float | None = None,
        language: str | None = None,
        confirm_rights: bool = False,
    ) -> TranscriptResult:
        """
        Opt-in Whisper transcription fallback when YouTube captions are unavailable.
        Requires explicit rights confirmation and enforces duration/resource caps.
        Temporary audio is always removed after transcription.
        """
        if not settings.ALLOW_YOUTUBE_AUDIO_FALLBACK:
            raise AudioTranscriptionError(
                "YouTube audio extraction fallback is disabled by server configuration. You may upload an authorized audio file instead.",
                status_code=403,
            )

        if not confirm_rights:
            raise AudioTranscriptionError(
                "Audio transcription fallback requires confirming you have permission/rights to transcribe this video (e.g., your own video or Creative Commons content), in compliance with YouTube Terms of Service.",
                status_code=400,
            )

        if (
            duration_seconds is not None
            and duration_seconds > settings.MAX_AUDIO_DURATION_SECONDS
        ):
            raise AudioTranscriptionError(
                f"Video duration ({int(duration_seconds)}s) exceeds the {settings.MAX_AUDIO_DURATION_SECONDS}s limit for local audio transcription.",
                status_code=413,
            )

        job_dir = settings.TEMP_AUDIO_DIR / f"{video_id}_{uuid.uuid4().hex[:8]}"
        job_dir.mkdir(parents=True, exist_ok=True)
        out_template = str(job_dir / "audio.%(ext)s")

        ydl_opts = {
            "format": "bestaudio[filesize<100M]/bestaudio/best",
            "outtmpl": out_template,
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "max_filesize": settings.MAX_AUDIO_FILE_MB * 1024 * 1024,
        }

        try:
            with YoutubeDL(ydl_opts) as ydl:
                ydl.extract_info(canonical_watch_url(video_id), download=True)

            downloaded = [p for p in job_dir.iterdir() if p.is_file()]
            if not downloaded:
                raise AudioTranscriptionError(
                    "Audio stream could not be retrieved for this video."
                )

            return cls.transcribe_audio_file(
                downloaded[0],
                language=language,
                source_label="whisper_audio",
            )
        except AudioTranscriptionError:
            raise
        except DownloadError as exc:
            logger.warning("Audio fallback download failed for %s: %s", video_id, exc)
            raise AudioTranscriptionError(
                "Audio stream is unavailable, restricted, or exceeds size limits for fallback transcription."
            ) from exc
        finally:
            shutil.rmtree(job_dir, ignore_errors=True)
