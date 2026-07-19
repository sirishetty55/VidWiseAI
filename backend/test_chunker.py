from app.services.transcript_service import TranscriptService
from app.utils.chunker import Chunker

video_id = "dQw4w9WgXcQ"

transcript = TranscriptService.get_transcript(video_id)

chunks = Chunker.create_chunks(
    transcript,
    max_words=50,
)

print(f"Total Chunks: {len(chunks)}\n")

for chunk in chunks:

    print("=" * 60)

    print(f"Start : {chunk['start']}")
    print(f"End   : {chunk['end']}")

    print()

    print(chunk["text"])

    print()