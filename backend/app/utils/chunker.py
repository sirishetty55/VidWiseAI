from app.schemas.transcript import TranscriptChunk


class Chunker:
    @staticmethod
    def create_chunks(
        transcript,
        max_words=200,
    ):
        """
        Merge transcript segments into larger chunks.
        """

        chunks = []

        current_chunk = []
        current_word_count = 0

        chunk_start = None

        for segment in transcript:

            words = segment.text.split()

            if chunk_start is None:
                chunk_start = segment.start

            current_chunk.append(segment)
            current_word_count += len(words)

            if current_word_count >= max_words:

                chunks.append(
                    TranscriptChunk(
                        start=chunk_start,
                        end=segment.end,
                        text=" ".join(
                            s.text.strip()
                            for s in current_chunk
                        ),
                    )
                )

                current_chunk = []
                current_word_count = 0
                chunk_start = None

        if current_chunk:

            chunks.append(
                TranscriptChunk(
                    start=chunk_start,
                    end=current_chunk[-1].end,
                    text=" ".join(
                        s.text.strip()
                        for s in current_chunk
                    ),
                )
            )

        return chunks