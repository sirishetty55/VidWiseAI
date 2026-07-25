import os

from dotenv import load_dotenv
from google import genai

load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("GEMINI_MODEL", "models/gemini-2.5-flash")

if not API_KEY:
    raise ValueError("GEMINI_API_KEY not found in .env")


class LLMService:

    client = genai.Client(api_key=API_KEY)

    @classmethod
    def generate_answer(cls, question: str, context: str):

        prompt = f"""
You are an AI assistant that answers questions using ONLY the provided transcript.

Transcript:
{context}

Question:
{question}

Answer:
"""

        response = cls.client.models.generate_content(
            model=MODEL,
            contents=prompt,
        )

        return response.text