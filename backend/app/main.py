from fastapi import FastAPI

from app.api.routes.video import router as video_router

app = FastAPI()


@app.get("/")
def home():
    return {
        "message": "VidWise AI Backend Running 🚀"
    }


app.include_router(video_router)