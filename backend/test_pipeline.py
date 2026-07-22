from app.services.video_pipeline import VideoPipeline

pipeline = VideoPipeline()

url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

pipeline.process_video(url)

print()

results = pipeline.ask_question(
    "What is the song about?"
)

print("=" * 60)

print("Top Results")

print("=" * 60)

for i, chunk in enumerate(results, start=1):

    print()

    print(f"Result {i}")

    print(f"Start : {chunk.start}")

    print(f"End   : {chunk.end}")

    print()

    print(chunk.text)