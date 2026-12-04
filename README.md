# VidWiseAI — Multilingual, Context-Aware AI YouTube Research & Learning Platform

VidWiseAI is a full-stack **Retrieval-Augmented Generation (RAG)** web application that transforms YouTube videos, playlists, and authorized audio files into isolated, multilingual research and learning workspaces. It combines caption retrieval, optional local Whisper transcription fallback, multilingual FAISS semantic search, AI-assisted video classification, and Google Gemini to produce grounded answers, timestamp citations, summaries, context-specific guides (recipes, code breakdowns, itineraries, workout routines, timelines, product pros/cons), and optional study tools.

---

## 1. Problem Statement

Long-form educational lectures, coding tutorials, recipes, documentaries, and international talks contain dense knowledge locked behind linear timelines and single-language captions. Manually scrubbing timelines, translating concepts, or extracting structured takeaways is slow and error-prone.

VidWiseAI solves this by:
- Indexing each video's transcript into an **isolated, disk-backed FAISS vector store** with exact segment timestamps.
- Supporting **all YouTube caption languages** plus an **opt-in `faster-whisper` audio fallback** and local audio upload.
- Performing **cross-lingual semantic search** using a 384-dimensional multilingual embedding model.
- Adapting its AI outputs to the **video's content category** rather than forcing identical study quizzes on every video type.

---

## 2. Core & Advanced Features

### Multilingual Transcription & Cross-Lingual RAG
- **All-Language Caption Retrieval**: Inspects and retrieves manually created or auto-generated YouTube captions across all available languages via `youtube-transcript-api` (`GET /caption-tracks`, `preferred_language` selection, and inline track switching).
- **Opt-In Whisper Audio Fallback (`faster-whisper`)**: When captions are unavailable, users can opt in to local Whisper transcription (with explicit rights/ToS confirmation, 30-minute / 100 MB caps, automatic language detection or explicit language override, and immediate temporary file deletion), or upload an authorized local audio/video file (`POST /videos/transcribe-audio`).
- **Clear Source Labeling**: The UI explicitly distinguishes `YouTube Captions (Manual)`, `YouTube Captions (Auto)`, `AI Transcript (Whisper Fallback)`, and `AI Transcript (Uploaded Audio)`.
- **Multilingual Embeddings & Index Migration**:
  - Uses `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384 dimensions, 50+ languages, cross-lingual retrieval).
  - Why not `BAAI/bge-small-en-v1.5`? While `bge-small-en-v1.5` performs well on English, it uses an English-only tokenizer and lacks cross-lingual alignment for non-English transcripts.
  - **Safe Migration**: Each workspace records its `embedding_model` in `metadata.json`. Existing `bge-small-en-v1.5` indexes still work without silent vector corruption, and the UI surfaces a one-click **Re-index** action (`POST /videos/{video_id}/reindex`) to migrate saved transcripts to the active multilingual model.
- **Answer-Language Control**: Ask questions in one language and receive answers in **Original Video Language**, **English**, **Match Question Language**, or a chosen target language.

### Context-Aware Video Understanding & Optional Learning Tools
Videos are classified (AI-assisted suggestion + manual override via `PATCH /videos/{video_id}/category`) into 8 categories:
1. **Educational / Academic** — Core concepts, timestamped definitions, takeaways, summary, optional quiz & flashcards.
2. **Programming / Technical Tutorial** — Technical concepts, tools/technologies, practical steps, transcript-supported code snippets only, optional interview questions, optional quiz & flashcards.
3. **Cooking / Recipe** — Recipe title, ingredients & quantities (missing quantities explicitly marked `"unspecified"`), ordered steps, times/temperatures, equipment, tips & warnings.
4. **Travel / Vlog** — Places mentioned, activities, itinerary-style breakdown, recommendations, timestamped highlights.
5. **Fitness / Workout** — Exercises, stated sets/reps/durations (`"unspecified"` if omitted), equipment, speaker precautions (no invented medical claims).
6. **Documentary / Informational** — Main subject, people/entities, chronological timeline, key facts, timestamped highlights.
7. **Product Review** — Features discussed, speaker-stated pros/cons, comparisons, purchase considerations (no invented specs).
8. **Entertainment / General** — Overview, highlights, interesting moments, topics discussed.

- **Optional Study Tools**: Summaries and category-tailored guides are core; Quizzes and Flashcards are optional and configurable (highlighted for Educational/Programming videos and tucked under an optional toggle for non-educational categories).
- **Smart Notes & Export**: Create notes from AI responses or manually, edit/delete/copy notes, and export summaries, context guides, or notes as `.md` or `.txt`.

---

## 3. System Architecture

```mermaid
flowchart LR
    User["User Browser (Next.js 16 + React)"] -->|HTTP JSON / Multipart| API["FastAPI Backend"]
    API --> Pipeline["VideoPipeline Orchestrator"]

    subgraph Ingestion ["Multilingual Ingestion"]
        Pipeline --> YT["YouTubeService (yt-dlp)"]
        Pipeline --> TS["TranscriptService (youtube-transcript-api)"]
        TS -->|No Captions & Opt-In| Whisper["AudioTranscriptionService (faster-whisper + ffmpeg)"]
        TS --> Chunker["TranscriptCleaner + Chunker"]
        Whisper --> Chunker
        Chunker --> Embed["EmbeddingService (Multilingual MiniLM / Legacy BGE)"]
        Embed --> Store["WorkspaceStore (Per-Video FAISS + Metadata)"]
    end

    subgraph Understanding ["Context-Aware RAG & Tools"]
        Pipeline --> Classify["Video Classifier (8 Categories)"]
        Pipeline --> EmbedQ["Query Embedding (Workspace Model)"]
        EmbedQ --> Store
        Store -->|Top-K Timestamped Chunks| LLM["LLMService (Google Gemini)"]
        LLM -->|Citations + Insights / Optional Quiz| API
    end

    User -->|Local Persistence| Browser["localStorage (Chats, Smart Notes, Settings)"]
```

---

## 4. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `react-markdown`, `remark-gfm` |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2, Uvicorn, `python-multipart` |
| **Embeddings & Vector Search** | `sentence-transformers` (`paraphrase-multilingual-MiniLM-L12-v2` / legacy `BAAI/bge-small-en-v1.5`), `faiss-cpu` (`IndexFlatL2`) |
| **Transcription** | `youtube-transcript-api`, `yt-dlp`, `faster-whisper` (`ctranslate2`), `ffmpeg` |
| **LLM Generation** | Google Gemini API (`google-genai`, default `models/gemini-2.5-flash`) |

---

## 5. Configuration & Environment Setup

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and configure:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=models/gemini-2.5-flash
EMBEDDING_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
WHISPER_MODEL_SIZE=base
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
MAX_AUDIO_DURATION_SECONDS=1800
MAX_AUDIO_FILE_MB=100
ALLOW_YOUTUBE_AUDIO_FALLBACK=true
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
MAX_PLAYLIST_VIDEOS=5
DEFAULT_TOP_K=5
LOG_LEVEL=INFO
```

### Frontend (`frontend/.env.local`)
Optional (defaults to `http://127.0.0.1:8000`):

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

---

## 6. Running Locally

### 1. Start Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
Interactive API documentation: `http://127.0.0.1:8000/docs`

### 2. Start Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

---

## 7. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` & `/health` | Service status, active embedding model, Gemini & Whisper readiness |
| `GET` | `/caption-tracks?url=...` | List manual & auto-generated caption tracks available for a video |
| `POST` | `/process-video` | Process video (captions or opt-in Whisper fallback), classify category, build FAISS index |
| `POST` | `/videos/transcribe-audio` | Upload & transcribe authorized local audio/video via `faster-whisper` |
| `POST` | `/process-playlist` | Batch-process up to 5 videos from a playlist |
| `POST` | `/chat` | Multilingual RAG Q&A with timestamped source citations & answer-language preference |
| `GET` | `/videos` | List isolated video workspaces (including `needs_reindex` status) |
| `GET` | `/videos/{video_id}` | Fetch workspace details, transcript segments, category, and cached outputs |
| `PATCH` | `/videos/{video_id}/category` | Manually change the video's category |
| `POST` | `/videos/{video_id}/reindex` | Rebuild FAISS index with the active embedding model from saved transcript |
| `DELETE` | `/videos/{video_id}` | Delete an isolated video workspace |
| `POST` | `/videos/{video_id}/summary` | Generate/regenerate AI summary & key takeaways |
| `POST` | `/videos/{video_id}/insights` | Generate/regenerate category-specific structured insights |
| `POST` | `/videos/{video_id}/quiz` | Generate optional configurable MCQ quiz |
| `POST` | `/videos/{video_id}/flashcards` | Generate optional active-recall flashcards |
| `POST` | `/videos/{video_id}/explain-simply` | Simplify an AI response into beginner-friendly language |

---

## 8. Testing

### Backend Unit & Integration Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -u -m unittest discover -s tests -v
```

### Frontend Verification
```powershell
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

---

## 9. Transcription Limitations & Legal Notes

- **YouTube Terms & Copyright**: Extracting audio streams from YouTube may be restricted by YouTube's Terms of Service or video copyright. Therefore, YouTube audio fallback is **strictly opt-in**, requires explicit user rights confirmation (`confirm_audio_rights=true`), and never stores downloaded audio beyond transcription. Uploading your own authorized audio/video file is also supported.
- **Resource & Duration Caps**: Local CPU Whisper transcription is capped by default at 30 minutes (`1800s`) and `100 MB` to prevent memory/CPU exhaustion.
- **Model Requirements**: Cross-lingual retrieval requires `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (downloaded on first use if not cached). If offline and only `BAAI/bge-small-en-v1.5` is cached, the backend falls back cleanly to it for English retrieval.
- **Browser-Local Storage**: Chat histories, Smart Notes, and UI settings persist in browser `localStorage`, while FAISS indices and video metadata persist on local disk under `backend/data/videos/`.
