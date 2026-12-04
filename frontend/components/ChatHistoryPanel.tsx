"use client";

import { ArrowUpRight, History, MessageSquare, Trash2 } from "lucide-react";
import type { ChatMessage, VideoWorkspaceSummary } from "@/types";
import { formatDuration, formatRelativeDate } from "@/lib/utils";

interface ChatHistoryPanelProps {
  workspaces: VideoWorkspaceSummary[];
  chatByVideo: Record<string, ChatMessage[]>;
  onOpenWorkspace: (videoId: string) => void;
  onClearVideoChat: (videoId: string) => void;
}

export function ChatHistoryPanel({
  workspaces,
  chatByVideo,
  onOpenWorkspace,
  onClearVideoChat,
}: ChatHistoryPanelProps) {
  const sessions = workspaces.map((ws) => ({
    workspace: ws,
    messages: chatByVideo[ws.video_id] || [],
  }));

  if (sessions.length === 0) {
    return (
      <div className="max-w-4xl mx-auto rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/60 p-12 text-center space-y-3">
        <History className="h-9 w-9 text-slate-600 mx-auto" />
        <h3 className="text-base font-semibold text-slate-200">
          No video sessions yet
        </h3>
        <p className="text-xs sm:text-sm text-slate-400">
          Processed video workspaces and their Q&A conversations appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <h3 className="text-base font-semibold text-slate-100">
          Video Workspaces & Chat Sessions
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Each video maintains its own isolated FAISS index on the backend and chat history in your browser.
        </p>
      </div>

      <div className="space-y-3">
        {sessions.map(({ workspace, messages }) => {
          const lastUserMsg = [...messages]
            .reverse()
            .find((m) => m.role === "user");

          return (
            <div
              key={workspace.video_id}
              className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-100 truncate">
                    {workspace.title}
                  </h4>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {messages.length} msgs
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span>{workspace.channel || "YouTube"}</span>
                  <span>·</span>
                  <span>{formatDuration(workspace.duration)}</span>
                  <span>·</span>
                  <span>{workspace.chunk_count} chunks</span>
                  {workspace.processed_at && (
                    <>
                      <span>·</span>
                      <span>{formatRelativeDate(workspace.processed_at)}</span>
                    </>
                  )}
                </div>

                {lastUserMsg && (
                  <p className="text-xs text-slate-400 italic truncate pt-0.5">
                    <MessageSquare className="inline h-3 w-3 mr-1 text-indigo-400" />
                    Last asked: &ldquo;{lastUserMsg.content}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onClearVideoChat(workspace.video_id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs text-slate-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Chat
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenWorkspace(workspace.video_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Open
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
