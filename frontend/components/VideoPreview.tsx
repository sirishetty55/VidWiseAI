"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  FileAudio,
  FileText,
  Globe,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  User,
} from "lucide-react";
import {
  VIDEO_CATEGORY_OPTIONS,
  type TranscriptSegment,
  type TranscriptStats,
  type VideoCategoryInfo,
  type VideoCategoryKey,
  type VideoInfo,
} from "@/types";
import {
  formatDuration,
  formatTimestamp,
  getThumbnailUrl,
} from "@/lib/utils";

interface VideoPreviewProps {
  video: VideoInfo;
  stats?: TranscriptStats | null;
  categoryInfo?: VideoCategoryInfo | null;
  needsReindex?: boolean;
  reindexing?: boolean;
  switchingLanguage?: boolean;
  transcript?: TranscriptSegment[];
  seekSeconds: number;
  seekVersion: number;
  onSeekTo: (seconds: number) => void;
  onChangeCategory: (category: VideoCategoryKey) => Promise<void>;
  onSwitchTranscriptLanguage: (languageCode: string) => Promise<void>;
  onReindexWorkspace: () => Promise<void>;
}

const SOURCE_BADGES: Record<
  string,
  { label: string; className: string; isWhisper: boolean }
> = {
  youtube_manual: {
    label: "YouTube Captions (Manual)",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    isWhisper: false,
  },
  youtube_auto: {
    label: "YouTube Captions (Auto)",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    isWhisper: false,
  },
  whisper_audio: {
    label: "AI Transcript (Whisper Fallback)",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    isWhisper: true,
  },
  uploaded_audio: {
    label: "AI Transcript (Uploaded Audio)",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    isWhisper: true,
  },
  gemini_video: {
    label: "AI Transcript (Gemini Video)",
    className: "border-violet-500/30 bg-violet-500/10 text-violet-300",
    isWhisper: true,
  },
};

export function VideoPreview({
  video,
  stats,
  categoryInfo,
  needsReindex = false,
  reindexing = false,
  switchingLanguage = false,
  transcript = [],
  seekSeconds,
  seekVersion,
  onSeekTo,
  onChangeCategory,
  onSwitchTranscriptLanguage,
  onReindexWorkspace,
}: VideoPreviewProps) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcriptQuery, setTranscriptQuery] = useState("");
  const [embedReady, setEmbedReady] = useState(true);
  const [updatingCat, setUpdatingCat] = useState(false);

  const isLocalUpload = video.video_id.startsWith("local_");
  const thumbnailUrl = getThumbnailUrl(video.video_id, video.thumbnail);

  const embedSrc = useMemo(() => {
    const start = Math.max(0, Math.floor(seekSeconds));
    const autoplay = seekVersion > 0 ? 1 : 0;
    return `https://www.youtube-nocookie.com/embed/${video.video_id}?start=${start}&autoplay=${autoplay}&rel=0`;
  }, [video.video_id, seekSeconds, seekVersion]);

  const filteredSegments = useMemo(() => {
    const q = transcriptQuery.trim().toLowerCase();
    if (!q) return transcript;
    return transcript.filter((seg) => seg.text.toLowerCase().includes(q));
  }, [transcript, transcriptQuery]);

  const sourceKey =
    stats?.transcript_source ||
    (stats?.is_generated ? "youtube_auto" : "youtube_manual");
  const sourceBadge = SOURCE_BADGES[sourceKey] || SOURCE_BADGES.youtube_manual;

  async function handleCategoryChange(next: VideoCategoryKey) {
    setUpdatingCat(true);
    try {
      await onChangeCategory(next);
    } finally {
      setUpdatingCat(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] overflow-hidden shadow-xl shadow-black/30">
      {/* Privacy-conscious YouTube Embed or Local Audio Banner */}
      {isLocalUpload ? (
        <div className="aspect-video w-full bg-gradient-to-br from-slate-950 to-indigo-950/30 flex flex-col items-center justify-center p-6 text-center space-y-2 border-b border-slate-800">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
            <FileAudio className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-slate-200">
            Local Audio Workspace
          </p>
          <p className="text-xs text-slate-400">
            Transcribed locally with faster-whisper
          </p>
        </div>
      ) : (
        <div className="relative aspect-video w-full bg-slate-950">
          {embedReady ? (
            <iframe
              key={`${video.video_id}-${seekVersion}`}
              src={embedSrc}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
              onError={() => setEmbedReady(false)}
            />
          ) : (
            <Image
              src={thumbnailUrl}
              alt={video.title}
              fill
              unoptimized
              className="object-cover"
            />
          )}
        </div>
      )}

      {/* Metadata & Controls */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {!isLocalUpload && (
              <Image
                src={thumbnailUrl}
                alt={`${video.title} thumbnail`}
                width={80}
                height={48}
                unoptimized
                className="hidden sm:block h-12 w-20 rounded-lg object-cover border border-slate-800 shrink-0"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100 leading-snug line-clamp-2">
                {video.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                {video.channel && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    {video.channel}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  {formatDuration(video.duration)}
                </span>
                {stats?.language_code && (
                  <span className="inline-flex items-center gap-1">
                    <Globe className="h-3.5 w-3.5 text-slate-500" />
                    {stats.language_name || stats.language_code} (
                    {stats.language_code})
                  </span>
                )}
              </div>
            </div>
          </div>

          {!isLocalUpload && (
            <a
              href={
                video.url || `https://www.youtube.com/watch?v=${video.video_id}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 p-2 text-slate-400 hover:text-slate-100 transition-colors"
              title="Watch on YouTube"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>

        {/* Transcript Source Badge + Category Editor */}
        <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${sourceBadge.className}`}
            >
              {sourceBadge.isWhisper ? (
                <Sparkles className="h-3 w-3" />
              ) : (
                <FileText className="h-3 w-3" />
              )}
              {sourceBadge.label}
            </span>

            {stats?.available_tracks && stats.available_tracks.length > 1 && (
              <div className="inline-flex items-center gap-1.5">
                <select
                  aria-label="Switch caption language"
                  disabled={switchingLanguage}
                  value={stats.language_code || ""}
                  onChange={(e) => onSwitchTranscriptLanguage(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  {stats.available_tracks.map((tr) => (
                    <option
                      key={`${tr.language_code}-${tr.is_generated}`}
                      value={tr.language_code}
                    >
                      {tr.language_code} ({tr.is_generated ? "Auto" : "Manual"})
                    </option>
                  ))}
                </select>
                {switchingLanguage && (
                  <Loader2 className="h-3.5 w-3.5 text-indigo-400 animate-spin" />
                )}
              </div>
            )}
          </div>

          {/* Video Category Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Tag className="h-3.5 w-3.5 text-violet-400 shrink-0" />
              <span>Category</span>
              <span className="text-[10px] rounded bg-slate-800 px-1.5 py-0.5 text-slate-400">
                {categoryInfo?.source === "manual" ? "Manual" : "AI Suggested"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Video category"
                disabled={updatingCat}
                value={categoryInfo?.category || "educational"}
                onChange={(e) =>
                  handleCategoryChange(e.target.value as VideoCategoryKey)
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {VIDEO_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {updatingCat && (
                <Loader2 className="h-3.5 w-3.5 text-indigo-400 animate-spin" />
              )}
            </div>
          </div>
          {categoryInfo?.reasoning && (
            <p className="text-[11px] text-slate-400 px-0.5">
              {categoryInfo.reasoning}
            </p>
          )}
        </div>

        {/* Re-index Notice when workspace uses an older embedding model */}
        {needsReindex && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>
                Indexed with an older embedding model. Re-index to enable current multilingual retrieval.
              </span>
            </div>
            <button
              type="button"
              disabled={reindexing}
              onClick={onReindexWorkspace}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1 font-medium text-amber-200 cursor-pointer"
            >
              {reindexing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              Re-index
            </button>
          </div>
        )}

        {/* Indexing Stats Pills */}
        {stats && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-slate-300">
                <Layers className="h-3.5 w-3.5 text-indigo-400" />
                {stats.chunk_count} FAISS chunks
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-slate-300">
                <FileText className="h-3.5 w-3.5 text-violet-400" />
                {stats.word_count.toLocaleString()} words
              </span>
            </div>

            {transcript.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                {showTranscript ? "Hide Transcript" : "Browse Transcript"}
              </button>
            )}
          </div>
        )}

        {/* Searchable Timestamped Transcript */}
        {showTranscript && transcript.length > 0 && (
          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={transcriptQuery}
                onChange={(e) => setTranscriptQuery(e.target.value)}
                placeholder="Filter transcript keywords..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950/70 pl-8 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
              {filteredSegments.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">
                  No transcript lines match your search.
                </p>
              ) : (
                filteredSegments.map((seg, idx) => (
                  <button
                    key={`${seg.start}-${idx}`}
                    type="button"
                    onClick={() => onSeekTo(seg.start)}
                    className="w-full flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800/60 transition-colors cursor-pointer group"
                  >
                    <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300 group-hover:bg-indigo-500/30">
                      {formatTimestamp(seg.start)}
                    </span>
                    <span className="text-xs text-slate-300 leading-relaxed">
                      {seg.text}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
