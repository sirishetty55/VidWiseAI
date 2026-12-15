import json
import re
from dataclasses import dataclass, field

from google import genai
from google.genai import types
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    CouldNotRetrieveTranscript,
    NoTranscriptFound,
    RequestBlocked,
    TranscriptsDisabled,
    VideoUnavailable,
)

from app.core.config import logger, settings
from app.core.exceptions import TranscriptUnavailableError, VideoUnavailableError
from app.schemas.transcript import TranscriptSegment
from app.schemas.video import CaptionTrackInfo
from app.utils.transcript_cleaner import TranscriptCleaner
from app.utils.youtube_url import canonical_watch_url

PREFERRED_ENGLISH_CODES = ["en", "en-US", "en-GB", "en-AU", "en-CA", "en-IN"]


@dataclass
class TranscriptResult:
    segments: list[TranscriptSegment]
    language_code: str
    language_name: str
    is_generated: bool
    transcript_source: str = "youtube_manual"
    available_tracks: list[CaptionTrackInfo] = field(default_factory=list)


class TranscriptService:
    @staticmethod
    def _extract_available_tracks(transcript_list) -> list[CaptionTrackInfo]:
        tracks: list[CaptionTrackInfo] = []
        for t in transcript_list:
            tracks.append(
                CaptionTrackInfo(
                    language_code=t.language_code,
                    language_name=t.language,
                    is_generated=bool(t.is_generated),
                    is_translatable=bool(getattr(t, "is_translatable", False)),
                )
            )
        return tracks

    @staticmethod
    def _select_transcript(
        transcript_list,
        preferred_language: str | None = None,
    ):
        """
        Select the best transcript track:
        1. If `preferred_language` is provided, match exact code (manual before auto),
           then base language prefix (e.g. 'es' -> 'es-419' or 'en' -> 'en-GB').
        2. Otherwise, prefer manual English -> auto-generated English ->
           first manual transcript in any language -> first auto-generated transcript.
        """
        available = list(transcript_list)
        if not available:
            return None

        manual = [t for t in available if not t.is_generated]
        generated = [t for t in available if t.is_generated]

        if preferred_language:
            pref = preferred_language.strip().lower()
            pref_base = pref.split("-")[0]

            # Exact language_code match (manual first, then generated)
            for pool in (manual, generated):
                for t in pool:
                    if t.language_code.lower() == pref:
                        return t

            # Base prefix match (e.g. 'en' matches 'en-GB', 'es' matches 'es-419')
            for pool in (manual, generated):
                for t in pool:
                    code_lower = t.language_code.lower()
                    if code_lower == pref_base or code_lower.startswith(f"{pref_base}-"):
                        return t

        # Default priority: manual English -> auto English -> manual any -> auto any
        for pool in (manual, generated):
            by_code = {t.language_code: t for t in pool}
            for code in PREFERRED_ENGLISH_CODES:
                if code in by_code:
                    return by_code[code]
            for t in pool:
                if t.language_code.lower().startswith("en"):
                    return t

        if manual:
            return manual[0]
        return generated[0]

    @classmethod
    def list_available_tracks(cls, video_id: str) -> list[CaptionTrackInfo]:
        """List all manual and auto-generated caption tracks available for a video."""
        api = YouTubeTranscriptApi()
        try:
            transcript_list = api.list(video_id)
        except Exception as exc:
            logger.warning("Could not list caption tracks for %s: %s", video_id, exc)
            return []
        return cls._extract_available_tracks(transcript_list)

    @classmethod
    def _parse_gemini_segments(cls, raw_text: str) -> dict:
        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
            cleaned = re.sub(r"\s*```$", "", cleaned)
        try:
            data = json.loads(cleaned)
            if isinstance(data, dict):
                return data
        except json.JSONDecodeError:
            pass

        # Attempt salvaging partial JSON if a long video hit output token limits
        last_obj = cleaned.rfind("}")
        while last_obj > 0:
            candidate = cleaned[: last_obj + 1]
            if not candidate.rstrip().endswith("]}"):
                candidate = candidate.rstrip().rstrip(",") + "]}"
            try:
                data = json.loads(candidate)
                if isinstance(data, dict) and data.get("segments"):
                    return data
            except json.JSONDecodeError:
                pass
            last_obj = cleaned.rfind("}", 0, last_obj)

        raise TranscriptUnavailableError(
            "AI video transcription returned an unreadable format. Please try again."
        )

    @classmethod
    def _transcribe_with_gemini_uri(
        cls,
        video_id: str,
        preferred_language: str | None = None,
    ) -> TranscriptResult:
        """
        Cloud-resilient YouTube transcription using Gemini's native YouTube URI support.
        Used automatically when YouTube blocks caption scraping from datacenter/serverless IPs.
        """
        if not settings.GEMINI_API_KEY:
            raise TranscriptUnavailableError(
                "YouTube temporarily blocked caption retrieval and GEMINI_API_KEY is not configured."
            )

        client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=settings.GEMINI_VIDEO_TIMEOUT_MS),
        )
        lang_hint = (
            f"If dialogue is in '{preferred_language}' or captions/speech exist in '{preferred_language}', transcribe in that language; otherwise transcribe in the primary spoken language."
            if preferred_language
            else "Transcribe in the primary spoken language of the video."
        )
        prompt = (
            "Transcribe all spoken dialogue/narration in this YouTube video into accurate timestamped segments. "
            f"{lang_hint} "
            "Group continuous speech into logical 10 to 25 second segments with accurate numeric `start` and `end` times in seconds. "
            "Do NOT summarize; capture the actual spoken content accurately. "
            'Return ONLY valid JSON: {"language_code": "en", "language_name": "English", '
            '"segments": [{"start": 0.0, "end": 12.0, "text": "..."}]}.'
        )

        candidates = [settings.GEMINI_MODEL]
        for fb in settings.get_gemini_fallback_models():
            if fb not in candidates:
                candidates.append(fb)

        video_part = types.Part.from_uri(
            file_uri=canonical_watch_url(video_id),
            mime_type="video/mp4",
        )
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            max_output_tokens=8192,
        )

        last_exc: Exception | None = None
        raw_text: str | None = None
        for model_name in candidates:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=[video_part, prompt],
                    config=config,
                )
                text = getattr(response, "text", None)
                if text and text.strip():
                    raw_text = text.strip()
                    logger.info(
                        "Gemini YouTube URI transcription succeeded for %s using %s",
                        video_id,
                        model_name,
                    )
                    break
            except Exception as exc:
                last_exc = exc
                logger.warning(
                    "Gemini video transcription fallback '%s' failed for %s: %s",
                    model_name,
                    video_id,
                    str(exc)[:180],
                )

        if not raw_text:
            raise TranscriptUnavailableError(
                f"YouTube blocked caption retrieval and AI video transcription could not complete ({last_exc})."
            )

        data = cls._parse_gemini_segments(raw_text)
        raw_segments = data.get("segments") or []
        segments: list[TranscriptSegment] = []
        for item in raw_segments:
            if not isinstance(item, dict):
                continue
            cleaned = TranscriptCleaner.clean(str(item.get("text") or ""))
            if not cleaned:
                continue
            try:
                start = max(0.0, float(item.get("start", 0.0)))
            except (TypeError, ValueError):
                start = 0.0
            try:
                end = max(start, float(item.get("end", start + 10.0)))
            except (TypeError, ValueError):
                end = start + 10.0
            segments.append(
                TranscriptSegment(
                    text=cleaned,
                    start=start,
                    end=end,
                    duration=max(0.0, end - start),
                )
            )

        if not segments:
            raise TranscriptUnavailableError(
                "No spoken dialogue could be transcribed from this video."
            )

        lang_code = str(data.get("language_code") or preferred_language or "en").strip() or "en"
        lang_name = str(data.get("language_name") or lang_code.upper()).strip()
        if "ai" not in lang_name.lower():
            lang_name = f"{lang_name} (AI Video Transcript)"

        return TranscriptResult(
            segments=segments,
            language_code=lang_code,
            language_name=lang_name,
            is_generated=True,
            transcript_source="gemini_video",
            available_tracks=[],
        )

    @classmethod
    def get_transcript_with_meta(
        cls,
        video_id: str,
        preferred_language: str | None = None,
    ) -> TranscriptResult:
        """Fetch and clean transcript segments along with language and track metadata."""
        api = YouTubeTranscriptApi()

        try:
            transcript_list = api.list(video_id)
        except VideoUnavailable as exc:
            raise VideoUnavailableError(
                "This YouTube video is unavailable or cannot be accessed."
            ) from exc
        except TranscriptsDisabled as exc:
            raise TranscriptUnavailableError(
                "Subtitles/transcripts are disabled for this video."
            ) from exc
        except NoTranscriptFound as exc:
            raise TranscriptUnavailableError(
                "No transcripts were found for this video."
            ) from exc
        except (RequestBlocked, CouldNotRetrieveTranscript) as exc:
            if settings.ENABLE_GEMINI_VIDEO_FALLBACK and settings.GEMINI_API_KEY:
                logger.warning(
                    "YouTube blocked transcript listing for %s (%s); falling back to Gemini native YouTube transcription.",
                    video_id,
                    type(exc).__name__,
                )
                return cls._transcribe_with_gemini_uri(
                    video_id, preferred_language=preferred_language
                )
            raise TranscriptUnavailableError(
                "YouTube temporarily blocked transcript retrieval for this request. Please try again shortly."
            ) from exc
        except Exception as exc:
            logger.error("Transcript list error for %s: %s", video_id, exc)
            if settings.ENABLE_GEMINI_VIDEO_FALLBACK and settings.GEMINI_API_KEY:
                logger.warning(
                    "Trying Gemini native YouTube transcription for %s after transcript error.",
                    video_id,
                )
                return cls._transcribe_with_gemini_uri(
                    video_id, preferred_language=preferred_language
                )
            raise TranscriptUnavailableError(
                "Unable to fetch transcript for this video. Verify network access and that captions exist."
            ) from exc

        available_tracks = cls._extract_available_tracks(transcript_list)
        selected = cls._select_transcript(
            transcript_list,
            preferred_language=preferred_language,
        )
        if selected is None:
            raise TranscriptUnavailableError(
                "No usable captions or transcripts were found for this video."
            )

        try:
            fetched = selected.fetch()
        except Exception as exc:
            logger.error(
                "Transcript fetch error for %s (%s): %s",
                video_id,
                selected.language_code,
                exc,
            )
            if settings.ENABLE_GEMINI_VIDEO_FALLBACK and settings.GEMINI_API_KEY:
                logger.warning(
                    "Falling back to Gemini native YouTube transcription for %s after caption fetch failure.",
                    video_id,
                )
                return cls._transcribe_with_gemini_uri(
                    video_id, preferred_language=preferred_language
                )
            raise TranscriptUnavailableError(
                "Captions were listed for this video, but fetching the transcript content failed."
            ) from exc

        segments: list[TranscriptSegment] = []
        for snippet in fetched:
            cleaned_text = TranscriptCleaner.clean(snippet.text)
            if not cleaned_text:
                continue

            start = float(snippet.start)
            duration = float(snippet.duration)
            segments.append(
                TranscriptSegment(
                    text=cleaned_text,
                    start=start,
                    end=start + duration,
                    duration=duration,
                )
            )

        if not segments:
            raise TranscriptUnavailableError(
                "The video's transcript contained no readable spoken text after cleaning."
            )

        is_gen = bool(selected.is_generated)
        return TranscriptResult(
            segments=segments,
            language_code=selected.language_code,
            language_name=selected.language,
            is_generated=is_gen,
            transcript_source="youtube_auto" if is_gen else "youtube_manual",
            available_tracks=available_tracks,
        )

    @classmethod
    def get_transcript(
        cls,
        video_id: str,
        preferred_language: str | None = None,
    ) -> list[TranscriptSegment]:
        """Backward-compatible helper returning cleaned TranscriptSegment items."""
        return cls.get_transcript_with_meta(
            video_id,
            preferred_language=preferred_language,
        ).segments
