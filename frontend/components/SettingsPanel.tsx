"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Globe,
  Loader2,
  RefreshCw,
  Server,
  Sliders,
  Trash2,
  XCircle,
} from "lucide-react";
import { ANSWER_LANGUAGE_OPTIONS } from "@/components/ChatInterface";
import { checkBackendHealth } from "@/lib/api";
import type { SettingsConfig } from "@/types";

interface SettingsPanelProps {
  settings: SettingsConfig;
  onUpdateSettings: (next: SettingsConfig) => void;
  onResetLocalData: () => void;
}

export function SettingsPanel({
  settings,
  onUpdateSettings,
  onResetLocalData,
}: SettingsPanelProps) {
  const [apiUrl, setApiUrl] = useState(settings.apiBaseUrl);
  const [topK, setTopK] = useState(settings.topK);
  const [answerLanguage, setAnswerLanguage] = useState(settings.answerLanguage);
  const [testing, setTesting] = useState(false);
  const [healthInfo, setHealthInfo] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleTestConnection() {
    setTesting(true);
    setHealthInfo(null);
    try {
      const res = await checkBackendHealth(apiUrl.trim());
      setHealthInfo({
        ok: true,
        message: `Connected · Gemini: ${res.gemini_model || "Configured"} · Embeddings: ${
          res.embedding_model || "Default"
        } · Whisper fallback: ${res.whisper_available ? `Ready (${res.whisper_model_size})` : "Not installed"}`,
      });
    } catch (err) {
      setHealthInfo({
        ok: false,
        message:
          err instanceof Error ? err.message : "Could not connect to backend.",
      });
    } finally {
      setTesting(false);
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onUpdateSettings({
      apiBaseUrl: apiUrl.trim() || "http://127.0.0.1:8000",
      topK,
      answerLanguage,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-5 sm:p-6 space-y-6"
      >
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Platform Settings
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure your FastAPI endpoint, multilingual answer language, and retrieval parameters.
          </p>
        </div>

        {/* Backend API URL */}
        <div className="space-y-2">
          <label
            htmlFor="api-url-input"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300"
          >
            <Server className="h-3.5 w-3.5 text-indigo-400" />
            FastAPI Backend URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="api-url-input"
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-200 cursor-pointer"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Test Connection
            </button>
          </div>

          {healthInfo && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                healthInfo.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {healthInfo.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{healthInfo.message}</span>
            </div>
          )}
        </div>

        {/* Default Answer Language */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <label
            htmlFor="answer-lang-select"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300"
          >
            <Globe className="h-3.5 w-3.5 text-indigo-400" />
            Default AI Answer Language
          </label>
          <select
            id="answer-lang-select"
            value={answerLanguage}
            onChange={(e) => setAnswerLanguage(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            {ANSWER_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-400">
            Applies to RAG chat answers, summaries, context guides, quizzes, and flashcards.
          </p>
        </div>

        {/* Top-K Retrieval Slider */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <label
              htmlFor="topk-slider"
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              <Sliders className="h-3.5 w-3.5 text-violet-400" />
              FAISS Retrieved Chunks (Top-K)
            </label>
            <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-mono text-xs text-indigo-300">
              k = {topK}
            </span>
          </div>
          <input
            id="topk-slider"
            type="range"
            min={2}
            max={10}
            value={topK}
            onChange={(e) => setTopK(Number(e.target.value))}
            className="w-full accent-indigo-500"
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
          <span className="text-xs text-emerald-400">
            {savedNotice ? "Settings saved." : ""}
          </span>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </form>

      {/* Local Data Management */}
      <div className="rounded-2xl border border-rose-500/20 bg-[#0d1322] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-100">
            Clear Browser-Local Data
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Clears saved chat history and smart notes stored in localStorage. Backend FAISS workspaces remain intact.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetLocalData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2 text-xs font-medium text-rose-300 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Local Chats & Notes
        </button>
      </div>
    </div>
  );
}
