from app.ai.embedding_service import EmbeddingService


text = "We're no strangers to love"

embedding = EmbeddingService.embed_text(text)

print(f"Embedding Dimension : {len(embedding)}")
print()
print("First 10 Values:")
print(embedding[:10])