import httpx
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError

from app.core.config import logger
from app.core.exceptions import InvalidURLError, VideoUnavailableError
from app.utils.youtube_url import (
    canonical_watch_url,
    default_thumbnail_url,
    extract_playlist_id,
    extract_video_id,
)


class YouTubeService:
    @staticmethod
    def _get_oembed_info(video_id: str) -> dict | None:
        """Lightweight public YouTube oEmbed fallback when yt-dlp hits cloud-IP rate limits."""
        watch_url = canonical_watch_url(video_id)
        try:
            resp = httpx.get(
                "https://www.youtube.com/oembed",
                params={"url": watch_url, "format": "json"},
                timeout=10.0,
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            return {
                "video_id": video_id,
                "title": data.get("title") or f"YouTube Video ({video_id})",
                "channel": data.get("author_name") or "YouTube Channel",
                "duration": None,
                "thumbnail": data.get("thumbnail_url") or default_thumbnail_url(video_id),
                "language": None,
                "url": watch_url,
            }
        except Exception as exc:
            logger.warning("oEmbed fallback failed for %s: %s", video_id, exc)
            return None

    @classmethod
    def get_video_info(cls, url: str) -> dict:
        """Fetch metadata for a YouTube video without downloading it."""
        video_id = extract_video_id(url)
        normalized_url = canonical_watch_url(video_id)

        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": False,
            "noplaylist": True,
        }

        try:
            with YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(normalized_url, download=False)
        except DownloadError as exc:
            logger.warning("yt-dlp failed for video %s: %s", video_id, exc)
            oembed = cls._get_oembed_info(video_id)
            if oembed is not None:
                logger.info("Used YouTube oEmbed metadata fallback for %s", video_id)
                return oembed
            msg = str(exc).lower()
            if "not a bot" in msg or "sign in" in msg or "cookies" in msg:
                raise VideoUnavailableError(
                    "YouTube temporarily rate-limited automated requests from this IP (anti-bot check). Please wait a moment and try again, or open an already-processed workspace."
                ) from exc
            raise VideoUnavailableError(
                "Could not fetch video information. The video may be private, deleted, or unreachable."
            ) from exc
        except Exception as exc:
            logger.error("Unexpected metadata error for video %s: %s", video_id, exc)
            oembed = cls._get_oembed_info(video_id)
            if oembed is not None:
                return oembed
            raise VideoUnavailableError(
                "Unable to retrieve video metadata right now."
            ) from exc

        if not info:
            raise VideoUnavailableError("No video metadata was returned by YouTube.")

        resolved_id = info.get("id") or video_id
        return {
            "video_id": resolved_id,
            "title": info.get("title") or f"YouTube Video ({resolved_id})",
            "channel": info.get("uploader") or info.get("channel") or "Unknown Channel",
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail") or default_thumbnail_url(resolved_id),
            "language": info.get("language"),
            "url": canonical_watch_url(resolved_id),
        }

    @staticmethod
    def get_playlist_videos(url: str, max_videos: int = 5) -> dict:
        """Extract up to `max_videos` video entries from a YouTube playlist URL."""
        playlist_id = extract_playlist_id(url)
        playlist_url = f"https://www.youtube.com/playlist?list={playlist_id}"

        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": True,
            "playlistend": max_videos,
        }

        try:
            with YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(playlist_url, download=False)
        except DownloadError as exc:
            logger.warning("yt-dlp playlist fetch failed for %s: %s", playlist_id, exc)
            raise VideoUnavailableError(
                "Could not load this YouTube playlist. Ensure it is public or unlisted."
            ) from exc
        except Exception as exc:
            logger.error("Unexpected playlist error for %s: %s", playlist_id, exc)
            raise VideoUnavailableError("Unable to retrieve playlist entries.") from exc

        if not info or not info.get("entries"):
            raise InvalidURLError("This playlist appears empty or inaccessible.")

        entries = []
        for entry in info.get("entries", [])[:max_videos]:
            if not entry:
                continue
            vid = entry.get("id")
            if not vid:
                continue
            entries.append(
                {
                    "video_id": vid,
                    "title": entry.get("title") or f"Video {vid}",
                    "url": canonical_watch_url(vid),
                }
            )

        if not entries:
            raise InvalidURLError("No playable videos were found in this playlist.")

        return {
            "playlist_id": playlist_id,
            "title": info.get("title") or "YouTube Playlist",
            "videos": entries,
        }
