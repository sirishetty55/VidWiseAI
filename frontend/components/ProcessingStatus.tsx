"use client";

import { Cpu, Database, FileText, Loader2, Search, Sparkles } from "lucide-react";

interface ProcessingStatusProps {
  mode: "video" | "playlist";
}

const PIPELINE_STEPS = [
  {
    icon: Search,
    label: "Fetching video metadata",
    desc: "Validating URL & resolving YouTube video details",
  },
  {
    icon: FileText,
    label: "Extracting & cleaning transcript",
    desc: "Selecting best available captions with language fallback",
  },
  {
    icon: Sparkles,
    label: "Creating timestamped chunks",
    desc: "Segmenting transcript while preserving start/end timestamps",
  },
  {
    icon: Cpu,
    label: "Generating semantic embeddings",
    desc: "Encoding timestamped chunks into multilingual vectors",
  },
  {
    icon: Database,
    label: "Building isolated FAISS vector index",
    desc: "Persisting video-specific searchable index",
  },
];

export function ProcessingStatus({ mode }: ProcessingStatusProps) {
  return (
    <div className="rounded-2xl border border-indigo-500/30 bg-[#0d1322]/90 p-5 sm:p-6 shadow-xl shadow-indigo-950/20">
      <div className="flex items-center gap-3 mb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30">
          <Loader2 className="h-5 w-5 text-indigo-400 animate-spin" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-100">
            {mode === "playlist"
              ? "Processing YouTube Playlist..."
              : "Building Video RAG Workspace..."}
          </h3>
          <p className="text-xs text-slate-400">
            The backend runs all indexing steps in a single request. Larger videos may take 15–45 seconds.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {PIPELINE_STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <div
              key={step.label}
              className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-4 w-4 text-indigo-400 animate-pulse" />
                <span className="text-[10px] font-mono text-slate-500">
                  0{index + 1}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-200">
                {step.label}
              </div>
              <div className="text-[11px] text-slate-400 leading-relaxed">
                {step.desc}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
