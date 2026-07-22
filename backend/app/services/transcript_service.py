from youtube_transcript_api import YouTubeTranscriptApi

from app.schemas.transcript import TranscriptSegment
from app.utils.transcript_cleaner import TranscriptCleaner


class TranscriptService:
    @staticmethod
    def get_transcript(video_id: str):
        """
        Fetch and clean transcript.
        """

        api = YouTubeTranscriptApi()

        transcript = api.fetch(video_id)

        segments = []

        for snippet in transcript:

            cleaned_text = TranscriptCleaner.clean(
                snippet.text
            )

            if not cleaned_text:
                continue

            segments.append(
                TranscriptSegment(
                    text=cleaned_text,
                    start=snippet.start,
                    end=snippet.start + snippet.duration,
                    duration=snippet.duration,
                )
            )

        return segments