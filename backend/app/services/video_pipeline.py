from app.services.youtube_service import YouTubeService
from app.services.transcript_service import TranscriptService
from app.utils.chunker import Chunker
from app.ai.embedding_service import EmbeddingService
from app.ai.llm_service import LLMService
from app.services.vector_store import VectorStore


class VideoPipeline:
    """
    End-to-end pipeline for processing a YouTube video.
    """

    def __init__(self):
        self.vector_store = VectorStore()

        self.video_info = None
        self.transcript = []
        self.chunks = []

    def process_video(self, url: str):
        """
        Process a YouTube video from start to finish.
        """

        print("Fetching metadata...")
        self.video_info = YouTubeService.get_video_info(url)

        print("Fetching transcript...")
        self.transcript = TranscriptService.get_transcript(
            self.video_info["video_id"]
        )

        print("Creating chunks...")
        self.chunks = Chunker.create_chunks(
            self.transcript
        )

        print("Generating embeddings...")

        texts = [
            chunk.text
            for chunk in self.chunks
        ]

        embeddings = EmbeddingService.embed_texts(
            texts
        )

        print("Building vector store...")

        self.vector_store.add(
            embeddings,
            self.chunks
        )

        print()
        print("Video processed successfully!")

        return self.video_info

    def ask_question(
        self,
        question: str,
        top_k: int = 5,
    ):
        """
        Answer a question using Retrieval-Augmented Generation (RAG).
        """

        print("Generating question embedding...")

        question_embedding = EmbeddingService.embed_text(
            question
        )

        print("Searching relevant transcript chunks...")

        retrieved_chunks = self.vector_store.search(
            question_embedding,
            k=top_k,
        )

        print("Preparing context for Gemini...")

        context = "\n\n".join(
            chunk.text
            for chunk in retrieved_chunks
        )

        print("Generating AI answer...")

        answer = LLMService.generate_answer(
            question=question,
            context=context,
        )

        return answer