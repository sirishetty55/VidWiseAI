import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from app.ai.embedding_service import EmbeddingService
from app.api.routes import video as video_routes
from app.core.config import settings
from app.core.exceptions import AudioTranscriptionError, TranscriptUnavailableError
from app.main import health, home
from app.schemas.chat import ChatRequest
from app.schemas.learning import (
    ContextInsightsRequest,
    ExplainSimplyRequest,
    FlashcardRequest,
    QuizRequest,
    SummaryRequest,
)
from app.schemas.transcript import TranscriptChunk, TranscriptSegment
from app.schemas.video import UpdateCategoryRequest, VideoRequest
from app.services.audio_transcription_service import AudioTranscriptionService
from app.services.transcript_service import TranscriptResult, TranscriptService
from app.services.vector_store import VectorStore
from app.services.video_pipeline import VideoPipeline
from app.services.workspace_store import WorkspaceStore
from app.utils.chunker import Chunker
from app.utils.transcript_cleaner import TranscriptCleaner
from app.utils.youtube_url import extract_playlist_id, extract_video_id


class TestYouTubeURLUtils(unittest.TestCase):
    def test_valid_urls(self):
        self.assertEqual(
            extract_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
            "dQw4w9WgXcQ",
        )
        self.assertEqual(
            extract_video_id("https://youtu.be/dQw4w9WgXcQ?t=42"),
            "dQw4w9WgXcQ",
        )
        self.assertEqual(
            extract_video_id("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
            "dQw4w9WgXcQ",
        )
        self.assertEqual(
            extract_playlist_id(
                "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"
            ),
            "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
        )

    def test_invalid_urls(self):
        from app.core.exceptions import InvalidURLError

        with self.assertRaises(InvalidURLError):
            extract_video_id("")
        with self.assertRaises(InvalidURLError):
            extract_video_id("https://vimeo.com/12345678")
        with self.assertRaises(InvalidURLError):
            extract_video_id("https://www.youtube.com/watch?v=short")


class TestMultilingualCaptionSelectionAndChunking(unittest.TestCase):
    def test_cleaner_and_chunker_preserve_timestamps(self):
        raw = [
            TranscriptSegment(
                text=TranscriptCleaner.clean("Hello [Music] world\nthis is test ♪"),
                start=0.0,
                end=4.0,
                duration=4.0,
            ),
            TranscriptSegment(
                text=TranscriptCleaner.clean("Second segment about FAISS vector search."),
                start=4.0,
                end=9.5,
                duration=5.5,
            ),
        ]
        chunks = Chunker.create_chunks(raw, max_words=5)
        self.assertEqual(len(chunks), 2)
        self.assertEqual(chunks[0].start, 0.0)
        self.assertEqual(chunks[1].start, 4.0)
        self.assertEqual(chunks[1].end, 9.5)

    def test_english_and_non_english_language_selection(self):
        class FakeTranscript:
            def __init__(self, code, name, is_generated):
                self.language_code = code
                self.language = name
                self.is_generated = is_generated
                self.is_translatable = True

        t_hi = FakeTranscript("hi", "Hindi", False)
        t_es = FakeTranscript("es-419", "Spanish (Latin America)", True)
        t_engb_gen = FakeTranscript("en-GB", "English (UK)", True)
        t_enus_manual = FakeTranscript("en-US", "English (US)", False)

        # Preferred non-English exact match & base prefix match
        self.assertEqual(
            TranscriptService._select_transcript([t_enus_manual, t_hi, t_es], "hi").language_code,
            "hi",
        )
        self.assertEqual(
            TranscriptService._select_transcript([t_enus_manual, t_hi, t_es], "es").language_code,
            "es-419",
        )
        # Default fallback prioritizes manual English -> auto English -> non-English
        self.assertEqual(
            TranscriptService._select_transcript([t_hi, t_engb_gen]).language_code,
            "en-GB",
        )
        self.assertEqual(
            TranscriptService._select_transcript([t_engb_gen, t_enus_manual]).language_code,
            "en-US",
        )
        self.assertEqual(
            TranscriptService._select_transcript([t_hi, t_es]).language_code,
            "hi",
        )


class TestAudioTranscriptionFallback(unittest.TestCase):
    def test_fallback_requires_rights_confirmation_and_duration_cap(self):
        with self.assertRaises(AudioTranscriptionError) as ctx_rights:
            AudioTranscriptionService.transcribe_youtube_fallback(
                "dQw4w9WgXcQ",
                duration_seconds=120,
                confirm_rights=False,
            )
        self.assertEqual(ctx_rights.exception.status_code, 400)

        with self.assertRaises(AudioTranscriptionError) as ctx_dur:
            AudioTranscriptionService.transcribe_youtube_fallback(
                "dQw4w9WgXcQ",
                duration_seconds=99999,
                confirm_rights=True,
            )
        self.assertEqual(ctx_dur.exception.status_code, 413)

    def test_whisper_audio_file_transcription_preserves_timestamps_and_source(self):
        tmp_dir = Path(tempfile.mkdtemp())
        try:
            audio_file = tmp_dir / "sample.wav"
            audio_file.write_bytes(b"RIFF0000WAVEfmt ")

            fake_seg = MagicMock(start=1.25, end=5.5, text="Hola, bienvenidos a esta receta.")
            fake_info = MagicMock(language="es", duration=10.0)
            fake_model = MagicMock()
            fake_model.transcribe.return_value = ([fake_seg], fake_info)

            with (
                patch.object(
                    AudioTranscriptionService,
                    "get_whisper_model",
                    return_value=fake_model,
                ),
                patch.object(
                    AudioTranscriptionService,
                    "_decode_audio_16k_mono",
                    return_value=[0.0] * 16000,
                ),
            ):
                res = AudioTranscriptionService.transcribe_audio_file(
                    audio_file,
                    language="es",
                    source_label="whisper_audio",
                )

            self.assertEqual(res.transcript_source, "whisper_audio")
            self.assertEqual(res.language_code, "es")
            self.assertTrue(res.is_generated)
            self.assertEqual(len(res.segments), 1)
            self.assertEqual(res.segments[0].start, 1.25)
            self.assertEqual(res.segments[0].end, 5.5)
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)


class TestMultilingualRAGAndWorkspaceIsolation(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = Path(tempfile.mkdtemp())
        self.store_mgr = WorkspaceStore(base_dir=self.tmp_dir)
        self.pipeline = VideoPipeline(workspace_store=self.store_mgr)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_vector_store_save_load_and_cross_lingual_retrieval(self):
        active_model = EmbeddingService.resolve_active_model_name()
        chunks = [
            TranscriptChunk(
                text="Para preparar pasta carbonara necesitas huevos, queso pecorino y guanciale.",
                start=10.0,
                end=20.0,
                chunk_index=0,
            ),
            TranscriptChunk(
                text="FAISS permite realizar búsqueda vectorial rápida sobre incrustaciones de texto.",
                start=20.0,
                end=30.0,
                chunk_index=1,
            ),
            TranscriptChunk(
                text="मशीन लर्निंग में ग्रेडिएंट डिसेंट लॉस फ़ंक्शन को कम करने के लिए उपयोग किया जाता है।",
                start=30.0,
                end=45.0,
                chunk_index=2,
            ),
        ]
        embeddings = EmbeddingService.embed_texts(
            [c.text for c in chunks],
            model_name=active_model,
        )
        vs = VectorStore(dimension=384)
        vs.add(embeddings, chunks)
        vs.save(self.tmp_dir / "vs_multi")

        loaded = VectorStore.load(self.tmp_dir / "vs_multi", dimension=384)

        # If multilingual model is active, verify cross-lingual English -> Spanish & Hindi retrieval
        if "multilingual" in active_model.lower():
            q_es = EmbeddingService.embed_text(
                "What ingredients are needed for carbonara pasta?",
                model_name=active_model,
            )
            res_es = loaded.search_with_scores(q_es, k=1)
            self.assertIn("carbonara", res_es[0][0].text.lower())

            q_hi = EmbeddingService.embed_text(
                "How is gradient descent used in machine learning?",
                model_name=active_model,
            )
            res_hi = loaded.search_with_scores(q_hi, k=1)
            self.assertIn("ग्रेडिएंट डिसेंट", res_hi[0][0].text)

    def test_multi_video_isolation_and_legacy_reindex(self):
        def fake_info(url):
            vid = extract_video_id(url)
            if vid == "aaaaaaaaaaa":
                return {"video_id": vid, "title": "Quantum Computing Video", "channel": "Lab", "duration": 120}
            return {"video_id": vid, "title": "Sourdough Baking Video", "channel": "Kitchen", "duration": 180}

        def fake_transcript(vid, preferred_language=None):
            if vid == "aaaaaaaaaaa":
                segs = [TranscriptSegment(text="Qubits use superposition and entanglement.", start=5.0, end=12.0, duration=7.0)]
            else:
                segs = [TranscriptSegment(text="Fermenting sourdough starter requires flour and water.", start=15.0, end=22.0, duration=7.0)]
            return TranscriptResult(
                segments=segs,
                language_code="en-GB",
                language_name="English (UK)",
                is_generated=False,
                transcript_source="youtube_manual",
            )

        with (
            patch("app.services.video_pipeline.YouTubeService.get_video_info", side_effect=fake_info),
            patch("app.services.video_pipeline.TranscriptService.get_transcript_with_meta", side_effect=fake_transcript),
            patch("app.services.video_pipeline.LLMService.classify_and_suggest_questions", return_value=({"category": "educational", "label": "Educational / Academic", "confidence": 0.9, "reasoning": "Lecture", "source": "ai"}, ["What is covered?"])),
            patch("app.services.video_pipeline.LLMService.generate_rag_answer") as mock_rag,
        ):
            mock_rag.side_effect = lambda **kw: (
                f"[{kw.get('answer_language')}] {kw['video_title']}: "
                + " | ".join(c.text for c in kw["retrieved_chunks"])
            )

            self.pipeline.process_video_detailed("https://www.youtube.com/watch?v=aaaaaaaaaaa")
            self.pipeline.process_video_detailed("https://www.youtube.com/watch?v=bbbbbbbbbbb")

            res_a = self.pipeline.ask_question_detailed("Explain qubits", video_id="aaaaaaaaaaa", answer_language="Spanish")
            res_b = self.pipeline.ask_question_detailed("Explain flour", video_id="bbbbbbbbbbb", answer_language="en")

            self.assertIn("[Spanish]", res_a["answer"])
            self.assertIn("Qubits", res_a["answer"])
            self.assertNotIn("sourdough", res_a["answer"].lower())
            self.assertIn("sourdough", res_b["answer"].lower())
            self.assertNotIn("qubits", res_b["answer"].lower())

            # Test explicit workspace re-indexing
            reindex_res = self.pipeline.reindex_workspace("aaaaaaaaaaa")
            self.assertFalse(reindex_res["needs_reindex"])
            self.assertEqual(reindex_res["chunk_count"], 1)


class TestContextAwareAndEndpointFlows(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = Path(tempfile.mkdtemp())
        self.orig_pipeline = video_routes.pipeline
        video_routes.pipeline = VideoPipeline(
            workspace_store=WorkspaceStore(base_dir=self.tmp_dir)
        )

    def tearDown(self):
        video_routes.pipeline = self.orig_pipeline
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_root_and_health(self):
        r1 = home()
        self.assertIn("VidWise", r1["message"])

        r2 = health()
        self.assertEqual(r2["status"], "ok")
        self.assertIn("whisper_available", r2)
        self.assertIn("embedding_model", r2)

    def test_process_video_rejects_invalid_url(self):
        with self.assertRaises(HTTPException) as ctx:
            video_routes.process_video(
                VideoRequest(url="https://example.com/not-youtube")
            )
        self.assertEqual(ctx.exception.status_code, 400)

    def test_process_video_missing_captions_triggers_fallback_when_opted_in(self):
        with (
            patch(
                "app.services.video_pipeline.YouTubeService.get_video_info",
                return_value={
                    "video_id": "dQw4w9WgXcQ",
                    "title": "No Captions Demo",
                    "channel": "Demo",
                    "duration": 60,
                },
            ),
            patch(
                "app.services.video_pipeline.TranscriptService.get_transcript_with_meta",
                side_effect=TranscriptUnavailableError("Subtitles disabled"),
            ),
            patch(
                "app.services.video_pipeline.AudioTranscriptionService.transcribe_youtube_fallback",
                return_value=TranscriptResult(
                    segments=[
                        TranscriptSegment(
                            text="Ceci est une démonstration en français.",
                            start=0.0,
                            end=5.0,
                            duration=5.0,
                        )
                    ],
                    language_code="fr",
                    language_name="French (AI Transcribed)",
                    is_generated=True,
                    transcript_source="whisper_audio",
                ),
            ),
            patch(
                "app.services.video_pipeline.LLMService.classify_and_suggest_questions",
                return_value=(
                    {
                        "category": "educational",
                        "label": "Educational / Academic",
                        "confidence": 0.85,
                        "reasoning": "Instructional demonstration.",
                        "source": "ai",
                    },
                    ["De quoi parle cette vidéo ?"],
                ),
            ),
        ):
            # Without fallback -> 422
            with self.assertRaises(HTTPException) as ctx:
                video_routes.process_video(
                    VideoRequest(url="https://www.youtube.com/watch?v=dQw4w9WgXcQ")
                )
            self.assertEqual(ctx.exception.status_code, 422)

            # With opt-in fallback + rights confirmation -> succeeds and marks whisper_audio
            res = video_routes.process_video(
                VideoRequest(
                    url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                    enable_audio_fallback=True,
                    confirm_audio_rights=True,
                )
            )
            self.assertEqual(res["transcript_stats"]["transcript_source"], "whisper_audio")
            self.assertEqual(res["transcript_stats"]["language_code"], "fr")

    def test_cooking_context_insights_and_manual_category_override(self):
        with (
            patch(
                "app.services.video_pipeline.YouTubeService.get_video_info",
                return_value={
                    "video_id": "cook1234567",
                    "title": "Quick Garlic Pasta Recipe",
                    "channel": "Home Kitchen",
                    "duration": 240,
                },
            ),
            patch(
                "app.services.video_pipeline.TranscriptService.get_transcript_with_meta",
                return_value=TranscriptResult(
                    segments=[
                        TranscriptSegment(
                            text="Boil pasta in salted water, then sauté garlic in olive oil and toss together.",
                            start=10.0,
                            end=25.0,
                            duration=15.0,
                        )
                    ],
                    language_code="en",
                    language_name="English",
                    is_generated=False,
                    transcript_source="youtube_manual",
                ),
            ),
            patch(
                "app.services.video_pipeline.LLMService.classify_and_suggest_questions",
                return_value=(
                    {
                        "category": "cooking",
                        "label": "Cooking / Recipe",
                        "confidence": 0.96,
                        "reasoning": "Contains recipe ingredients and cooking instructions.",
                        "source": "ai",
                    },
                    ["How is the garlic prepared?"],
                ),
            ),
            patch(
                "app.services.video_pipeline.LLMService.generate_context_insights",
                return_value={
                    "recipe_title": "Quick Garlic Pasta",
                    "prep_and_cook_times": {
                        "prep_time": "unspecified",
                        "cook_time": "unspecified",
                        "total_time": "unspecified",
                        "temperature": "unspecified",
                    },
                    "ingredients": [
                        {"item": "Pasta", "quantity": "unspecified"},
                        {"item": "Garlic", "quantity": "unspecified"},
                        {"item": "Olive oil", "quantity": "unspecified"},
                    ],
                    "preparation_steps": [
                        {"step_number": 1, "instruction": "Boil pasta in salted water.", "timestamp_seconds": 10},
                        {"step_number": 2, "instruction": "Sauté garlic in olive oil and toss.", "timestamp_seconds": 18},
                    ],
                    "equipment": ["Pot", "Pan"],
                    "tips_and_warnings": [],
                    "recipe_notes": [],
                },
            ),
        ):
            proc = video_routes.process_video(
                VideoRequest(url="https://www.youtube.com/watch?v=cook1234567")
            )
            self.assertEqual(proc["category_info"]["category"], "cooking")

            insights = video_routes.generate_context_insights(
                "cook1234567",
                ContextInsightsRequest(answer_language="en"),
            )
            self.assertEqual(insights["category"], "cooking")
            self.assertEqual(insights["data"]["ingredients"][0]["quantity"], "unspecified")

            # Manual category override
            updated = video_routes.update_video_category(
                "cook1234567",
                UpdateCategoryRequest(category="educational"),
            )
            self.assertEqual(updated["category"], "educational")
            self.assertEqual(updated["source"], "manual")

    def test_educational_summary_optional_quiz_flashcards_and_chat(self):
        with (
            patch(
                "app.services.video_pipeline.YouTubeService.get_video_info",
                return_value={
                    "video_id": "ccccccccccc",
                    "title": "RAG Explained",
                    "channel": "AI Channel",
                    "duration": 300,
                },
            ),
            patch(
                "app.services.video_pipeline.TranscriptService.get_transcript_with_meta",
                return_value=TranscriptResult(
                    segments=[
                        TranscriptSegment(
                            text="RAG retrieves grounded chunks from FAISS before calling Gemini.",
                            start=12.0,
                            end=20.0,
                            duration=8.0,
                        )
                    ],
                    language_code="en-GB",
                    language_name="English (UK)",
                    is_generated=True,
                    transcript_source="youtube_auto",
                ),
            ),
            patch(
                "app.services.video_pipeline.LLMService.classify_and_suggest_questions",
                return_value=(
                    {
                        "category": "educational",
                        "label": "Educational / Academic",
                        "confidence": 0.94,
                        "reasoning": "Explains RAG architecture conceptually.",
                        "source": "ai",
                    },
                    ["How does RAG use FAISS?"],
                ),
            ),
            patch(
                "app.services.video_pipeline.LLMService.generate_rag_answer",
                return_value="RAG retrieves chunks from FAISS at [00:12].",
            ),
            patch(
                "app.services.video_pipeline.LLMService.generate_summary",
                return_value={
                    "main_topic": "Retrieval-Augmented Generation",
                    "overview": "Explains FAISS + Gemini RAG.",
                    "important_ideas": ["Use FAISS for retrieval"],
                    "key_takeaways": ["Ground LLM answers"],
                    "important_concepts": ["RAG", "FAISS"],
                },
            ),
            patch(
                "app.services.video_pipeline.LLMService.generate_quiz",
                return_value=[
                    {
                        "question": "What stores vectors?",
                        "options": ["FAISS", "CSS", "HTML", "YAML"],
                        "correct_index": 0,
                        "explanation": "FAISS stores embeddings.",
                        "timestamp_seconds": 12.0,
                    }
                ],
            ),
            patch(
                "app.services.video_pipeline.LLMService.generate_flashcards",
                return_value=[
                    {
                        "concept": "FAISS",
                        "front": "What is FAISS used for?",
                        "back": "Similarity search over transcript embeddings.",
                        "timestamp_seconds": 12.0,
                    }
                ],
            ),
            patch(
                "app.services.video_pipeline.LLMService.simplify_explanation",
                return_value="Think of FAISS as a super-fast index for finding the right paragraph.",
            ),
        ):
            proc = video_routes.process_video(
                VideoRequest(url="https://www.youtube.com/watch?v=ccccccccccc")
            )
            self.assertEqual(proc["transcript_stats"]["transcript_source"], "youtube_auto")

            chat_res = video_routes.chat(
                ChatRequest(question="How does RAG work?", video_id="ccccccccccc", answer_language="en")
            )
            self.assertIn("FAISS", chat_res["answer"])
            self.assertEqual(chat_res["timestamps"], [12.0])

            summary = video_routes.summarize_video("ccccccccccc", SummaryRequest(answer_language="en"))
            self.assertEqual(summary["main_topic"], "Retrieval-Augmented Generation")

            quiz = video_routes.generate_quiz("ccccccccccc", QuizRequest(num_questions=3))
            self.assertEqual(len(quiz["questions"]), 1)

            cards = video_routes.generate_flashcards("ccccccccccc", FlashcardRequest(num_cards=4))
            self.assertEqual(len(cards["flashcards"]), 1)

            simp = video_routes.explain_simply(
                "ccccccccccc",
                ExplainSimplyRequest(answer_text="RAG retrieves chunks from FAISS."),
            )
            self.assertIn("super-fast index", simp["simplified_answer"])

            deleted = video_routes.delete_video_workspace("ccccccccccc")
            self.assertIn("Deleted", deleted["message"])

    def test_chat_rejects_empty_and_missing_workspace(self):
        with self.assertRaises(HTTPException) as ctx1:
            video_routes.chat(ChatRequest(question="   "))
        self.assertEqual(ctx1.exception.status_code, 400)

        with self.assertRaises(HTTPException) as ctx2:
            video_routes.chat(
                ChatRequest(question="What is this about?", video_id="nonexistent1")
            )
        self.assertEqual(ctx2.exception.status_code, 404)

    def test_gemini_embedding_provider_selection_and_vectors(self):
        fake_vec = [3.0, 4.0] + [0.0] * 382
        fake_item = type("FakeEmbedding", (), {"values": fake_vec})()
        fake_response = type("FakeEmbedResp", (), {"embeddings": [fake_item]})()
        fake_models = type("FakeModels", (), {"embed_content": staticmethod(lambda **_kw: fake_response)})()
        fake_client = type("FakeClient", (), {"models": fake_models})()

        orig_provider = settings.EMBEDDING_PROVIDER
        orig_cached = EmbeddingService._resolved_default_model
        orig_key = settings.GEMINI_API_KEY
        try:
            settings.EMBEDDING_PROVIDER = "gemini"
            settings.GEMINI_API_KEY = "test-key"
            EmbeddingService._resolved_default_model = None
            active = EmbeddingService.resolve_active_model_name()
            self.assertEqual(active, settings.GEMINI_EMBEDDING_MODEL)

            with patch("google.genai.Client", return_value=fake_client):
                vec = EmbeddingService.embed_text("What is FAISS?", model_name=active)
            self.assertEqual(len(vec), 384)
            self.assertAlmostEqual(vec[0], 0.6, places=4)
            self.assertAlmostEqual(vec[1], 0.8, places=4)
        finally:
            settings.EMBEDDING_PROVIDER = orig_provider
            settings.GEMINI_API_KEY = orig_key
            EmbeddingService._resolved_default_model = orig_cached

    def test_gemini_youtube_uri_fallback_on_request_blocked(self):
        from youtube_transcript_api._errors import RequestBlocked

        fake_resp = type(
            "FakeResp",
            (),
            {
                "text": '{"language_code": "en", "language_name": "English", "segments": [{"start": 0.0, "end": 10.0, "text": "Hello RAG world."}]}'
            },
        )()
        fake_models = type("FakeModels", (), {"generate_content": staticmethod(lambda **_kw: fake_resp)})()
        fake_client = type("FakeClient", (), {"models": fake_models})()

        orig_key = settings.GEMINI_API_KEY
        orig_enabled = settings.ENABLE_GEMINI_VIDEO_FALLBACK
        try:
            settings.GEMINI_API_KEY = "test-key"
            settings.ENABLE_GEMINI_VIDEO_FALLBACK = True
            with (
                patch(
                    "app.services.transcript_service.YouTubeTranscriptApi.list",
                    side_effect=RequestBlocked("T-D1OfcDW1M"),
                ),
                patch("app.services.transcript_service.genai.Client", return_value=fake_client),
            ):
                res = TranscriptService.get_transcript_with_meta("T-D1OfcDW1M")
            self.assertEqual(res.transcript_source, "gemini_video")
            self.assertEqual(res.language_code, "en")
            self.assertEqual(len(res.segments), 1)
            self.assertEqual(res.segments[0].text, "Hello RAG world.")
            self.assertEqual(res.segments[0].start, 0.0)
        finally:
            settings.GEMINI_API_KEY = orig_key
            settings.ENABLE_GEMINI_VIDEO_FALLBACK = orig_enabled


if __name__ == "__main__":
    unittest.main()
