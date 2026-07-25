from app.services.video_pipeline import VideoPipeline


VIDEO_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"


def main():
    pipeline = VideoPipeline()

    pipeline.process_video(VIDEO_URL)

    print("\n" + "=" * 60)
    print("Ask a Question")
    print("=" * 60)

    question = input("Question: ")

    answer = pipeline.ask_question(question)

    print("\n" + "=" * 60)
    print("AI Answer")
    print("=" * 60)
    print(answer)


if __name__ == "__main__":
    main()