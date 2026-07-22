from sentence_transformers import SentenceTransformer
from app.services.vector_store import VectorStore

# Load embedding model
model = SentenceTransformer("BAAI/bge-small-en-v1.5")

# Sample transcript chunks
chunks = [
    "Python is a programming language.",
    "Machine learning helps computers learn from data.",
    "FastAPI is a modern Python web framework.",
    "FAISS is used for vector similarity search.",
    "Embeddings convert text into numerical vectors."
]

# Generate embeddings
embeddings = model.encode(chunks)

# Create vector store
store = VectorStore()

# Store embeddings
store.add(embeddings, chunks)

# User question
question = "What is FAISS?"

# Convert question to embedding
query_embedding = model.encode(question)

# Search
results = store.search(query_embedding, k=3)

print("\nTop Matches:\n")

for i, result in enumerate(results, start=1):
    print(f"{i}. {result}")