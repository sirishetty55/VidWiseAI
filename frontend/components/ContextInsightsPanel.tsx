"use client";

import {
  AlertCircle,
  AlertTriangle,
  ChefHat,
  Clock,
  Code2,
  Compass,
  Download,
  Dumbbell,
  Film,
  GraduationCap,
  Loader2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ContextInsightsResponse, VideoCategoryKey } from "@/types";
import { downloadTextFile, formatTimestamp, slugifyFilename } from "@/lib/utils";

interface ContextInsightsPanelProps {
  videoId: string | null;
  videoTitle: string;
  category: VideoCategoryKey;
  insights: ContextInsightsResponse | null;
  loading: boolean;
  error: string | null;
  onGenerate: (forceRegenerate?: boolean) => Promise<void>;
  onSeekTo: (seconds: number) => void;
}

function asArray<T = Record<string, unknown>>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function asStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((x) => String(x)) : [];
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : fallback;
}

function TimestampBtn({
  seconds,
  onSeekTo,
}: {
  seconds: unknown;
  onSeekTo: (s: number) => void;
}) {
  if (typeof seconds !== "number" || Number.isNaN(seconds)) return null;
  return (
    <button
      type="button"
      onClick={() => onSeekTo(seconds)}
      className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/25 px-2 py-0.5 font-mono text-[11px] text-indigo-300 cursor-pointer shrink-0"
    >
      <Clock className="h-3 w-3" />
      {formatTimestamp(seconds)}
    </button>
  );
}

const CATEGORY_ICONS: Record<
  VideoCategoryKey,
  React.ComponentType<{ className?: string }>
> = {
  educational: GraduationCap,
  programming: Code2,
  cooking: ChefHat,
  travel: Compass,
  fitness: Dumbbell,
  documentary: Film,
  product_review: ShoppingBag,
  entertainment: Sparkles,
};

export function ContextInsightsPanel({
  videoId,
  videoTitle,
  category,
  insights,
  loading,
  error,
  onGenerate,
  onSeekTo,
}: ContextInsightsPanelProps) {
  if (!videoId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/60 p-10 text-center text-sm text-slate-400">
        Process or select a video first to generate category-tailored insights.
      </div>
    );
  }

  const Icon = CATEGORY_ICONS[category] || Sparkles;
  const data = (insights?.data || {}) as Record<string, unknown>;

  function handleExportMarkdown() {
    if (!insights) return;
    const content = `# ${videoTitle} — ${insights.category_label}\n\n\`\`\`json\n${JSON.stringify(insights.data, null, 2)}\n\`\`\`\n`;
    downloadTextFile(
      `${slugifyFilename(videoTitle)}-${insights.category}.md`,
      content,
      "text/markdown;charset=utf-8"
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              {insights?.category_label || "Context-Aware Video Guide"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Tailored extraction grounded strictly in the transcript. Missing details are never invented.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {insights && (
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => onGenerate(Boolean(insights))}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : insights ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {loading
                ? "Extracting..."
                : insights
                  ? "Regenerate"
                  : "Generate Guide"}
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
            Extracting structured {category.replace("_", " ")} insights from transcript...
          </p>
        </div>
      )}

      {!loading && insights && (
        <div className="space-y-5">
          {/* Overview when present */}
          {asString(data.overview) && (
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
              <p className="text-sm text-slate-200 leading-relaxed">
                {asString(data.overview)}
              </p>
            </div>
          )}

          {/* COOKING / RECIPE */}
          {insights.category === "cooking" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-amber-500/25 bg-[#0d1322] p-5 space-y-4">
                <h4 className="text-lg font-semibold text-amber-200">
                  {asString(data.recipe_title, videoTitle)}
                </h4>

                {Boolean(
                  data.prep_and_cook_times &&
                    typeof data.prep_and_cook_times === "object"
                ) && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {Object.entries(
                        data.prep_and_cook_times as Record<string, unknown>
                      ).map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"
                        >
                          <div className="text-[11px] uppercase tracking-wider text-slate-400">
                            {k.replace(/_/g, " ")}
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-100">
                            {String(v || "unspecified")}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-5 rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Ingredients
                  </h4>
                  <ul className="space-y-2">
                    {asArray(data.ingredients).map((ing, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-2 text-xs sm:text-sm border-b border-slate-800/60 pb-1.5"
                      >
                        <span className="text-slate-200">
                          {asString(ing.item)}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs ${
                            asString(ing.quantity).toLowerCase() === "unspecified"
                              ? "bg-slate-800 text-slate-400 italic"
                              : "bg-indigo-500/15 text-indigo-300 font-medium"
                          }`}
                        >
                          {asString(ing.quantity, "unspecified")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-7 rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Preparation Steps
                  </h4>
                  <ol className="space-y-3">
                    {asArray(data.preparation_steps).map((step, i) => (
                      <li
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300 mt-0.5">
                            {String(step.step_number ?? i + 1)}
                          </span>
                          <span className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                            {asString(step.instruction)}
                          </span>
                        </div>
                        <TimestampBtn
                          seconds={step.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {asStringArray(data.equipment).length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-4 space-y-2">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Equipment
                    </h5>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {asStringArray(data.equipment).map((eq, i) => (
                        <li key={i}>{eq}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {asStringArray(data.tips_and_warnings).length > 0 && (
                  <div className="rounded-2xl border border-amber-500/20 bg-[#0d1322] p-4 space-y-2">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Tips & Warnings
                    </h5>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {asStringArray(data.tips_and_warnings).map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {asStringArray(data.recipe_notes).length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-4 space-y-2">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Recipe Notes
                    </h5>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {asStringArray(data.recipe_notes).map((note, i) => (
                        <li key={i}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PROGRAMMING / TECHNICAL */}
          {insights.category === "programming" && (
            <div className="space-y-5">
              {asStringArray(data.tools_and_technologies).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <Wrench className="h-4 w-4 text-indigo-400" />
                    Tools & Technologies Mentioned
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {asStringArray(data.tools_and_technologies).map((tool) => (
                      <span
                        key={tool}
                        className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-200"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {asArray(data.technical_concepts).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Technical Concepts
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {asArray(data.technical_concepts).map((item, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-indigo-300">
                            {asString(item.concept)}
                          </span>
                          <TimestampBtn
                            seconds={item.timestamp_seconds}
                            onSeekTo={onSeekTo}
                          />
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {asString(item.explanation)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asArray(data.practical_steps).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Practical Implementation Steps
                  </h4>
                  <ol className="space-y-2.5">
                    {asArray(data.practical_steps).map((s, i) => (
                      <li
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-200">
                          <span className="font-semibold text-slate-100">
                            {i + 1}. {asString(s.step)}:
                          </span>{" "}
                          {asString(s.detail)}
                        </div>
                        <TimestampBtn
                          seconds={s.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {asArray(data.code_snippets).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Transcript-Supported Code Snippets
                  </h4>
                  <div className="space-y-3">
                    {asArray(data.code_snippets).map((snip, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden"
                      >
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 text-xs text-slate-300">
                          <span>{asString(snip.title, "Code Snippet")}</span>
                          <TimestampBtn
                            seconds={snip.timestamp_seconds}
                            onSeekTo={onSeekTo}
                          />
                        </div>
                        <pre className="p-3.5 text-xs text-indigo-200 overflow-x-auto font-mono">
                          <code>{asString(snip.code)}</code>
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asArray(data.interview_questions).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Optional Interview Questions
                  </h4>
                  <div className="space-y-2.5">
                    {asArray(data.interview_questions).map((iq, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-1"
                      >
                        <p className="text-sm font-medium text-slate-100">
                          {asString(iq.question)}
                        </p>
                        <p className="text-xs text-slate-400">
                          Hint: {asString(iq.hint)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* EDUCATIONAL / ACADEMIC */}
          {insights.category === "educational" && (
            <div className="space-y-5">
              {asArray(data.core_concepts).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Core Concepts
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {asArray(data.core_concepts).map((c, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-indigo-300">
                            {asString(c.name)}
                          </span>
                          <TimestampBtn
                            seconds={c.timestamp_seconds}
                            onSeekTo={onSeekTo}
                          />
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {asString(c.explanation)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asArray(data.important_definitions).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Important Definitions
                  </h4>
                  <div className="space-y-2">
                    {asArray(data.important_definitions).map((def, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-300">
                          <strong className="text-slate-100">
                            {asString(def.term)}:
                          </strong>{" "}
                          {asString(def.definition)}
                        </div>
                        <TimestampBtn
                          seconds={def.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asStringArray(data.key_takeaways).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Key Takeaways
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-5">
                    {asStringArray(data.key_takeaways).map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* FITNESS / WORKOUT */}
          {insights.category === "fitness" && (
            <div className="space-y-5">
              {asArray(data.exercises).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Exercises & Structure
                  </h4>
                  <div className="space-y-2.5">
                    {asArray(data.exercises).map((ex, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-emerald-300">
                            {asString(ex.name)}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                              {asString(ex.sets_reps_duration, "unspecified")}
                            </span>
                            <TimestampBtn
                              seconds={ex.timestamp_seconds}
                              onSeekTo={onSeekTo}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {asString(ex.instructions)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {asStringArray(data.equipment).length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-4 space-y-2">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Equipment
                    </h5>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {asStringArray(data.equipment).map((eq, i) => (
                        <li key={i}>{eq}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {asStringArray(data.precautions).length > 0 && (
                  <div className="rounded-2xl border border-amber-500/20 bg-[#0d1322] p-4 space-y-2">
                    <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Speaker Precautions & Form Cues
                    </h5>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {asStringArray(data.precautions).map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TRAVEL / VLOG */}
          {insights.category === "travel" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {asStringArray(data.places_mentioned).length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                    <h4 className="text-sm font-semibold text-slate-100">
                      Places Mentioned
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {asStringArray(data.places_mentioned).map((pl) => (
                        <span
                          key={pl}
                          className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs text-sky-200"
                        >
                          {pl}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {asStringArray(data.activities).length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                    <h4 className="text-sm font-semibold text-slate-100">
                      Activities
                    </h4>
                    <ul className="space-y-1 text-xs sm:text-sm text-slate-300 list-disc pl-4">
                      {asStringArray(data.activities).map((act, i) => (
                        <li key={i}>{act}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {asArray(data.itinerary_summary).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Itinerary-Style Breakdown
                  </h4>
                  <div className="space-y-2.5">
                    {asArray(data.itinerary_summary).map((it, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-300">
                          <strong className="text-indigo-300">
                            {asString(it.stage)}:
                          </strong>{" "}
                          {asString(it.description)}
                        </div>
                        <TimestampBtn
                          seconds={it.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asArray(data.timestamped_highlights).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Timestamped Highlights
                  </h4>
                  <div className="space-y-2">
                    {asArray(data.timestamped_highlights).map((hl, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-300">
                          <strong className="text-slate-100">
                            {asString(hl.title)}:
                          </strong>{" "}
                          {asString(hl.detail)}
                        </div>
                        <TimestampBtn
                          seconds={hl.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DOCUMENTARY / INFORMATIONAL */}
          {insights.category === "documentary" && (
            <div className="space-y-5">
              {asStringArray(data.important_people_and_entities).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Key People & Entities
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {asStringArray(data.important_people_and_entities).map(
                      (p) => (
                        <span
                          key={p}
                          className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-200"
                        >
                          {p}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}

              {asArray(data.timeline).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Timeline of Events
                  </h4>
                  <div className="space-y-2.5">
                    {asArray(data.timeline).map((ev, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-300">
                          <strong className="text-indigo-300">
                            {asString(ev.time_or_era)}:
                          </strong>{" "}
                          {asString(ev.event)}
                        </div>
                        <TimestampBtn
                          seconds={ev.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asStringArray(data.key_facts).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Key Facts
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-5">
                    {asStringArray(data.key_facts).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* PRODUCT REVIEW */}
          {insights.category === "product_review" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-emerald-500/25 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-emerald-300">
                    Pros Stated by Speaker
                  </h4>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300 list-disc pl-4">
                    {asStringArray(data.pros).map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-rose-500/25 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-rose-300">
                    Cons & Limitations Stated
                  </h4>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300 list-disc pl-4">
                    {asStringArray(data.cons).map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {asStringArray(data.features_discussed).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Features Discussed
                  </h4>
                  <ul className="space-y-1 text-xs sm:text-sm text-slate-300 list-disc pl-4">
                    {asStringArray(data.features_discussed).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {asStringArray(data.purchase_considerations).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Purchase Considerations
                  </h4>
                  <ul className="space-y-1 text-xs sm:text-sm text-slate-300 list-disc pl-4">
                    {asStringArray(data.purchase_considerations).map((pc, i) => (
                      <li key={i}>{pc}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* ENTERTAINMENT / GENERAL */}
          {insights.category === "entertainment" && (
            <div className="space-y-5">
              {asArray(data.highlights).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Highlights
                  </h4>
                  <div className="space-y-2">
                    {asArray(data.highlights).map((hl, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                      >
                        <div className="text-xs sm:text-sm text-slate-300">
                          <strong className="text-slate-100">
                            {asString(hl.title)}:
                          </strong>{" "}
                          {asString(hl.detail)}
                        </div>
                        <TimestampBtn
                          seconds={hl.timestamp_seconds}
                          onSeekTo={onSeekTo}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {asStringArray(data.topics_discussed).length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-[#0d1322] p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Topics Discussed
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {asStringArray(data.topics_discussed).map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-200"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
