import type { SmartNote, VideoSummaryData } from "@/types";

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    const validHosts = new Set([
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "music.youtube.com",
      "youtu.be",
      "www.youtu.be",
      "youtube-nocookie.com",
      "www.youtube-nocookie.com",
    ]);
    if (!validHosts.has(host)) return null;

    if (host.includes("youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && YOUTUBE_ID_REGEX.test(id) ? id : null;
    }

    const vParam = parsed.searchParams.get("v");
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0])) {
      return YOUTUBE_ID_REGEX.test(parts[1]) ? parts[1] : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidYouTubePlaylistUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    const listId = parsed.searchParams.get("list");
    return host.includes("youtube.com") && Boolean(listId && listId.length >= 10);
  } catch {
    return false;
  }
}

export function getThumbnailUrl(videoId: string, provided?: string | null): string {
  if (provided && /^https?:\/\//i.test(provided)) {
    return provided;
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function formatTimestamp(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || Number.isNaN(seconds) || seconds < 0) {
    return "00:00";
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function parseTimestampToSeconds(label: string): number | null {
  const parts = label.trim().split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "Unknown";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function summaryToMarkdown(summary: VideoSummaryData, title: string): string {
  const lines = [
    `# ${title} — AI Study Summary`,
    "",
    `## Main Topic`,
    summary.main_topic,
    "",
    `## Overview`,
    summary.overview,
    "",
    `## Important Ideas`,
    ...summary.important_ideas.map((idea) => `- ${idea}`),
    "",
    `## Key Takeaways`,
    ...summary.key_takeaways.map((item) => `- ${item}`),
    "",
    `## Important Concepts`,
    summary.important_concepts.map((c) => `\`${c}\``).join(" • "),
    "",
  ];
  return lines.join("\n");
}

export function summaryToPlainText(summary: VideoSummaryData, title: string): string {
  const lines = [
    `${title} - AI Study Summary`,
    "=".repeat(Math.min(60, title.length + 19)),
    "",
    "MAIN TOPIC:",
    summary.main_topic,
    "",
    "OVERVIEW:",
    summary.overview,
    "",
    "IMPORTANT IDEAS:",
    ...summary.important_ideas.map((idea, i) => `${i + 1}. ${idea}`),
    "",
    "KEY TAKEAWAYS:",
    ...summary.key_takeaways.map((item, i) => `${i + 1}. ${item}`),
    "",
    "IMPORTANT CONCEPTS:",
    summary.important_concepts.join(", "),
    "",
  ];
  return lines.join("\n");
}

export function notesToMarkdown(notes: SmartNote[], heading = "VidWiseAI Smart Notes"): string {
  const sections = [`# ${heading}`, ""];
  for (const note of notes) {
    sections.push(`## ${note.title}`);
    sections.push(`*Video:* ${note.videoTitle}${note.timestampSeconds !== undefined ? ` (${formatTimestamp(note.timestampSeconds)})` : ""}`);
    sections.push("");
    sections.push(note.content);
    sections.push("");
    sections.push("---");
    sections.push("");
  }
  return sections.join("\n");
}

export function notesToPlainText(notes: SmartNote[], heading = "VidWiseAI Smart Notes"): string {
  const sections = [heading, "=".repeat(heading.length), ""];
  for (const note of notes) {
    sections.push(`${note.title}`);
    sections.push(`Video: ${note.videoTitle}${note.timestampSeconds !== undefined ? ` [${formatTimestamp(note.timestampSeconds)}]` : ""}`);
    sections.push("-".repeat(40));
    sections.push(note.content);
    sections.push("");
  }
  return sections.join("\n");
}

export function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "vidwise-export"
  );
}
