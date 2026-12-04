"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  FileAudio,
  FileText,
  Globe,
  Info,
  ListVideo,
  Loader2,
  MessageSquareText,
  Play,
  ShieldAlert,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { ProcessingStatus } from "@/components/ProcessingStatus";
import { getCaptionTracks } from "@/lib/api";
import {
  extractYouTubeId,
  isValidYouTubePlaylistUrl,
} from "@/lib/utils";
import type { CaptionTrackInfo, PlaylistResponse } from "@/types";

interface VideoInputProps {
  apiBaseUrl: string;
  processing: boolean;
  errorMessage: string | null;
  playlistResult: PlaylistResponse | null;
  onProcessVideo: (
    url: string,
    options: {
      preferredLanguage?: string;
      enableAudioFallback?: boolean;
      confirmAudioRights?: boolean;
      fallbackLanguage?: string;
    }
  ) => Promise<void>;
  onProcessPlaylist: (
    url: string,
    maxVideos: number,
    preferredLanguage?: string
  ) => Promise<void>;
  onUploadAudio: (params: {
    file: File;
    title?: string;
    language?: string;
    videoUrl?: string;
  }) => Promise<void>;
  onOpenWorkspace: (videoId: string) => void;
}

const LANGUAGE_OPTIONS = [
  { code: "", label: "Auto (Best available caption)" },
  { code: "en", label: "English (en / en-US / en-GB)" },
  { code: "hi", label: "Hindi (hi)" },
  { code: "es", label: "Spanish (es)" },
  { code: "fr", label: "French (fr)" },
  { code: "de", label: "German (de)" },
  { code: "pt", label: "Portuguese (pt)" },
  { code: "ja", label: "Japanese (ja)" },
  { code: "ko", label: "Korean (ko)" },
  { code: "zh", label: "Chinese (zh)" },
  { code: "ar", label: "Arabic (ar)" },
];

const EXAMPLE_VIDEOS = [
  {
    label: "Intro to Large Language Models",
    author: "Andrej Karpathy · Educational",
    url: "https://www.youtube.com/watch?v=zjkBMFhNj_g",
  },
  {
    label: "Attention in Transformers, Visually Explained",
    author: "3Blue1Brown · Educational",
    url: "https://www.youtube.com/watch?v=eMlx5fFNoYc",
  },
  {
    label: "What is Retrieval-Augmented Generation?",
    author: "IBM Technology · Technical",
    url: "https://www.youtube.com/watch?v=T-D1OfcDW1M",
  },
];

const HOW_IT_WORKS = [
  {
    icon: FileText,
    title: "1. Multilingual Captions & Fallback",
    desc: "Retrieves manual/auto captions in any language or uses opt-in Whisper audio transcription.",
  },
  {
    icon: Sparkles,
    title: "2. Context-Aware Classification",
    desc: "Detects whether a video is Educational, Coding, Cooking, Fitness, Travel, Documentary, or Review.",
  },
  {
    icon: Database,
    title: "3. Multilingual FAISS Index",
    desc: "Embeds timestamped chunks into an isolated per-video FAISS store supporting cross-lingual search.",
  },
  {
    icon: MessageSquareText,
    title: "4. Grounded RAG & Tailored Outputs",
    desc: "Answers in your preferred language with timestamp citations and category-specific study tools.",
  },
];

export function VideoInput({
  apiBaseUrl,
  processing,
  errorMessage,
  playlistResult,
  onProcessVideo,
  onProcessPlaylist,
  onUploadAudio,
  onOpenWorkspace,
}: VideoInputProps) {
  const [mode, setMode] = useState<"video" | "playlist" | "audio">("video");
  const [url, setUrl] = useState("");
  const [maxVideos, setMaxVideos] = useState(3);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Multilingual & Whisper fallback controls
  const [showOptions, setShowOptions] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [enableAudioFallback, setEnableAudioFallback] = useState(false);
  const [confirmAudioRights, setConfirmAudioRights] = useState(false);
  const [fallbackLanguage, setFallbackLanguage] = useState("");

  // Available caption track inspector
  const [checkingTracks, setCheckingTracks] = useState(false);
  const [availableTracks, setAvailableTracks] = useState<CaptionTrackInfo[] | null>(null);
  const [tracksError, setTracksError] = useState<string | null>(null);

  // Direct audio upload state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioTitle, setAudioTitle] = useState("");
  const [audioLang, setAudioLang] = useState("");
  const [linkedYoutubeUrl, setLinkedYoutubeUrl] = useState("");

  async function handleInspectCaptions() {
    const trimmed = url.trim();
    const id = extractYouTubeId(trimmed);
    if (!id) {
      setValidationError("Enter a valid YouTube URL first to check available caption tracks.");
      return;
    }
    setCheckingTracks(true);
    setTracksError(null);
    setAvailableTracks(null);
    try {
      const res = await getCaptionTracks(trimmed, apiBaseUrl);
      setAvailableTracks(res.tracks);
      if (res.tracks.length === 0) {
        setTracksError("No YouTube captions detected for this video. You can enable opt-in Whisper audio fallback if you have rights to transcribe it.");
      }
    } catch (err) {
      setTracksError(err instanceof Error ? err.message : "Could not check caption tracks.");
    } finally {
      setCheckingTracks(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (processing) return;

    if (mode === "audio") {
      if (!audioFile) {
        setValidationError("Please choose an audio or video file to transcribe.");
        return;
      }
      if (linkedYoutubeUrl.trim() && !extractYouTubeId(linkedYoutubeUrl.trim())) {
        setValidationError("Linked YouTube URL is invalid (leave empty if standalone).");
        return;
      }
      setValidationError(null);
      await onUploadAudio({
        file: audioFile,
        title: audioTitle.trim() || undefined,
        language: audioLang.trim() || undefined,
        videoUrl: linkedYoutubeUrl.trim() || undefined,
      });
      return;
    }

    const trimmed = url.trim();
    if (!trimmed) {
      setValidationError(
        mode === "video"
          ? "Please paste a YouTube video URL before processing."
          : "Please paste a YouTube playlist URL before processing."
      );
      return;
    }

    if (mode === "video") {
      const id = extractYouTubeId(trimmed);
      if (!id) {
        setValidationError(
          "Invalid YouTube URL. Supported formats: youtube.com/watch?v=..., youtu.be/..., shorts/..., or live/..."
        );
        return;
      }
      if (enableAudioFallback && !confirmAudioRights) {
        setValidationError(
          "Please confirm transcription rights/authorization to use the YouTube audio fallback."
        );
        return;
      }
      setValidationError(null);
      await onProcessVideo(trimmed, {
        preferredLanguage: preferredLanguage || undefined,
        enableAudioFallback,
        confirmAudioRights,
        fallbackLanguage: fallbackLanguage || undefined,
      });
    } else {
      if (!isValidYouTubePlaylistUrl(trimmed)) {
        setValidationError(
          "Please enter a valid YouTube playlist URL containing a ?list=... parameter."
        );
        return;
      }
      setValidationError(null);
      await onProcessPlaylist(trimmed, maxVideos, preferredLanguage || undefined);
    }
  }

  const displayedError = validationError || errorMessage;

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-4 sm:py-8">
      {/* Hero */}
      <section className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300">
          <Cpu className="h-3.5 w-3.5" />
          <span>Multilingual RAG · Context-Aware AI · Whisper Fallback</span>
        </div>

        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-50">
          Turn Any Video Into a{" "}
          <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 bg-clip-text text-transparent">
            Smart Multilingual Workspace
          </span>
        </h2>

        <p className="max-w-2xl mx-auto text-sm sm:text-base text-slate-400 leading-relaxed">
          Process YouTube videos in any language or transcribe authorized audio locally. VidWiseAI detects the video type and adapts its outputs—from recipes and workouts to technical guides and quizzes.
        </p>
      </section>

      {/* Main Input Card */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 sm:p-7 shadow-2xl shadow-black/40">
        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="inline-flex rounded-xl bg-slate-900/90 p-1 border border-slate-800">
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setMode("video");
                setValidationError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "video"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              Single Video
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setMode("playlist");
                setValidationError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "playlist"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <ListVideo className="h-3.5 w-3.5" />
              Playlist
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setMode("audio");
                setValidationError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "audio"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FileAudio className="h-3.5 w-3.5" />
              Audio File
            </button>
          </div>

          {mode === "playlist" && (
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <span>Max videos:</span>
              <select
                value={maxVideos}
                disabled={processing}
                onChange={(e) => setMaxVideos(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "video" : "videos"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode !== "audio" ? (
            <>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="url"
                  aria-label={
                    mode === "video" ? "YouTube Video URL" : "YouTube Playlist URL"
                  }
                  placeholder={
                    mode === "video"
                      ? "https://www.youtube.com/watch?v=..."
                      : "https://www.youtube.com/playlist?list=..."
                  }
                  value={url}
                  disabled={processing}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setAvailableTracks(null);
                    setTracksError(null);
                    if (validationError) setValidationError(null);
                  }}
                  className="flex-1 rounded-xl border border-slate-700/90 bg-slate-950/70 px-4 py-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                />

                <button
                  type="submit"
                  disabled={processing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
                >
                  <span>
                    {processing
                      ? "Processing..."
                      : mode === "video"
                        ? "Process Video"
                        : "Process Playlist"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Language & Fallback Options Accordion */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowOptions((p) => !p)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Language & Transcription Options</span>
                  {showOptions ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {mode === "video" && (
                  <button
                    type="button"
                    disabled={checkingTracks || processing}
                    onClick={handleInspectCaptions}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                  >
                    {checkingTracks ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Globe className="h-3 w-3 text-indigo-400" />
                    )}
                    Check Available Captions
                  </button>
                )}
              </div>

              {availableTracks && availableTracks.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Available Caption Tracks (click to select)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {availableTracks.map((t) => {
                      const selected = preferredLanguage === t.language_code;
                      return (
                        <button
                          key={`${t.language_code}-${t.is_generated}`}
                          type="button"
                          onClick={() => setPreferredLanguage(t.language_code)}
                          className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                            selected
                              ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                              : "border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          {t.language_name} ({t.language_code}) ·{" "}
                          {t.is_generated ? "Auto" : "Manual"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tracksError && (
                <p className="text-xs text-amber-300">{tracksError}</p>
              )}

              {showOptions && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-300">
                        Preferred Transcript Language
                      </span>
                      <select
                        value={preferredLanguage}
                        onChange={(e) => setPreferredLanguage(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                      >
                        {LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {mode === "video" && (
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-medium text-slate-300">
                          Whisper Fallback Spoken Language (if auto-detect fails)
                        </span>
                        <select
                          value={fallbackLanguage}
                          disabled={!enableAudioFallback}
                          onChange={(e) => setFallbackLanguage(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                        >
                          <option value="">Auto-detect spoken language</option>
                          {LANGUAGE_OPTIONS.filter((o) => o.code).map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  {mode === "video" && (
                    <div className="space-y-2 pt-2 border-t border-slate-800/80">
                      <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableAudioFallback}
                          onChange={(e) => {
                            setEnableAudioFallback(e.target.checked);
                            if (!e.target.checked) setConfirmAudioRights(false);
                          }}
                          className="mt-0.5 accent-indigo-500"
                        />
                        <span>
                          Enable optional <strong>Whisper AI audio fallback</strong> if YouTube captions are unavailable (max 30 min / 100 MB, temporary audio deleted immediately).
                        </span>
                      </label>

                      {enableAudioFallback && (
                        <label className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5 text-xs text-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmAudioRights}
                            onChange={(e) =>
                              setConfirmAudioRights(e.target.checked)
                            }
                            className="mt-0.5 accent-amber-500"
                          />
                          <span>
                            <ShieldAlert className="inline h-3.5 w-3.5 mr-1 text-amber-400" />
                            I confirm I have rights or permission to transcribe this audio (e.g., my own video or Creative Commons content), respecting YouTube Terms of Service.
                          </span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Authorized Local Audio Upload Mode */
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <label className="flex-1 w-full cursor-pointer">
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 hover:border-indigo-500/50 px-4 py-3 text-xs sm:text-sm text-slate-300">
                    <Upload className="h-4 w-4 text-indigo-400 shrink-0" />
                    <span className="truncate">
                      {audioFile
                        ? `${audioFile.name} (${(audioFile.size / (1024 * 1024)).toFixed(1)} MB)`
                        : "Select authorized audio/video file (.mp3, .wav, .m4a, .mp4, .webm)..."}
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,.mp4,.webm,.ogg,.flac,.aac"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setAudioFile(f);
                      if (validationError) setValidationError(null);
                    }}
                  />
                </label>

                <button
                  type="submit"
                  disabled={processing || !audioFile}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <span>{processing ? "Transcribing..." : "Transcribe & Index"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={audioTitle}
                  onChange={(e) => setAudioTitle(e.target.value)}
                  placeholder="Title (optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <select
                  value={audioLang}
                  onChange={(e) => setAudioLang(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Whisper: Auto-detect language</option>
                  {LANGUAGE_OPTIONS.filter((o) => o.code).map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="url"
                  value={linkedYoutubeUrl}
                  onChange={(e) => setLinkedYoutubeUrl(e.target.value)}
                  placeholder="Linked YouTube URL (optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Guidance note */}
          <div className="flex items-start gap-2 text-xs text-slate-400">
            <Info className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
            <span>
              YouTube captions (manual & auto-generated) are supported across all YouTube languages. AI-generated Whisper transcripts are clearly labeled and kept separate from retrieved captions.
            </span>
          </div>
        </form>

        {/* Error Display */}
        {displayedError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{displayedError}</span>
          </div>
        )}

        {/* Example Videos */}
        {mode === "video" && !processing && (
          <div className="mt-6 pt-5 border-t border-slate-800/80">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-3">
              Try an example video
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {EXAMPLE_VIDEOS.map((ex) => (
                <button
                  key={ex.url}
                  type="button"
                  onClick={() => {
                    setUrl(ex.url);
                    setValidationError(null);
                    setAvailableTracks(null);
                  }}
                  className="group rounded-xl border border-slate-800/90 bg-slate-900/50 hover:border-indigo-500/40 hover:bg-slate-800/60 p-3 text-left transition-all cursor-pointer"
                >
                  <div className="text-xs font-medium text-slate-200 group-hover:text-indigo-300 line-clamp-1">
                    {ex.label}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {ex.author}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Processing Animation */}
      {processing && (
        <ProcessingStatus mode={mode === "playlist" ? "playlist" : "video"} />
      )}

      {/* Playlist Batch Result */}
      {playlistResult && !processing && (
        <section className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              {playlistResult.playlist_title || "Playlist Processing Results"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {playlistResult.message}
            </p>
          </div>

          <div className="space-y-2">
            {playlistResult.results.map((item) => (
              <div
                key={item.video_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.status === "failed" ? (
                    <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-200 truncate">
                      {item.title || item.video_id}
                    </p>
                    {item.detail && (
                      <p className="text-xs text-slate-400 truncate">
                        {item.detail}
                      </p>
                    )}
                  </div>
                </div>
                {item.status !== "failed" && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(item.video_id)}
                    className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-1.5 text-xs font-medium text-indigo-300 cursor-pointer"
                  >
                    Open Workspace
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* How VidWiseAI Works */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
          How the Multilingual RAG Pipeline Works
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-800/80 bg-[#0d1322]/70 p-4 space-y-2"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                  <Icon className="h-4 w-4" />
                </div>
                <h4 className="text-sm font-semibold text-slate-200">
                  {item.title}
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
