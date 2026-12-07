import json
import re
from google import genai
from google.genai import types

from app.core.config import logger, settings
from app.core.exceptions import AIServiceError
from app.schemas.video import VIDEO_CATEGORY_LABELS


def format_timestamp(seconds: float | None) -> str:
    if seconds is None or seconds < 0:
        return "00:00"
    total = int(seconds)
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def build_condensed_transcript(segments: list, max_chars: int = 24000) -> str:
    """
    Build a timestamped transcript string within prompt budget.
    If the transcript is very long, sample evenly from start, middle, and end.
    """
    if not segments:
        return ""

    lines = [f"[{format_timestamp(seg.start)}] {seg.text}" for seg in segments]
    full_text = "\n".join(lines)
    if len(full_text) <= max_chars:
        return full_text

    step = max(2, len(lines) // 250)
    sampled = lines[::step]
    result = "\n".join(sampled)
    return result[:max_chars]


def _language_instruction(answer_language: str, transcript_language: str | None) -> str:
    pref = (answer_language or "original").strip()
    lower = pref.lower()
    if lower in ("", "original"):
        if transcript_language:
            return f"Write your response in the original language of the video transcript ({transcript_language})."
        return "Write your response in the same language as the video transcript."
    if lower == "auto":
        return "Write your response in the same language as the user's question."
    if lower in ("en", "english"):
        return "Write your entire response in English, translating concepts accurately if the transcript is in another language."
    return f"Write your entire response in {pref}, translating concepts accurately from the transcript."


class LLMService:
    _client: genai.Client | None = None

    @classmethod
    def get_client(cls) -> genai.Client:
        if cls._client is None:
            api_key = settings.GEMINI_API_KEY
            if not api_key:
                raise AIServiceError(
                    "GEMINI_API_KEY is not configured in backend/.env."
                )
            cls._client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(timeout=settings.GEMINI_TIMEOUT_MS),
            )
        return cls._client

    @classmethod
    def _call_model(cls, prompt: str, json_mode: bool = False) -> str:
        client = cls.get_client()
        config = (
            types.GenerateContentConfig(response_mime_type="application/json")
            if json_mode
            else None
        )

        candidates = [settings.GEMINI_MODEL]
        for fb in settings.get_gemini_fallback_models():
            if fb not in candidates:
                candidates.append(fb)

        last_exc: Exception | None = None
        for idx, model_name in enumerate(candidates):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                text = getattr(response, "text", None)
                if not text or not text.strip():
                    raise AIServiceError("Gemini returned an empty response.")
                if idx > 0:
                    logger.info("Gemini fallback model succeeded: %s", model_name)
                return text.strip()
            except AIServiceError:
                raise
            except Exception as exc:
                last_exc = exc
                msg = str(exc)
                if "401" in msg or "403" in msg or "api_key" in msg.lower():
                    raise AIServiceError(
                        "Gemini API authentication failed. Please check GEMINI_API_KEY in backend/.env."
                    ) from exc
                logger.warning("Gemini model '%s' failed (%s); trying next fallback if available.", model_name, msg[:160])

        logger.error("All Gemini models failed. Last error: %s", last_exc)
        msg = str(last_exc or "")
        if "429" in msg or "quota" in msg.lower() or "rate" in msg.lower():
            raise AIServiceError(
                "Gemini API rate limit or quota reached. Please wait a moment and try again."
            ) from last_exc
        if "503" in msg or "504" in msg or "unavailable" in msg.lower() or "deadline" in msg.lower():
            raise AIServiceError(
                "Gemini models are temporarily experiencing high demand or timeouts. Please try again shortly."
            ) from last_exc
        raise AIServiceError(
            "Could not generate AI response from Gemini. Please try again."
        ) from last_exc

    @classmethod
    def _parse_json_response(cls, raw_text: str) -> dict | list:
        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
            cleaned = re.sub(r"\s*```$", "", cleaned)
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError as exc:
            match = re.search(r"(\{.*\}|\[.*\])", cleaned, re.DOTALL)
            if match:
                try:
                    return json.loads(match.group(1))
                except json.JSONDecodeError:
                    pass
            logger.warning("Failed to parse JSON from Gemini: %s", exc)
            raise AIServiceError("AI returned an unexpected structured format. Please retry.") from exc

    @classmethod
    def generate_answer(cls, question: str, context: str) -> str:
        """Backward-compatible transcript-grounded answer generation."""
        prompt = f"""You are VidWiseAI, a helpful AI research and learning assistant.
Answer the user's question using ONLY the provided video transcript context.
If the transcript does not contain enough information to answer confidently, clearly say so instead of guessing.
Format your response cleanly in Markdown (use bullet points, bold terms, or code blocks where helpful).

Transcript Context:
{context}

Question:
{question}

Answer:"""
        return cls._call_model(prompt)

    @classmethod
    def generate_rag_answer(
        cls,
        question: str,
        retrieved_chunks: list,
        video_title: str = "",
        history: list | None = None,
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> str:
        context_blocks = []
        for chunk in retrieved_chunks:
            ts_label = f"[{format_timestamp(chunk.start)} - {format_timestamp(chunk.end)}]"
            context_blocks.append(f"{ts_label}\n{chunk.text}")
        context = "\n\n".join(context_blocks)

        history_block = ""
        if history:
            recent = history[-6:]
            formatted_hist = "\n".join(
                f"{item.role.capitalize()}: {item.content}" for item in recent
            )
            history_block = f"\nRecent Conversation:\n{formatted_hist}\n"

        lang_rule = _language_instruction(answer_language, transcript_language)

        prompt = f"""You are VidWiseAI, an expert AI YouTube research and learning assistant.
Video Title: {video_title or 'YouTube Video'}
Transcript Language: {transcript_language or 'Unknown'}

Rules:
1. Answer the user's question using ONLY the provided timestamped transcript excerpts.
2. {lang_rule}
3. When referencing specific points or explanations from the video, cite the timestamp inline like [02:14] using the timestamps provided in the excerpts.
4. If the answer is not present in the transcript excerpts, explicitly state what is missing rather than inventing facts.
5. Format your response clearly with Markdown (headings, bullet lists, or fenced code blocks when discussing code/commands).
{history_block}
Transcript Excerpts:
{context}

User Question:
{question}

Answer:"""
        return cls._call_model(prompt)

    @classmethod
    def classify_and_suggest_questions(
        cls,
        transcript_segments: list,
        video_info: dict,
        transcript_language: str | None = None,
    ) -> tuple[dict, list[str]]:
        """Single fast call returning AI-assisted video category and 4 transcript-grounded questions."""
        sample = build_condensed_transcript(transcript_segments, max_chars=9000)
        title = video_info.get("title", "")
        channel = video_info.get("channel", "")
        allowed_keys = ", ".join(VIDEO_CATEGORY_LABELS.keys())
        lang_hint = (
            f"Write `questions` in {transcript_language}."
            if transcript_language
            else "Write `questions` in the same language as the transcript."
        )

        prompt = f"""Analyze this YouTube video and perform two tasks:
1. Classify it into the single best category from: {allowed_keys}.
   - educational: Lectures, academic courses, science/math/history explainers
   - programming: Software engineering, coding tutorials, dev tools, system design
   - cooking: Recipes, culinary demonstrations, baking, food preparation
   - travel: Travel guides, destination vlogs, city tours, itineraries
   - fitness: Exercise routines, workouts, yoga, strength/cardio training
   - documentary: Investigative, historical, biographical, or informational documentaries
   - product_review: Hardware/software/gadget/product reviews, unboxings, comparisons
   - entertainment: General commentary, podcasts, vlogs, music, comedy, or mixed topics
2. Based ONLY on the transcript, generate 4 concise, insightful questions a viewer should ask. {lang_hint}

Video Title: {title}
Channel: {channel}
Transcript Excerpt:
{sample}

Return JSON with this exact shape:
{{
  "category": "educational",
  "confidence": 0.9,
  "reasoning": "One concise sentence explaining why.",
  "questions": ["Question 1?", "Question 2?", "Question 3?", "Question 4?"]
}}"""
        try:
            raw = cls._call_model(prompt, json_mode=True)
            data = cls._parse_json_response(raw)
            if not isinstance(data, dict):
                raise ValueError("Expected JSON object")
            key = str(data.get("category", "educational")).strip()
            if key not in VIDEO_CATEGORY_LABELS:
                key = "entertainment"
            conf = max(0.0, min(1.0, float(data.get("confidence", 0.75))))
            reasoning = str(data.get("reasoning", "")).strip()
            questions = [
                str(q).strip() for q in data.get("questions", []) if str(q).strip()
            ][:5]
            return (
                {
                    "category": key,
                    "label": VIDEO_CATEGORY_LABELS[key],
                    "confidence": round(conf, 2),
                    "reasoning": reasoning,
                    "source": "ai",
                },
                questions,
            )
        except Exception as exc:
            logger.warning("Combined classification/suggestions fallback used: %s", exc)
            return (
                {
                    "category": "educational",
                    "label": VIDEO_CATEGORY_LABELS["educational"],
                    "confidence": 0.0,
                    "reasoning": "Automatic classification unavailable; defaulted to Educational / Academic (editable).",
                    "source": "ai",
                },
                [],
            )

    @classmethod
    def classify_video(
        cls,
        transcript_segments: list,
        video_info: dict,
    ) -> dict:
        """AI-assisted classification into one of 8 video categories."""
        sample = build_condensed_transcript(transcript_segments, max_chars=5000)
        title = video_info.get("title", "")
        channel = video_info.get("channel", "")
        allowed_keys = ", ".join(VIDEO_CATEGORY_LABELS.keys())

        prompt = f"""Classify this YouTube video into the single most appropriate category from this exact list of keys:
{allowed_keys}

Category meanings:
- educational: Lectures, academic courses, science/math/history explainers, conceptual study videos
- programming: Software engineering, coding tutorials, dev tools, system design, frameworks
- cooking: Recipes, culinary demonstrations, baking, food preparation
- travel: Travel guides, destination vlogs, city tours, itineraries
- fitness: Exercise routines, workouts, yoga, strength/cardio training
- documentary: Investigative, historical, biographical, or informational documentaries
- product_review: Hardware/software/gadget/product reviews, unboxings, comparisons
- entertainment: General commentary, podcasts, vlogs, music, comedy, or mixed topics

Video Title: {title}
Channel: {channel}
Transcript Excerpt:
{sample}

Return JSON with this exact shape:
{{
  "category": "educational",
  "confidence": 0.9,
  "reasoning": "One concise sentence explaining why."
}}"""
        try:
            raw = cls._call_model(prompt, json_mode=True)
            data = cls._parse_json_response(raw)
            key = str(data.get("category", "educational")).strip() if isinstance(data, dict) else "educational"
            if key not in VIDEO_CATEGORY_LABELS:
                key = "entertainment"
            conf = float(data.get("confidence", 0.75)) if isinstance(data, dict) else 0.75
            conf = max(0.0, min(1.0, conf))
            reasoning = str(data.get("reasoning", "")).strip() if isinstance(data, dict) else ""
            return {
                "category": key,
                "label": VIDEO_CATEGORY_LABELS[key],
                "confidence": round(conf, 2),
                "reasoning": reasoning,
                "source": "ai",
            }
        except Exception as exc:
            logger.warning("Video classification fallback used: %s", exc)
            return {
                "category": "educational",
                "label": VIDEO_CATEGORY_LABELS["educational"],
                "confidence": 0.0,
                "reasoning": "Automatic classification unavailable; defaulted to Educational / Academic (editable).",
                "source": "ai",
            }

    @classmethod
    def generate_suggested_questions(
        cls,
        transcript_segments: list,
        video_title: str = "",
        transcript_language: str | None = None,
    ) -> list[str]:
        transcript_text = build_condensed_transcript(transcript_segments, max_chars=12000)
        lang_hint = (
            f"Write the questions in {transcript_language}."
            if transcript_language
            else "Write the questions in the same language as the transcript."
        )
        prompt = f"""Based ONLY on the transcript of "{video_title}", generate 4 concise, insightful questions a viewer should ask.
{lang_hint}
Return a JSON object with this exact shape:
{{"questions": ["Question 1?", "Question 2?", "Question 3?", "Question 4?"]}}

Transcript:
{transcript_text}"""
        try:
            raw = cls._call_model(prompt, json_mode=True)
            data = cls._parse_json_response(raw)
            questions = data.get("questions", []) if isinstance(data, dict) else []
            return [str(q).strip() for q in questions if str(q).strip()][:5]
        except Exception as exc:
            logger.warning("Suggested question generation skipped: %s", exc)
            return []

    @classmethod
    def generate_summary(
        cls,
        transcript_segments: list,
        video_title: str = "",
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> dict:
        transcript_text = build_condensed_transcript(transcript_segments, max_chars=24000)
        lang_rule = _language_instruction(answer_language, transcript_language)
        prompt = f"""You are an AI research assistant. Summarize the following YouTube video using ONLY its transcript.
Video Title: {video_title}
{lang_rule}

Return a JSON object with this exact schema:
{{
  "main_topic": "One-sentence description of the core subject",
  "overview": "A clear 2-3 sentence executive summary grounded in the transcript",
  "important_ideas": ["Idea 1", "Idea 2", "Idea 3", "Idea 4"],
  "key_takeaways": ["Actionable takeaway 1", "Takeaway 2", "Takeaway 3", "Takeaway 4"],
  "important_concepts": ["Concept 1", "Concept 2", "Concept 3", "Concept 4", "Concept 5"]
}}

Transcript:
{transcript_text}"""
        raw = cls._call_model(prompt, json_mode=True)
        data = cls._parse_json_response(raw)
        if not isinstance(data, dict):
            raise AIServiceError("Invalid summary format returned by AI.")
        return {
            "main_topic": str(data.get("main_topic") or "Video Summary"),
            "overview": str(data.get("overview") or ""),
            "important_ideas": [str(x) for x in data.get("important_ideas", []) if str(x).strip()],
            "key_takeaways": [str(x) for x in data.get("key_takeaways", []) if str(x).strip()],
            "important_concepts": [str(x) for x in data.get("important_concepts", []) if str(x).strip()],
        }

    @classmethod
    def generate_context_insights(
        cls,
        category: str,
        transcript_segments: list,
        video_title: str = "",
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> dict:
        """Generate category-specific structured insights strictly grounded in the transcript."""
        transcript_text = build_condensed_transcript(transcript_segments, max_chars=24000)
        lang_rule = _language_instruction(answer_language, transcript_language)

        schema_prompts = {
            "educational": """Extract educational study materials grounded strictly in the transcript.
Return JSON:
{
  "overview": "2-3 sentence overview",
  "core_concepts": [{"name": "Concept", "explanation": "Clear explanation", "timestamp_seconds": 30}],
  "important_definitions": [{"term": "Term", "definition": "Definition from speaker", "timestamp_seconds": 60}],
  "key_takeaways": ["Takeaway 1", "Takeaway 2"]
}""",
            "programming": """Extract technical tutorial details grounded strictly in the transcript.
CRITICAL: Only include `code_snippets` if actual code, syntax, commands, or expressions are explicitly stated or walked through in the transcript. Otherwise return an empty array `[]`. Never invent code.
Return JSON:
{
  "overview": "2-3 sentence technical overview",
  "technical_concepts": [{"concept": "Concept", "explanation": "Explanation", "timestamp_seconds": 25}],
  "tools_and_technologies": ["Tool or library mentioned"],
  "practical_steps": [{"step": "Step title", "detail": "What is done", "timestamp_seconds": 45}],
  "code_snippets": [{"title": "Snippet title", "language": "python", "code": "code from transcript", "timestamp_seconds": 90}],
  "interview_questions": [{"question": "Relevant technical question based on video", "hint": "Key point from video"}]
}""",
            "cooking": """Extract a structured recipe strictly from the transcript.
CRITICAL RULES:
- For `ingredients`, if an ingredient's exact quantity/measurement is NOT explicitly spoken in the transcript, set `"quantity": "unspecified"`. NEVER guess or invent measurements!
- For `prep_and_cook_times` (prep_time, cook_time, total_time, temperature), use `"unspecified"` if not stated.
Return JSON:
{
  "recipe_title": "Dish title from video",
  "prep_and_cook_times": {
    "prep_time": "unspecified",
    "cook_time": "unspecified",
    "total_time": "unspecified",
    "temperature": "unspecified"
  },
  "ingredients": [{"item": "Ingredient name", "quantity": "stated amount or 'unspecified'"}],
  "preparation_steps": [{"step_number": 1, "instruction": "Clear step in order", "timestamp_seconds": 40}],
  "equipment": ["Pan, bowl, etc. if mentioned"],
  "tips_and_warnings": ["Tips or cautions stated by the cook"],
  "recipe_notes": ["Additional serving/storage notes from transcript"]
}""",
            "travel": """Extract travel insights strictly from the transcript.
Return JSON:
{
  "overview": "2-3 sentence trip/destination overview",
  "places_mentioned": ["City, landmark, restaurant, neighborhood"],
  "activities": ["Activities experienced or described"],
  "itinerary_summary": [{"stage": "Day/Stop or Phase", "description": "What happens", "timestamp_seconds": 30}],
  "recommendations": ["Tips, costs, best times, or warnings mentioned"],
  "timestamped_highlights": [{"title": "Highlight", "detail": "Why it stands out", "timestamp_seconds": 120}]
}""",
            "fitness": """Extract workout details strictly from the transcript.
CRITICAL: Only state sets, repetitions, or durations if explicitly spoken (use "unspecified" otherwise). Do NOT invent medical advice or unstated safety claims.
Return JSON:
{
  "overview": "2-3 sentence workout overview",
  "exercises": [{"name": "Exercise", "sets_reps_duration": "stated value or 'unspecified'", "instructions": "Form cues stated", "timestamp_seconds": 35}],
  "equipment": ["Dumbbells, mat, etc. or 'None / Bodyweight'"],
  "precautions": ["Form cues or cautions explicitly stated by the instructor"],
  "workout_notes": ["Pacing or structure notes from transcript"]
}""",
            "documentary": """Extract documentary / informational knowledge strictly from the transcript.
Return JSON:
{
  "main_subject": "Core subject of the documentary",
  "overview": "2-3 sentence summary",
  "important_people_and_entities": ["Person, organization, or place"],
  "timeline": [{"time_or_era": "Date, year, or sequence", "event": "What occurred", "timestamp_seconds": 50}],
  "key_facts": ["Verifiable fact presented in the transcript"],
  "timestamped_highlights": [{"title": "Key moment", "detail": "Description", "timestamp_seconds": 140}]
}""",
            "product_review": """Extract product review details strictly from what the speaker stated.
CRITICAL: Do NOT invent hardware specifications or claim independent testing/verification beyond what the speaker states.
Return JSON:
{
  "product_name": "Product reviewed",
  "overview": "2-3 sentence review summary",
  "features_discussed": ["Feature or spec mentioned by speaker"],
  "pros": ["Advantage stated by speaker"],
  "cons": ["Disadvantage or critique stated by speaker"],
  "comparisons": ["Competitor or alternative comparison mentioned"],
  "purchase_considerations": ["Who it is for or caveats stated by speaker"]
}""",
            "entertainment": """Extract general video highlights strictly from the transcript.
Return JSON:
{
  "overview": "2-3 sentence summary",
  "highlights": [{"title": "Highlight", "detail": "What happened", "timestamp_seconds": 45}],
  "interesting_moments": ["Memorable quote, story, or moment"],
  "topics_discussed": ["Topic 1", "Topic 2"]
}""",
        }

        instructions = schema_prompts.get(category, schema_prompts["entertainment"])
        prompt = f"""You are VidWiseAI. Analyze this YouTube video transcript for category "{VIDEO_CATEGORY_LABELS.get(category, category)}".
Video Title: {video_title}
{lang_rule}
Use ONLY facts directly present in the transcript. Include numeric `timestamp_seconds` (or null if general) from the bracketed timestamps.

{instructions}

Transcript:
{transcript_text}"""

        raw = cls._call_model(prompt, json_mode=True)
        data = cls._parse_json_response(raw)
        if not isinstance(data, dict):
            raise AIServiceError("AI returned an invalid structured insight format.")
        return data

    @classmethod
    def generate_quiz(
        cls,
        transcript_segments: list,
        video_title: str = "",
        num_questions: int = 5,
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> list[dict]:
        transcript_text = build_condensed_transcript(transcript_segments, max_chars=22000)
        lang_rule = _language_instruction(answer_language, transcript_language)
        prompt = f"""Create {num_questions} multiple-choice quiz questions grounded strictly in the following video transcript.
Video Title: {video_title}
{lang_rule}

Requirements:
- Each question must have exactly 4 plausible options.
- `correct_index` must be an integer 0, 1, 2, or 3.
- Include a concise `explanation` referencing what the speaker explained.
- Include `timestamp_seconds` (number in seconds) matching the approximate timestamp from the transcript where this topic appears, or null if spanning multiple parts.

Return a JSON object with this exact shape:
{{
  "questions": [
    {{
      "question": "...",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correct_index": 0,
      "explanation": "...",
      "timestamp_seconds": 45
    }}
  ]
}}

Transcript:
{transcript_text}"""
        raw = cls._call_model(prompt, json_mode=True)
        data = cls._parse_json_response(raw)
        questions = data.get("questions", []) if isinstance(data, dict) else []
        cleaned = []
        for q in questions:
            options = [str(o) for o in q.get("options", [])][:4]
            if len(options) < 2:
                continue
            idx = int(q.get("correct_index", 0))
            if idx < 0 or idx >= len(options):
                idx = 0
            ts = q.get("timestamp_seconds")
            cleaned.append(
                {
                    "question": str(q.get("question", "")).strip(),
                    "options": options,
                    "correct_index": idx,
                    "explanation": str(q.get("explanation", "")).strip(),
                    "timestamp_seconds": float(ts) if isinstance(ts, (int, float)) else None,
                }
            )
        if not cleaned:
            raise AIServiceError("Could not generate valid quiz questions from this transcript.")
        return cleaned

    @classmethod
    def generate_flashcards(
        cls,
        transcript_segments: list,
        video_title: str = "",
        num_cards: int = 8,
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> list[dict]:
        transcript_text = build_condensed_transcript(transcript_segments, max_chars=22000)
        lang_rule = _language_instruction(answer_language, transcript_language)
        prompt = f"""Create {num_cards} high-value study flashcards grounded strictly in the following video transcript.
Video Title: {video_title}
{lang_rule}

Return a JSON object with this exact shape:
{{
  "flashcards": [
    {{
      "concept": "Short concept label",
      "front": "Clear question or prompt",
      "back": "Concise, accurate explanation from the transcript",
      "timestamp_seconds": 90
    }}
  ]
}}

Transcript:
{transcript_text}"""
        raw = cls._call_model(prompt, json_mode=True)
        data = cls._parse_json_response(raw)
        cards = data.get("flashcards", []) if isinstance(data, dict) else []
        cleaned = []
        for card in cards:
            front = str(card.get("front", "")).strip()
            back = str(card.get("back", "")).strip()
            if not front or not back:
                continue
            ts = card.get("timestamp_seconds")
            cleaned.append(
                {
                    "concept": str(card.get("concept", "Key Concept")).strip(),
                    "front": front,
                    "back": back,
                    "timestamp_seconds": float(ts) if isinstance(ts, (int, float)) else None,
                }
            )
        if not cleaned:
            raise AIServiceError("Could not generate study flashcards from this transcript.")
        return cleaned

    @classmethod
    def simplify_explanation(
        cls,
        answer_text: str,
        video_title: str = "",
        question: str | None = None,
        answer_language: str = "original",
        transcript_language: str | None = None,
    ) -> str:
        lang_rule = _language_instruction(answer_language, transcript_language)
        prompt = f"""You are a friendly tutor helping a beginner understand a concept from the video "{video_title}".
Rewrite the following explanation in simple, intuitive, beginner-friendly language using an everyday analogy if helpful.
{lang_rule}
Do NOT change the factual meaning or introduce claims not implied by the original answer.
Format cleanly in Markdown.

Original Question: {question or 'N/A'}

Original Answer:
{answer_text}

Beginner-Friendly Explanation:"""
        return cls._call_model(prompt)
