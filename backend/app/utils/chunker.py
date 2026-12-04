from app.schemas.transcript import TranscriptChunk


class Chunker:
    @staticmethod
    def create_chunks(
        transcript,
        max_words: int = 200,
        overlap_segments: int = 0,
    ) -> list[TranscriptChunk]:
        """Merge transcript segments into timestamped chunks with optional segment overlap."""
        if not transcript:
            return []

        chunks: list[TranscriptChunk] = []
        current_chunk = []
        current_word_count = 0
        chunk_index = 0

        i = 0
        while i < len(transcript):
            segment = transcript[i]
            words = segment.text.split()

            current_chunk.append(segment)
            current_word_count += len(words)

            if current_word_count >= max_words:
                chunks.append(
                    TranscriptChunk(
                        start=current_chunk[0].start,
                        end=current_chunk[-1].end,
                        text=" ".join(s.text.strip() for s in current_chunk),
                        chunk_index=chunk_index,
                    )
                )
                chunk_index += 1

                if overlap_segments > 0 and len(current_chunk) > overlap_segments:
                    overlap = current_chunk[-overlap_segments:]
                    current_chunk = list(overlap)
                    current_word_count = sum(len(s.text.split()) for s in current_chunk)
                else:
                    current_chunk = []
                    current_word_count = 0

            i += 1

        if current_chunk:
            chunks.append(
                TranscriptChunk(
                    start=current_chunk[0].start,
                    end=current_chunk[-1].end,
                    text=" ".join(s.text.strip() for s in current_chunk),
                    chunk_index=chunk_index,
                )
            )

        return chunks
