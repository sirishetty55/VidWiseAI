from app.ai.llm_service import LLMService

context = """
Python is a programming language.

FastAPI is a modern Python framework.

FAISS performs vector similarity search.
"""

question = "What is FAISS?"

answer = LLMService.generate_answer(
    question,
    context,
)

print(answer)