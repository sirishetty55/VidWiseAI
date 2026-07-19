from youtube_transcript_api import YouTubeTranscriptApi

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

            # Skip empty transcript lines
            if not cleaned_text:
                continue

            segments.append(
                {
                    "text": cleaned_text,
                    "start": snippet.start,
                    "end": snippet.start + snippet.duration,
                    "duration": snippet.duration,
                }
            )

        return segments