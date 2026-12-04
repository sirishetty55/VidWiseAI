"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Lightbulb,
  Loader2,
  NotebookPen,
  User,
} from "lucide-react";
import type { ChatMessage } from "@/types";
import { formatTimestamp } from "@/lib/utils";

interface MessageBubbleProps {
  message: ChatMessage;
  onSeekTo: (seconds: number) => void;
  onSaveToNotes: (message: ChatMessage) => void;
  onExplainSimply: (message: ChatMessage) => Promise<void>;
  simplifyingId: string | null;
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}

export function MessageBubble({
  message,
  onSeekTo,
  onSaveToNotes,
  onExplainSimply,
  simplifyingId,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const isUser = message.role === "user";
  const isSimplifying = simplifyingId === message.id;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  function handleSaveNote() {
    onSaveToNotes(message);
    setSavedNote(true);
    setTimeout(() => setSavedNote(false), 2000);
  }

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm bg-indigo-600/90 px-4 py-3 text-sm text-white shadow-md shadow-indigo-950/30">
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 mt-0.5">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start gap-2.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border mt-0.5 ${
          message.isError
            ? "bg-rose-500/15 border-rose-500/30 text-rose-400"
            : "bg-violet-500/15 border-violet-500/30 text-violet-300"
        }`}
      >
        {message.isError ? (
          <AlertTriangle className="h-4 w-4" />
        ) : (
          <Bot className="h-4 w-4" />
        )}
      </div>

      <div
        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl rounded-tl-sm border px-4 py-3.5 space-y-3 ${
          message.isError
            ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
            : "border-slate-800/90 bg-slate-900/80 text-slate-200"
        }`}
      >
        <MarkdownContent content={message.content} />

        {/* Clickable Timestamp Badges */}
        {!message.isError &&
          message.timestamps &&
          message.timestamps.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-400 mr-1 inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Jump to:
              </span>
              {message.timestamps.slice(0, 5).map((ts) => (
                <button
                  key={ts}
                  type="button"
                  onClick={() => onSeekTo(ts)}
                  className="rounded-md border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/25 px-2 py-0.5 font-mono text-[11px] text-indigo-300 transition-colors cursor-pointer"
                >
                  {formatTimestamp(ts)}
                </button>
              ))}
            </div>
          )}

        {/* Simplified Explanation Drawer */}
        {message.simplifiedContent && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Lightbulb className="h-3.5 w-3.5" />
              Beginner-Friendly Explanation
            </div>
            <MarkdownContent content={message.simplifiedContent} />
          </div>
        )}

        {/* Retrieved Sources Accordion */}
        {!message.isError && message.sources && message.sources.length > 0 && (
          <div className="pt-1 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowSources((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showSources ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                Retrieved transcript sources ({message.sources.length})
              </span>
            </button>

            {showSources && (
              <div className="mt-2.5 space-y-2">
                {message.sources.map((src, i) => (
                  <div
                    key={`${src.chunk_index}-${i}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSeekTo(src.start)}
                        className="font-mono text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                      >
                        {formatTimestamp(src.start)} – {formatTimestamp(src.end)}
                      </button>
                      <span className="text-[11px] text-slate-500">
                        Similarity {(src.score * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      {src.text_preview}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Toolbar */}
        {!message.isError && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveNote}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 transition-colors cursor-pointer"
            >
              {savedNote ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <NotebookPen className="h-3 w-3" />
              )}
              <span>{savedNote ? "Saved to Notes" : "Save Note"}</span>
            </button>

            {!message.simplifiedContent && (
              <button
                type="button"
                disabled={isSimplifying}
                onClick={() => onExplainSimply(message)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 text-[11px] text-amber-300 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSimplifying ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Lightbulb className="h-3 w-3" />
                )}
                <span>
                  {isSimplifying ? "Simplifying..." : "Explain Simply"}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
