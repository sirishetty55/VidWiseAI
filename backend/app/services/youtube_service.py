from yt_dlp import YoutubeDL


class YouTubeService:
    @staticmethod
    def get_video_info(url: str):
        """
        Fetch metadata for a YouTube video without downloading it.
        """

        ydl_opts = {
            "quiet": True,
            "extract_flat": False,
        }

        with YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        return {
            "video_id": info.get("id"),
            "title": info.get("title"),
            "channel": info.get("uploader"),
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail"),
            "language": info.get("language"),
        }