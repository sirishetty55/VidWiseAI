FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for audio/video processing & FAISS
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.docker.txt .
RUN pip install --no-cache-dir -r requirements.docker.txt

# Pre-cache the multilingual embedding model in the image so cold starts are fast
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2')"

COPY app ./app

# Create writable data directory (compatible with Hugging Face Spaces non-root uid 1000 & Render)
RUN mkdir -p /app/data/videos /app/data/tmp_audio && chmod -R 777 /app/data

ENV PORT=7860
ENV VIDWISE_DATA_DIR=/app/data
EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
