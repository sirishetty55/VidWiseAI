"use client";

import { useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { QuizQuestion } from "@/types";
import { formatTimestamp } from "@/lib/utils";

interface QuizPanelProps {
  videoId: string | null;
  questions: QuizQuestion[];
  loading: boolean;
  error: string | null;
  onGenerateQuiz: (numQuestions: number) => Promise<void>;
  onSeekTo?: (seconds: number) => void;
}

export function QuizPanel({
  videoId,
  questions,
  loading,
  error,
  onGenerateQuiz,
  onSeekTo,
}: QuizPanelProps) {
  const [numQuestions, setNumQuestions] = useState(5);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!videoId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/60 p-10 text-center text-sm text-slate-400">
        Process or select a video first to generate a transcript-grounded quiz.
      </div>
    );
  }

  async function handleGenerate() {
    setAnswers({});
    setSubmitted(false);
    await onGenerateQuiz(numQuestions);
  }

  function handleRetry() {
    setAnswers({});
    setSubmitted(false);
  }

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.reduce(
    (acc, q, idx) => (answers[idx] === q.correct_index ? acc + 1 : acc),
    0
  );
  const scorePercent =
    questions.length > 0
      ? Math.round((correctCount / questions.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Interactive Quiz Generator
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Test your comprehension with multiple-choice questions derived from the transcript.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Questions:</span>
            <select
              value={numQuestions}
              disabled={loading}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              {[3, 5, 7, 10].map((n) => (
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
                ? "Building Quiz..."
                : questions.length > 0
                  ? "Regenerate Quiz"
                  : "Generate Quiz"}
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
            Crafting quiz questions and explanations from the video transcript...
          </p>
        </div>
      )}

      {/* Results Banner */}
      {submitted && questions.length > 0 && !loading && (
        <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/15 to-violet-500/15 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-100">
                Score: {correctCount} / {questions.length} ({scorePercent}%)
              </div>
              <p className="text-xs text-slate-300">
                {scorePercent >= 80
                  ? "Excellent mastery of the material!"
                  : scorePercent >= 50
                    ? "Solid understanding — review the explanations below."
                    : "Review the explanations and revisit the video timestamps."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Quiz
          </button>
        </div>
      )}

      {/* Questions */}
      {!loading && questions.length > 0 && (
        <div className="space-y-4">
          {questions.map((q, qIdx) => {
            const selected = answers[qIdx];
            return (
              <div
                key={qIdx}
                className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-xs font-semibold text-indigo-300">
                      {qIdx + 1}
                    </span>
                    <h4 className="text-sm sm:text-base font-medium text-slate-100 leading-snug">
                      {q.question}
                    </h4>
                  </div>

                  {q.timestamp_seconds !== null &&
                    q.timestamp_seconds !== undefined &&
                    onSeekTo && (
                      <button
                        type="button"
                        onClick={() => onSeekTo(q.timestamp_seconds!)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 hover:border-indigo-500/40 px-2 py-1 font-mono text-[11px] text-indigo-300 cursor-pointer"
                      >
                        <Clock className="h-3 w-3" />
                        {formatTimestamp(q.timestamp_seconds)}
                      </button>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-2 pl-0 sm:pl-8">
                  {q.options.map((option, optIdx) => {
                    const isSelected = selected === optIdx;
                    const isCorrectOption = q.correct_index === optIdx;

                    let styleClass =
                      "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70";
                    if (submitted) {
                      if (isCorrectOption) {
                        styleClass =
                          "border-emerald-500/50 bg-emerald-500/10 text-emerald-200";
                      } else if (isSelected && !isCorrectOption) {
                        styleClass =
                          "border-rose-500/50 bg-rose-500/10 text-rose-200";
                      } else {
                        styleClass =
                          "border-slate-800/60 bg-slate-950/40 text-slate-500";
                      }
                    } else if (isSelected) {
                      styleClass =
                        "border-indigo-500 bg-indigo-500/15 text-indigo-100";
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                        }
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${styleClass} ${
                          submitted ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="font-mono text-xs opacity-70">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <span>{option}</span>
                        </span>

                        {submitted && isCorrectOption && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        )}
                        {submitted && isSelected && !isCorrectOption && (
                          <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && q.explanation && (
                  <div className="sm:ml-8 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300 leading-relaxed">
                    <span className="font-semibold text-indigo-300">
                      Explanation:{" "}
                    </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0d1322] p-4">
              <span className="text-xs text-slate-400">
                Answered {answeredCount} of {questions.length} questions
              </span>
              <button
                type="button"
                disabled={answeredCount === 0}
                onClick={() => setSubmitted(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
                Check Answers
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
