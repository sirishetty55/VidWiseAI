# VidWiseAI — Multilingual, Context-Aware AI YouTube Research & Learning Platform

VidWiseAI is a full-stack **Retrieval-Augmented Generation (RAG)** web application that converts YouTube videos, playlists, and authorized local audio/video files into **isolated, searchable AI research and learning workspaces**. It combines multilingual caption retrieval, opt-in local `faster-whisper` transcription fallback, cross-lingual FAISS vector search, AI-assisted video category classification, and Google Gemini to deliver timestamp-cited answers, structured summaries, category-specific guides, optional quizzes/flashcards, and smart study notes.

---

## 1. Project Overview & Key Features

### Multilingual Transcription & Cross-Lingual RAG
- **All-Language YouTube Captions**: Inspects and retrieves manual or auto-generated YouTube captions across all supported languages (`GET /caption-tracks`), with `preferred_language` selection and inline caption-track switching.
- **Opt-In Whisper Fallback & Local Audio Upload**: When YouTube captions are unavailable, users can opt in to local `faster-whisper` transcription (requiring explicit rights confirmation and bounded by `MAX_AUDIO_DURATION_SECONDS` / `MAX_AUDIO_FILE_MB`) or upload authorized local audio/video files (`POST /videos/transcribe-audio`).
- **Clear Source Transparency**: Distinguishes `YouTube Captions (Manual)`, `YouTube Captions (Auto)`, `AI Transcript (Whisper Fallback)`, and `AI Transcript (Uploaded Audio)`.
- **Multilingual Semantic Retrieval (`384-dim`)**: Uses `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (50+ languages, cross-lingual retrieval) while maintaining backward compatibility and one-click re-indexing (`POST /videos/{video_id}/reindex`) for legacy `BAAI/bge-small-en-v1.5` workspaces.
- **Answer-Language Control**: Supports answering in **Original Video Language**, **English**, **Match Question Language**, or a chosen target language.

### Context-Aware Video Understanding & Optional Study Tools
Videos are classified (AI-assisted suggestion + manual override via `PATCH /videos/{video_id}/category`) into **8 categories**, generating tailored outputs rather than forcing identical quizzes on every video:
- **Educational / Academic**: Study guide, core concepts, timestamped definitions, summary, optional quiz & flashcards.
- **Programming / Technical Tutorial**: Technical concepts, tools/technologies, practical steps, transcript-supported code snippets only, optional interview questions, optional quiz & flashcards.
- **Cooking / Recipe**: Recipe title, ingredients with explicit quantities (**unstated quantities marked `"unspecified"`, never invented**), ordered preparation steps, cooking times/temperatures, equipment, and tips.
- **Travel / Vlog**: Places mentioned, activities, itinerary-style breakdown, recommendations, and timestamped highlights.
- **Fitness / Workout**: Exercises, stated sets/reps/durations (`"unspecified"` if omitted), equipment, and speaker-stated precautions.
- **Documentary / Informational**: Main subject, people/entities, timeline, key facts, and highlights.
- **Product Review**: Features discussed, speaker-stated pros/cons, comparisons, and purchase considerations.
- **Entertainment / General**: Overview, highlights, interesting moments, and topics discussed.

### Workspace & Study Experience
- **Privacy-Enhanced Embedded Player**: Uses `youtube-nocookie.com` embeds with clickable timestamp badges (`[01:06]`) that seek directly to the referenced moment.
- **Isolated Multi-Video Workspaces**: Each video maintains its own disk-backed FAISS index and metadata under `backend/data/videos/{video_id}/`, preventing cross-video retrieval leakage.
- **Smart Notes & Export**: Save AI answers or write custom Markdown notes per video, edit/copy/delete notes, and export summaries, guides, or notes as `.md` or `.txt`.

---

## 2. Application Screenshots

### Landing Dashboard & Multilingual Ingestion
![VidWiseAI Dashboard](docs/screenshots/01-dashboard.png)

### Video Workspace with Embedded Player, Category & Transcript Metadata
![VidWiseAI Video Workspace]
<img width="1901" height="913" alt="image" src="https://github.com/user-attachments/assets/76d66821-058d-461d-aa51-44b43526c581" />
(docs/screenshots/02-video-workspace.png)


### Grounded AI Chat with Timestamp Citations & Retrieved FAISS Sources
![VidWiseAI AI Chat](docs/screenshots/03-ai-chat.png)

### Learning Tools — AI Summary & Key Takeaways
![VidWiseAI Learning Tools](docs/screenshots/04-learning-tools.png)

### Saved Smart Notes with Markdown Formatting & Export
![VidWiseAI Saved Notes](docs/screenshots/05-saved-notes.png)

---

## 3. System Architecture & End-to-End RAG Flow

```mermaid
flowchart TB
    UI["Next.js 16 Frontend (React + TypeScript + Tailwind v4)"]
    API["FastAPI Backend (REST API + Pydantic Validation)"]
    UI <-->|"HTTP JSON / Multipart"| API
    UI <-->|"Chat History, Smart Notes, Settings"| LS["Browser localStorage"]

    subgraph Ingestion ["1. Video / Audio Ingestion Pipeline"]
        YT["YouTubeService (yt-dlp metadata & playlist entries)"]
        TS["TranscriptService (youtube-transcript-api)"]
        WH["AudioTranscriptionService (Opt-In faster-whisper + PyAV)"]
        CH["TranscriptCleaner + Timestamped Chunker (~200 words)"]
        EMB["EmbeddingService (paraphrase-multilingual-MiniLM-L12-v2)"]
        YT --> TS
        TS -->|"Captions unavailable & opt-in"| WH
        TS --> CH
        WH --> CH
        CH --> EMB
    end

    subgraph Storage ["2. Isolated Per-Video Persistence (backend/data/videos/{video_id}/)"]
        FAISS["index.faiss (FAISS IndexFlatL2)"]
        META["metadata.json + transcript.json + chunks.json"]
    end

    subgraph Retrieval ["3. Grounded RAG & Context-Aware Generation"]
        QEMB["Query Embedding (Workspace Model)"]
        SEARCH["Top-K Semantic Similarity Search"]
        LLM["LLMService (Google Gemini + Fallback Chain & Timeout)"]
        QEMB --> SEARCH
        SEARCH --> LLM
    end

    API --> Ingestion
    EMB --> Storage
    API --> Retrieval
    Storage <--> SEARCH
```

### Complete Flow: From YouTube URL to AI-Generated Answers
1. **URL Validation & Workspace Lookup**: The frontend validates the YouTube link (`youtube.com`, `youtu.be`, `shorts/`, `live/`) and calls `POST /process-video`. The backend extracts the 11-character `video_id` and checks if an isolated workspace already exists on disk.
2. **Metadata & Transcript Retrieval**: `YouTubeService` fetches metadata via `yt-dlp` without downloading media. `TranscriptService` inspects all manual and auto-generated caption tracks, selecting the user's `preferred_language` or the best fallback track while preserving `start` and `end` timestamps.
3. **Optional Whisper Fallback**: If captions are unavailable and the user explicitly opts in with rights confirmation (`enable_audio_fallback=true`, `confirm_audio_rights=true`)—or uploads an audio file via `POST /videos/transcribe-audio`—PyAV decodes audio to 16 kHz mono float32 samples and `faster-whisper` generates timestamped segments before deleting temporary files.
4. **Cleaning, Chunking & Multilingual Embedding**: `TranscriptCleaner` removes caption artifacts (`[Music]`, `♪`), `Chunker` merges segments into overlapping ~200-word `TranscriptChunk` windows retaining temporal boundaries, and `EmbeddingService` encodes normalized 384-d vectors.
5. **Isolated FAISS Persistence & Classification**: `WorkspaceStore` serializes the FAISS index (`faiss.serialize_index`) and JSON metadata (`embedding_model`, `transcript_stats`, `category_info`, `suggested_questions`) into `backend/data/videos/{video_id}/`.
6. **Semantic Retrieval & Grounded Answering**: On `POST /chat`, the query is embedded using that workspace's recorded embedding model, matched against *only* that video's FAISS index (`top_k`), and passed as `[MM:SS - MM:SS]` excerpts to `LLMService` (with timeout + automatic Gemini fallback models), returning Markdown answers, source similarity scores, and clickable timestamps.

---

## 4. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Webpack mode), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `react-markdown`, `remark-gfm` |
| **Backend** | Python 3.14 (3.11+ compatible), FastAPI, Pydantic v2, Uvicorn, `python-multipart` |
| **Embeddings & Search** | `sentence-transformers` (`paraphrase-multilingual-MiniLM-L12-v2`, legacy `BAAI/bge-small-en-v1.5`), `faiss-cpu` (`IndexFlatL2`) |
| **Transcription** | `youtube-transcript-api`, `yt-dlp`, `faster-whisper`, `av` (PyAV) |
| **LLM** | Google Gemini API (`google-genai`, configurable primary + fallback chain) |

---

## 5. Setup & Execution Instructions (Windows)

### Prerequisites
- **Python 3.11+** (project uses `backend\.venv`)
- **Node.js 20+** and `npm`
- A **Google Gemini API Key**

### 1. Configure Environment Variables
Copy `backend\.env.example` to `backend\.env` and set your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=models/gemini-flash-latest
GEMINI_TIMEOUT_MS=20000
GEMINI_FALLBACK_MODELS=models/gemini-flash-lite-latest,models/gemini-3-flash-preview,models/gemini-3.1-flash-lite,models/gemini-3.5-flash-lite
EMBEDDING_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
WHISPER_MODEL_SIZE=base
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
MAX_AUDIO_DURATION_SECONDS=1800
MAX_AUDIO_FILE_MB=100
ALLOW_YOUTUBE_AUDIO_FALLBACK=true
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Optional frontend configuration (`frontend\.env.local`, defaults to `http://127.0.0.1:8000`):
```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

### 2. Install & Start Backend (Terminal 1)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -u -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
- Backend API: `http://127.0.0.1:8000`
- Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Install & Start Frontend (Terminal 2)
```powershell
cd frontend
npm install
npm run dev
```
- Open `http://localhost:3000` in your browser.

*(Note: `frontend/package.json` uses `--webpack` for `dev` and `build` to ensure reliability on Windows/OneDrive paths.)*

---

## 6. API Overview

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` & `/health` | Service status, active embedding model, Gemini & Whisper availability |
| `GET` | `/caption-tracks?url=...` | List available manual and auto-generated YouTube caption tracks |
| `POST` | `/process-video` | Ingest YouTube video, classify category, build & persist isolated FAISS index |
| `POST` | `/videos/transcribe-audio` | Upload & transcribe authorized local audio/video via `faster-whisper` |
| `POST` | `/process-playlist` | Batch-process up to 5 videos from a playlist |
| `POST` | `/chat` | Multilingual RAG Q&A with timestamp citations & retrieved chunk sources |
| `GET` | `/videos` & `/videos/{video_id}` | List workspaces or inspect video metadata, transcript, and cached outputs |
| `PATCH` | `/videos/{video_id}/category` | Manually override AI-suggested video category |
| `POST` | `/videos/{video_id}/reindex` | Rebuild workspace FAISS index with the active embedding model |
| `DELETE` | `/videos/{video_id}` | Delete an isolated workspace and its FAISS index |
| `POST` | `/videos/{video_id}/summary` | Generate/regenerate structured summary & key takeaways |
| `POST` | `/videos/{video_id}/insights` | Generate/regenerate category-tailored structured guide |
| `POST` | `/videos/{video_id}/quiz` | Generate optional configurable MCQ quiz |
| `POST` | `/videos/{video_id}/flashcards` | Generate optional active-recall flashcards |
| `POST` | `/videos/{video_id}/explain-simply` | Simplify an AI response into beginner-friendly language |

---

## 7. Testing

```powershell
# Backend unit & integration tests (14 tests)
cd backend
.\.venv\Scripts\python.exe -u -m unittest discover -s tests -v

# Frontend lint, typecheck & production build
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

---

## 8. Known Limitations

- **YouTube Anti-Bot & Caption Restrictions**: Automated requests from shared or high-volume IPs can trigger YouTube's `"Sign in to confirm you're not a bot"` / IP block checks. YouTube audio fallback is strictly opt-in with rights confirmation; local audio upload (`POST /videos/transcribe-audio`) remains available offline/independently.
- **Local Persistence Scope**: Video workspaces and FAISS indices persist on local disk (`backend/data/videos/`), while chat history, Smart Notes, and settings persist in browser `localStorage` (no multi-user authentication or remote database).
- **CPU Whisper Limits**: Local `faster-whisper` transcription is capped at `30 minutes` / `100 MB` by default to keep CPU/RAM usage predictable.
- **Synchronous Endpoints**: `/process-video` and `/process-playlist` return upon completion rather than streaming SSE progress percentages.
