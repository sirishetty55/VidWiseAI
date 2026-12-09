"use client";

import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  Save,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import type { SmartNote, VideoInfo } from "@/types";
import {
  downloadTextFile,
  formatRelativeDate,
  notesToMarkdown,
  notesToPlainText,
  slugifyFilename,
} from "@/lib/utils";

interface NotesPanelProps {
  notes: SmartNote[];
  activeVideo: VideoInfo | null;
  onCreateNote: (input: { title: string; content: string }) => void;
  onUpdateNote: (id: string, title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
  onOpenVideoWorkspace?: (videoId: string) => void;
}

export function NotesPanel({
  notes,
  activeVideo,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onOpenVideoWorkspace,
}: NotesPanelProps) {
  const [filterMode, setFilterMode] = useState<"current" | "all">(
    activeVideo ? "current" : "all"
  );
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleNotes = useMemo(() => {
    if (filterMode === "current" && activeVideo) {
      return notes.filter((n) => n.videoId === activeVideo.video_id);
    }
    return notes;
  }, [notes, filterMode, activeVideo]);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVideo || !newContent.trim()) return;
    onCreateNote({
      title: newTitle.trim() || "Study Note",
      content: newContent.trim(),
    });
    setNewTitle("");
    setNewContent("");
  }

  function startEdit(note: SmartNote) {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
  }

  function saveEdit(id: string) {
    if (!editContent.trim()) return;
    onUpdateNote(id, editTitle.trim() || "Study Note", editContent.trim());
    setEditingId(null);
  }

  async function handleCopy(note: SmartNote) {
    try {
      await navigator.clipboard.writeText(`${note.title}\n\n${note.content}`);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Smart Study Notes
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Capture notes from AI responses or write your own. Stored locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeVideo && (
            <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setFilterMode("current")}
                className={`rounded-lg px-3 py-1 font-medium cursor-pointer ${
                  filterMode === "current"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Current Video
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`rounded-lg px-3 py-1 font-medium cursor-pointer ${
                  filterMode === "all"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                All Notes ({notes.length})
              </button>
            </div>
          )}

          {visibleNotes.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${slugifyFilename(activeVideo?.title || "vidwise")}-notes.md`,
                    notesToMarkdown(visibleNotes),
                    "text/markdown;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                .MD
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${slugifyFilename(activeVideo?.title || "vidwise")}-notes.txt`,
                    notesToPlainText(visibleNotes)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                .TXT
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Note Form */}
      {activeVideo ? (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Add Note for: {activeVideo.title}
            </span>
          </div>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Note title (optional)..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <textarea
            rows={3}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Write key insights, formulas, or reminders..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!newContent.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Save Note
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 text-xs text-slate-400">
          Process or select a video workspace to create new video-linked notes.
        </div>
      )}

      {/* Notes List */}
      {visibleNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/50 p-10 text-center space-y-2">
          <StickyNote className="h-8 w-8 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-400">
            No saved notes yet. Click &ldquo;Save Note&rdquo; on any AI response or write one above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleNotes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <div
                key={note.id}
                className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 flex flex-col justify-between gap-4"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <textarea
                      rows={4}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(note.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-100">
                          {note.title}
                        </h4>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {formatRelativeDate(note.updatedAt)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenVideoWorkspace?.(note.videoId)}
                        className="text-[11px] text-indigo-400 hover:text-indigo-300 text-left line-clamp-1 cursor-pointer"
                      >
                        {note.videoTitle}
                      </button>

                      <div className="markdown-body pt-1">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {note.content}
                        </ReactMarkdown>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => handleCopy(note)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                      >
                        {copiedId === note.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedId === note.id ? "Copied" : "Copy"}
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
