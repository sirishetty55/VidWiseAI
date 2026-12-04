"use client";

import {
  GraduationCap,
  History,
  Layers,
  MonitorPlay,
  PlusCircle,
  Settings,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import type { NavSection, VideoWorkspaceSummary } from "@/types";
import { formatDuration } from "@/lib/utils";

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  workspaces: VideoWorkspaceSummary[];
  activeVideoId: string | null;
  onSelectWorkspace: (videoId: string) => void;
  onDeleteWorkspace: (videoId: string) => void;
  notesCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "new-analysis", label: "New Analysis", icon: PlusCircle },
  { id: "workspace", label: "Video Workspace", icon: MonitorPlay },
  { id: "history", label: "Chat History", icon: History },
  { id: "notes", label: "Saved Notes", icon: StickyNote },
  { id: "learning", label: "Learning Tools", icon: GraduationCap },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  workspaces,
  activeVideoId,
  onSelectWorkspace,
  onDeleteWorkspace,
  notesCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#0a0f1d] border-r border-slate-800/80 text-slate-200">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/70">
        <button
          type="button"
          onClick={() => {
            onSelectSection("new-analysis");
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left group cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-100 group-hover:text-white">
              VidWiseAI
            </div>
            <div className="text-[11px] text-slate-400">
              YouTube RAG Studio
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Nav */}
      <nav aria-label="Primary Navigation" className="px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? "text-indigo-400" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.id === "notes" && notesCount > 0 && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                  {notesCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Isolated Video Workspaces */}
      <div className="flex-1 min-h-0 flex flex-col border-t border-slate-800/70 px-3 pt-4 pb-3">
        <div className="flex items-center justify-between px-2 mb-2.5">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            Workspaces ({workspaces.length})
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          {workspaces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 px-3 py-4 text-center text-xs text-slate-500">
              Processed videos appear here as isolated FAISS workspaces.
            </div>
          ) : (
            workspaces.map((ws) => {
              const selected = ws.video_id === activeVideoId;
              return (
                <div
                  key={ws.video_id}
                  className={`group flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                    selected
                      ? "bg-slate-800/80 border-indigo-500/40 text-slate-100"
                      : "bg-slate-900/40 border-slate-800/60 text-slate-300 hover:bg-slate-800/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectWorkspace(ws.video_id);
                      onCloseMobile();
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p className="truncate text-xs font-medium text-slate-200">
                      {ws.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {ws.chunk_count} chunks · {formatDuration(ws.duration)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteWorkspace(ws.video_id);
                    }}
                    title="Delete workspace"
                    aria-label={`Delete workspace ${ws.title}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-md p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed rail */}
      <aside className="hidden lg:block lg:w-72 lg:shrink-0 h-screen sticky top-0">
        {sidebarBody}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
}
