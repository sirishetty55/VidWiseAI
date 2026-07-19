from app.services.youtube_service import YouTubeService

url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

video = YouTubeService.get_video_info(url)

print(video)