from dataclasses import dataclass, field

from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    CouldNotRetrieveTranscript,
    NoTranscriptFound,
    RequestBlocked,
    TranscriptsDisabled,
    VideoUnavailable,
)

from app.core.config import logger
from app.core.exceptions import TranscriptUnavailableError, VideoUnavailableError
from app.schemas.transcript import TranscriptSegment
from app.schemas.video import CaptionTrackInfo
from app.utils.transcript_cleaner import TranscriptCleaner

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
        except RequestBlocked as exc:
            raise TranscriptUnavailableError(
                "YouTube temporarily blocked transcript retrieval for this request. Please try again shortly."
            ) from exc
        except CouldNotRetrieveTranscript as exc:
            raise TranscriptUnavailableError(
                f"Could not retrieve transcript for this video: {exc}"
            ) from exc
        except Exception as exc:
            logger.error("Transcript list error for %s: %s", video_id, exc)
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
