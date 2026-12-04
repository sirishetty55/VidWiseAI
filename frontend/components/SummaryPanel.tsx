"use client";

import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Tag,
} from "lucide-react";
import type { VideoSummaryData } from "@/types";
import {
  downloadTextFile,
  slugifyFilename,
  summaryToMarkdown,
  summaryToPlainText,
} from "@/lib/utils";

interface SummaryPanelProps {
  videoId: string | null;
  videoTitle: string;
  summary: VideoSummaryData | null;
  loading: boolean;
  error: string | null;
  onGenerate: (forceRegenerate?: boolean) => Promise<void>;
}

export function SummaryPanel({
  videoId,
  videoTitle,
  summary,
  loading,
  error,
  onGenerate,
}: SummaryPanelProps) {
  if (!videoId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/60 p-10 text-center text-sm text-slate-400">
        Process or select a video first to generate an AI summary and key takeaways.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header / Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            AI Video Summary & Key Takeaways
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Transcript-grounded synthesis of core ideas, takeaways, and concepts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${slugifyFilename(videoTitle)}-summary.md`,
                    summaryToMarkdown(summary, videoTitle),
                    "text/markdown;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export .MD
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${slugifyFilename(videoTitle)}-summary.txt`,
                    summaryToPlainText(summary, videoTitle)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export .TXT
              </button>
            </>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => onGenerate(Boolean(summary))}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : summary ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {loading
                ? "Generating Summary..."
                : summary
                  ? "Regenerate"
                  : "Generate Summary"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !summary && (
        <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-10 text-center space-y-3">
          <Loader2 className="h-7 w-7 text-indigo-400 animate-spin mx-auto" />
          <p className="text-sm text-slate-300">
            Analyzing transcript with Gemini to extract key ideas and takeaways...
          </p>
        </div>
      )}

      {summary && (
        <div className="space-y-5">
          {/* Main Topic & Overview */}
          <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-[#0f172a] to-[#131c33] p-5 sm:p-6 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <BookOpen className="h-3.5 w-3.5" />
              Main Topic
            </div>
            <p className="text-base sm:text-lg font-semibold text-slate-100 leading-snug">
              {summary.main_topic}
            </p>
            {summary.overview && (
              <p className="text-sm text-slate-300 leading-relaxed pt-1">
                {summary.overview}
              </p>
            )}
          </div>

          {/* Key Takeaways Cards */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
              Key Takeaways
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {summary.key_takeaways.map((takeaway, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-800/90 bg-[#0d1322] p-4 flex items-start gap-3"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {takeaway}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Important Ideas */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              Important Ideas Explained
            </h4>
            <ul className="space-y-2.5">
              {summary.important_ideas.map((idea, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 text-sm text-slate-300 leading-relaxed"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0" />
                  <span>{idea}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Important Concepts */}
          {summary.important_concepts.length > 0 && (
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Tag className="h-4 w-4 text-violet-400" />
                Core Concepts & Terms
              </h4>
              <div className="flex flex-wrap gap-2">
                {summary.important_concepts.map((concept) => (
                  <span
                    key={concept}
                    className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200"
                  >
                    {concept}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
