"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Globe,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { MessageBubble } from "@/components/MessageBubble";
import type { ChatMessage } from "@/types";

export const ANSWER_LANGUAGE_OPTIONS = [
  { value: "original", label: "Original Video Language" },
  { value: "en", label: "English" },
  { value: "auto", label: "Match Question Language" },
  { value: "Hindi", label: "Hindi" },
  { value: "Spanish", label: "Spanish" },
  { value: "French", label: "French" },
  { value: "German", label: "German" },
  { value: "Japanese", label: "Japanese" },
  { value: "Portuguese", label: "Portuguese" },
  { value: "Arabic", label: "Arabic" },
  { value: "Chinese", label: "Chinese" },
];

interface ChatInterfaceProps {
  videoId: string | null;
  videoTitle: string;
  messages: ChatMessage[];
  suggestedQuestions: string[];
  answerLanguage: string;
  onChangeAnswerLanguage: (lang: string) => void;
  asking: boolean;
  simplifyingId: string | null;
  onSendQuestion: (question: string) => Promise<void>;
  onClearChat: () => void;
  onNewAnalysis: () => void;
  onSeekTo: (seconds: number) => void;
  onSaveToNotes: (message: ChatMessage) => void;
  onExplainSimply: (message: ChatMessage) => Promise<void>;
}

export function ChatInterface({
  videoId,
  videoTitle,
  messages,
  suggestedQuestions,
  answerLanguage,
  onChangeAnswerLanguage,
  asking,
  simplifyingId,
  onSendQuestion,
  onClearChat,
  onNewAnalysis,
  onSeekTo,
  onSaveToNotes,
  onExplainSimply,
}: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  async function handleSend(text?: string) {
    const query = (text ?? input).trim();
    if (!query || !videoId || asking) return;
    if (!text) setInput("");
    await onSendQuestion(query);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex flex-col h-[640px] lg:h-[calc(100vh-140px)] rounded-2xl border border-slate-800/90 bg-[#0d1322] overflow-hidden shadow-xl shadow-black/30">
      {/* Chat Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 shrink-0">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 truncate">
              AI Video Research Assistant
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Grounded in: {videoTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1">
            <Globe className="h-3 w-3 text-indigo-400" />
            <select
              aria-label="Answer language"
              value={answerLanguage}
              onChange={(e) => onChangeAnswerLanguage(e.target.value)}
              className="bg-transparent text-[11px] text-slate-200 focus:outline-none"
            >
              {ANSWER_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-slate-900">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 cursor-pointer"
              title="Clear conversation for this video"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-2.5 py-1.5 text-xs font-medium text-indigo-300 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Analysis</span>
          </button>
        </div>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-5 py-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-slate-100">
                Ask anything about this video
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Your questions are embedded, matched against this video&apos;s isolated FAISS index, and answered by Gemini with timestamp citations.
              </p>
            </div>

            {suggestedQuestions.length > 0 && (
              <div className="w-full space-y-2 text-left">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
                  Suggested questions from transcript
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {suggestedQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={asking || !videoId}
                      onClick={() => handleSend(q)}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 hover:border-indigo-500/40 hover:bg-slate-800/70 px-3.5 py-2.5 text-xs text-slate-200 text-left transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onSeekTo={onSeekTo}
                onSaveToNotes={onSaveToNotes}
                onExplainSimply={onExplainSimply}
                simplifyingId={simplifyingId}
              />
            ))}

            {asking && (
              <div className="flex items-center gap-2.5 text-xs text-slate-400">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                  Searching FAISS chunks and generating grounded response...
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Suggested quick chips when conversation is active */}
      {messages.length > 0 && suggestedQuestions.length > 0 && (
        <div className="px-4 py-2 border-t border-slate-800/60 bg-slate-950/30 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] text-slate-500 shrink-0">Try:</span>
          {suggestedQuestions.slice(0, 3).map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => handleSend(q)}
              className="shrink-0 rounded-full border border-slate-800 bg-slate-900 hover:border-indigo-500/40 px-3 py-1 text-[11px] text-slate-300 hover:text-indigo-200 transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <div className="p-3 sm:p-4 border-t border-slate-800/80 bg-slate-950/50">
        <div className="flex items-end gap-2.5">
          <textarea
            rows={1}
            value={input}
            disabled={!videoId || asking}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              videoId
                ? "Ask a question about the video... (Enter to send, Shift+Enter for new line)"
                : "Process a video first to start chatting..."
            }
            aria-label="Ask a question about the processed video"
            className="flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50 max-h-32"
          />

          <button
            type="button"
            onClick={() => handleSend()}
            disabled={!videoId || asking || !input.trim()}
            aria-label="Send question"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {asking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
