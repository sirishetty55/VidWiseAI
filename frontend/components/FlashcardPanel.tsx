"use client";

import { useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Loader2,
  RotateCw,
  Sparkles,
} from "lucide-react";
import type { Flashcard } from "@/types";
import { formatTimestamp } from "@/lib/utils";

interface FlashcardPanelProps {
  videoId: string | null;
  flashcards: Flashcard[];
  loading: boolean;
  error: string | null;
  onGenerateFlashcards: (numCards: number) => Promise<void>;
  onSeekTo?: (seconds: number) => void;
}

export function FlashcardPanel({
  videoId,
  flashcards,
  loading,
  error,
  onGenerateFlashcards,
  onSeekTo,
}: FlashcardPanelProps) {
  const [numCards, setNumCards] = useState(8);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (!videoId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/60 p-10 text-center text-sm text-slate-400">
        Process or select a video first to generate study flashcards.
      </div>
    );
  }

  async function handleGenerate() {
    setCurrentIndex(0);
    setFlipped(false);
    await onGenerateFlashcards(numCards);
  }

  const safeIndex = Math.min(currentIndex, Math.max(0, flashcards.length - 1));
  const currentCard = flashcards[safeIndex];
  const progressPct =
    flashcards.length > 0 ? ((safeIndex + 1) / flashcards.length) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Active Recall Flashcards
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Click a card to flip between prompt and transcript-grounded answer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Cards:</span>
            <select
              value={numCards}
              disabled={loading}
              onChange={(e) => setNumCards(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              {[5, 8, 12, 15].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {loading
                ? "Generating Cards..."
                : flashcards.length > 0
                  ? "Regenerate Cards"
                  : "Generate Flashcards"}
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

      {loading && (
        <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-10 text-center space-y-3">
          <Loader2 className="h-7 w-7 text-indigo-400 animate-spin mx-auto" />
          <p className="text-sm text-slate-300">
            Extracting key concepts into active-recall flashcards...
          </p>
        </div>
      )}

      {!loading && currentCard && (
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-indigo-400" />
                Card {safeIndex + 1} of {flashcards.length}
              </span>
              <span>{Math.round(progressPct)}% reviewed</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Card Surface */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((prev) => !prev)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                setFlipped((prev) => !prev);
              }
            }}
            aria-label={flipped ? "Show question side" : "Show answer side"}
            className={`min-h-[280px] rounded-2xl border p-6 sm:p-8 flex flex-col justify-between transition-all cursor-pointer select-none shadow-2xl ${
              flipped
                ? "border-violet-500/40 bg-gradient-to-br from-[#131b33] to-[#1a1435]"
                : "border-indigo-500/30 bg-gradient-to-br from-[#0d1322] to-[#111930]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-0.5 text-[11px] font-medium text-indigo-300">
                {currentCard.concept}
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {flipped ? "Answer" : "Question"}
              </span>
            </div>

            <div className="py-6 text-center">
              <p
                className={`${
                  flipped
                    ? "text-sm sm:text-base text-slate-200 leading-relaxed"
                    : "text-lg sm:text-xl font-semibold text-slate-100 leading-snug"
                }`}
              >
                {flipped ? currentCard.back : currentCard.front}
              </p>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <RotateCw className="h-3.5 w-3.5" />
                Click card to flip
              </span>
              {currentCard.timestamp_seconds !== null &&
                currentCard.timestamp_seconds !== undefined &&
                onSeekTo && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeekTo(currentCard.timestamp_seconds!);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/80 hover:border-indigo-500/40 px-2 py-0.5 font-mono text-[11px] text-indigo-300 cursor-pointer"
                  >
                    <Clock className="h-3 w-3" />
                    {formatTimestamp(currentCard.timestamp_seconds)}
                  </button>
                )}
            </div>
          </div>

          {/* Prev / Next Navigation */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => {
                setCurrentIndex((i) => Math.max(0, i - 1));
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-medium text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <button
              type="button"
              onClick={() => setFlipped((prev) => !prev)}
              className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-4 py-2 text-xs sm:text-sm font-medium text-indigo-300 cursor-pointer"
            >
              {flipped ? "Show Prompt" : "Reveal Answer"}
            </button>

            <button
              type="button"
              disabled={safeIndex >= flashcards.length - 1}
              onClick={() => {
                setCurrentIndex((i) => Math.min(flashcards.length - 1, i + 1));
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-medium text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
