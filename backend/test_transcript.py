from app.services.transcript_service import TranscriptService

video_id = "dQw4w9WgXcQ"

transcript = TranscriptService.get_transcript(video_id)

print(transcript[:5])