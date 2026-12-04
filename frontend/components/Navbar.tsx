"use client";

import { Menu, Plus, Wifi, WifiOff } from "lucide-react";
import type { NavSection, VideoInfo } from "@/types";

interface NavbarProps {
  activeSection: NavSection;
  activeVideo: VideoInfo | null;
  backendHealthy: boolean | null;
  onOpenMobileMenu: () => void;
  onNewAnalysis: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  "new-analysis": "New Analysis",
  workspace: "Video Workspace",
  history: "Chat History",
  notes: "Saved Notes",
  learning: "Learning Tools",
  settings: "Settings",
};

export function Navbar({
  activeSection,
  activeVideo,
  backendHealthy,
  onOpenMobileMenu,
  onNewAnalysis,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b14]/85 backdrop-blur-md">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
                {SECTION_LABELS[activeSection]}
              </h1>
              {activeVideo && (
                <span className="hidden md:inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-300 max-w-xs truncate">
                  {activeVideo.title}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            title={
              backendHealthy === true
                ? "FastAPI backend connected"
                : backendHealthy === false
                  ? "Backend unreachable"
                  : "Checking backend connection"
            }
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              backendHealthy === true
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                : backendHealthy === false
                  ? "border-rose-500/25 bg-rose-500/10 text-rose-300"
                  : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            {backendHealthy === false ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            <span>
              {backendHealthy === true
                ? "API Online"
                : backendHealthy === false
                  ? "API Offline"
                  : "Checking API"}
            </span>
          </div>

          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs sm:text-sm font-medium text-white shadow-sm shadow-indigo-500/25 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Video</span>
          </button>
        </div>
      </div>
    </header>
  );
}
