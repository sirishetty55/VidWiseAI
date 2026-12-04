import re
from urllib.parse import parse_qs, urlparse

from app.core.exceptions import InvalidURLError

YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
}

VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")
PLAYLIST_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{10,}$")


def extract_video_id(url: str) -> str:
    """Validate a YouTube URL and return its 11-character video ID."""
    if not url or not isinstance(url, str):
        raise InvalidURLError("YouTube URL cannot be empty.")

    raw = url.strip()
    if VIDEO_ID_PATTERN.match(raw):
        return raw

    if not raw.startswith(("http://", "https://")):
        raw = "https://" + raw

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host not in YOUTUBE_HOSTS:
        raise InvalidURLError(
            "Unsupported URL. Please enter a valid youtube.com or youtu.be link."
        )

    video_id: str | None = None
    path_parts = [part for part in parsed.path.split("/") if part]

    if host in {"youtu.be", "www.youtu.be"}:
        if path_parts:
            video_id = path_parts[0]
    else:
        query = parse_qs(parsed.query)
        if "v" in query and query["v"]:
            video_id = query["v"][0]
        elif len(path_parts) >= 2 and path_parts[0] in {"shorts", "embed", "live", "v"}:
            video_id = path_parts[1]

    if not video_id or not VIDEO_ID_PATTERN.match(video_id):
        raise InvalidURLError(
            "Could not find a valid YouTube video ID in that URL."
        )

    return video_id


def extract_playlist_id(url: str) -> str:
    """Validate a YouTube playlist URL and return its playlist ID."""
    if not url or not isinstance(url, str):
        raise InvalidURLError("Playlist URL cannot be empty.")

    raw = url.strip()
    if not raw.startswith(("http://", "https://")):
        raw = "https://" + raw

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host not in YOUTUBE_HOSTS:
        raise InvalidURLError("Unsupported URL. Please enter a valid YouTube playlist URL.")

    query = parse_qs(parsed.query)
    playlist_id = query.get("list", [None])[0]

    if not playlist_id or not PLAYLIST_ID_PATTERN.match(playlist_id):
        raise InvalidURLError(
            "No valid YouTube playlist ID (?list=...) was found in this URL."
        )

    return playlist_id


def canonical_watch_url(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def default_thumbnail_url(video_id: str) -> str:
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
