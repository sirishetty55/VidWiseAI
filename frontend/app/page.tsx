"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  FileQuestion,
  Globe,
  Layers,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { ChatHistoryPanel } from "@/components/ChatHistoryPanel";
import {
  ANSWER_LANGUAGE_OPTIONS,
  ChatInterface,
} from "@/components/ChatInterface";
import { ContextInsightsPanel } from "@/components/ContextInsightsPanel";
import { FlashcardPanel } from "@/components/FlashcardPanel";
import { Navbar } from "@/components/Navbar";
import { NotesPanel } from "@/components/NotesPanel";
import { QuizPanel } from "@/components/QuizPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { Sidebar } from "@/components/Sidebar";
import { SummaryPanel } from "@/components/SummaryPanel";
import { VideoInput } from "@/components/VideoInput";
import { VideoPreview } from "@/components/VideoPreview";
import {
  ApiError,
  askVideoQuestion,
  checkBackendHealth,
  DEFAULT_API_BASE_URL,
  deleteWorkspace,
  explainAnswerSimply,
  generateContextInsights,
  generateVideoFlashcards,
  generateVideoQuiz,
  generateVideoSummary,
  getWorkspaceDetails,
  listWorkspaces,
  processPlaylist,
  processVideo,
  reindexWorkspace,
  transcribeUploadedAudio,
  updateVideoCategory,
} from "@/lib/api";
import {
  VIDEO_CATEGORY_OPTIONS,
  type ChatMessage,
  type ContextInsightsResponse,
  type Flashcard,
  type LearningTab,
  type NavSection,
  type PlaylistResponse,
  type QuizQuestion,
  type SettingsConfig,
  type SmartNote,
  type TranscriptSegment,
  type TranscriptStats,
  type VideoCategoryInfo,
  type VideoCategoryKey,
  type VideoInfo,
  type VideoSummaryData,
  type VideoWorkspaceSummary,
} from "@/types";

const STORAGE_KEYS = {
  notes: "vidwise_smart_notes_v1",
  chats: "vidwise_chat_history_v1",
  settings: "vidwise_settings_v1",
  activeVideoId: "vidwise_active_video_id_v1",
};

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>("new-analysis");
  const [learningTab, setLearningTab] = useState<LearningTab>("insights");
  const [showOptionalTools, setShowOptionalTools] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Settings & health
  const [settings, setSettings] = useState<SettingsConfig>({
    apiBaseUrl: DEFAULT_API_BASE_URL,
    topK: 5,
    answerLanguage: "original",
  });
  const [backendHealthy, setBackendHealthy] = useState<boolean | null>(null);

  // Workspaces & active video state
  const [workspaces, setWorkspaces] = useState<VideoWorkspaceSummary[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoInfo | null>(null);
  const [activeStats, setActiveStats] = useState<TranscriptStats | null>(null);
  const [activeCategory, setActiveCategory] =
    useState<VideoCategoryInfo | null>(null);
  const [needsReindex, setNeedsReindex] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [switchingLanguage, setSwitchingLanguage] = useState(false);
  const [activeTranscript, setActiveTranscript] = useState<TranscriptSegment[]>(
    []
  );
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);

  // Player seeking state
  const [seekSeconds, setSeekSeconds] = useState(0);
  const [seekVersion, setSeekVersion] = useState(0);

  // Processing state
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [playlistResult, setPlaylistResult] =
    useState<PlaylistResponse | null>(null);

  // Chat state (isolated per videoId)
  const [chatByVideo, setChatByVideo] = useState<Record<string, ChatMessage[]>>(
    {}
  );
  const [asking, setAsking] = useState(false);
  const [simplifyingId, setSimplifyingId] = useState<string | null>(null);

  // Learning tools state (isolated per videoId)
  const [summaryByVideo, setSummaryByVideo] = useState<
    Record<string, VideoSummaryData>
  >({});
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [insightsByVideo, setInsightsByVideo] = useState<
    Record<string, ContextInsightsResponse>
  >({});
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [quizByVideo, setQuizByVideo] = useState<Record<string, QuizQuestion[]>>(
    {}
  );
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  const [flashcardsByVideo, setFlashcardsByVideo] = useState<
    Record<string, Flashcard[]>
  >({});
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);
  const [flashcardsError, setFlashcardsError] = useState<string | null>(null);

  // Smart Notes
  const [notes, setNotes] = useState<SmartNote[]>([]);

  // Hydrate browser-local state asynchronously on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedSettings = localStorage.getItem(STORAGE_KEYS.settings);
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings) as Partial<SettingsConfig>;
          const isHosted =
            typeof window !== "undefined" &&
            !["localhost", "127.0.0.1"].includes(window.location.hostname);
          const savedApi = parsed.apiBaseUrl;
          const validSavedApi =
            savedApi &&
            !(
              isHosted &&
              (savedApi.includes("127.0.0.1") || savedApi.includes("localhost"))
            );
          setSettings((prev) => ({
            apiBaseUrl: validSavedApi ? savedApi! : prev.apiBaseUrl,
            topK: typeof parsed.topK === "number" ? parsed.topK : prev.topK,
            answerLanguage: parsed.answerLanguage || prev.answerLanguage,
          }));
        }

        const savedNotes = localStorage.getItem(STORAGE_KEYS.notes);
        if (savedNotes) {
          setNotes(JSON.parse(savedNotes) as SmartNote[]);
        }

        const savedChats = localStorage.getItem(STORAGE_KEYS.chats);
        if (savedChats) {
          setChatByVideo(
            JSON.parse(savedChats) as Record<string, ChatMessage[]>
          );
        }
      } catch {
        // Ignore malformed localStorage payloads
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist notes, chat history, and settings locally
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes));
    } catch {
      // Ignore quota errors
    }
  }, [notes, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chatByVideo));
    } catch {
      // Ignore quota errors
    }
  }, [chatByVideo, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
  }, [settings, hydrated]);

  const refreshBackendState = useCallback(async (baseUrl: string) => {
    try {
      await checkBackendHealth(baseUrl);
      setBackendHealthy(true);
      const list = await listWorkspaces(baseUrl);
      setWorkspaces(list);
    } catch {
      setBackendHealthy(false);
    }
  }, []);

  const applyWorkspaceDetails = useCallback(
    (vid: string, details: Awaited<ReturnType<typeof getWorkspaceDetails>>) => {
      setActiveVideo(details.video);
      setActiveStats(details.transcript_stats || null);
      setActiveCategory(details.category_info || null);
      setNeedsReindex(Boolean(details.needs_reindex));
      setActiveTranscript(details.transcript || []);
      setSuggestedQuestions(details.suggested_questions || []);
      setSeekSeconds(0);
      setSeekVersion(0);
      if (details.summary) {
        setSummaryByVideo((prev) => ({ ...prev, [vid]: details.summary! }));
      }
      setShowOptionalTools(false);
    },
    []
  );

  const openWorkspace = useCallback(
    async (videoId: string, baseUrlOverride?: string) => {
      const baseUrl = baseUrlOverride || settings.apiBaseUrl;
      try {
        const details = await getWorkspaceDetails(videoId, baseUrl);
        applyWorkspaceDetails(videoId, details);
        setSummaryError(null);
        setInsightsError(null);
        setQuizError(null);
        setFlashcardsError(null);
        setActiveSection("workspace");
        try {
          localStorage.setItem(STORAGE_KEYS.activeVideoId, videoId);
        } catch {
          // Ignore
        }
      } catch (err) {
        setProcessError(
          err instanceof Error
            ? err.message
            : "Could not load video workspace."
        );
      }
    },
    [settings.apiBaseUrl, applyWorkspaceDetails]
  );

  // Sync backend workspaces & restore last active video on load
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function syncInitial() {
      await refreshBackendState(settings.apiBaseUrl);
      if (cancelled) return;

      try {
        const savedActive = localStorage.getItem(STORAGE_KEYS.activeVideoId);
        if (savedActive) {
          const details = await getWorkspaceDetails(
            savedActive,
            settings.apiBaseUrl
          );
          if (cancelled) return;
          applyWorkspaceDetails(savedActive, details);
          setActiveSection("workspace");
        }
      } catch {
        try {
          localStorage.removeItem(STORAGE_KEYS.activeVideoId);
        } catch {
          // Ignore
        }
      }
    }

    void syncInitial();
    return () => {
      cancelled = true;
    };
  }, [hydrated, settings.apiBaseUrl, refreshBackendState, applyWorkspaceDetails]);

  async function finalizeProcessedWorkspace(res: Awaited<ReturnType<typeof processVideo>>) {
    await refreshBackendState(settings.apiBaseUrl);
    const vid = res.video.video_id;
    setActiveVideo(res.video);
    setActiveStats(res.transcript_stats || null);
    setActiveCategory(res.category_info || null);
    setNeedsReindex(Boolean(res.needs_reindex));
    setSuggestedQuestions(res.suggested_questions || []);
    setSeekSeconds(0);
    setSeekVersion(0);
    setShowOptionalTools(false);

    try {
      const details = await getWorkspaceDetails(vid, settings.apiBaseUrl);
      applyWorkspaceDetails(vid, details);
    } catch {
      setActiveTranscript([]);
    }

    try {
      localStorage.setItem(STORAGE_KEYS.activeVideoId, vid);
    } catch {
      // Ignore
    }
    setActiveSection("workspace");
  }

  async function handleProcessVideo(
    url: string,
    options: {
      preferredLanguage?: string;
      enableAudioFallback?: boolean;
      confirmAudioRights?: boolean;
      fallbackLanguage?: string;
    }
  ) {
    if (processing) return;
    setProcessing(true);
    setProcessError(null);
    setPlaylistResult(null);

    try {
      const res = await processVideo(url, settings.apiBaseUrl, options);
      await finalizeProcessedWorkspace(res);
    } catch (err) {
      setProcessError(
        err instanceof Error
          ? err.message
          : "Failed to process video. Please verify the URL and backend status."
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleUploadAudio(params: {
    file: File;
    title?: string;
    language?: string;
    videoUrl?: string;
  }) {
    if (processing) return;
    setProcessing(true);
    setProcessError(null);
    setPlaylistResult(null);

    try {
      const res = await transcribeUploadedAudio(params, settings.apiBaseUrl);
      await finalizeProcessedWorkspace(res);
    } catch (err) {
      setProcessError(
        err instanceof Error
          ? err.message
          : "Failed to transcribe uploaded audio."
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleProcessPlaylist(
    url: string,
    maxVideos: number,
    preferredLanguage?: string
  ) {
    if (processing) return;
    setProcessing(true);
    setProcessError(null);
    setPlaylistResult(null);

    try {
      const res = await processPlaylist(
        url,
        maxVideos,
        settings.apiBaseUrl,
        preferredLanguage
      );
      setPlaylistResult(res);
      await refreshBackendState(settings.apiBaseUrl);
    } catch (err) {
      setProcessError(
        err instanceof Error
          ? err.message
          : "Failed to process YouTube playlist."
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleSwitchTranscriptLanguage(languageCode: string) {
    if (!activeVideo || switchingLanguage) return;
    const watchUrl =
      activeVideo.url || `https://www.youtube.com/watch?v=${activeVideo.video_id}`;
    setSwitchingLanguage(true);
    try {
      const res = await processVideo(watchUrl, settings.apiBaseUrl, {
        forceReprocess: true,
        preferredLanguage: languageCode,
      });
      await finalizeProcessedWorkspace(res);
    } catch (err) {
      setProcessError(
        err instanceof Error
          ? err.message
          : "Failed to switch transcript language."
      );
    } finally {
      setSwitchingLanguage(false);
    }
  }

  async function handleReindexWorkspace() {
    if (!activeVideo || reindexing) return;
    setReindexing(true);
    try {
      await reindexWorkspace(activeVideo.video_id, settings.apiBaseUrl);
      setNeedsReindex(false);
      await refreshBackendState(settings.apiBaseUrl);
    } catch (err) {
      setProcessError(
        err instanceof Error ? err.message : "Failed to re-index workspace."
      );
    } finally {
      setReindexing(false);
    }
  }

  async function handleChangeCategory(category: VideoCategoryKey) {
    if (!activeVideo) return;
    const updated = await updateVideoCategory(
      activeVideo.video_id,
      category,
      settings.apiBaseUrl
    );
    setActiveCategory(updated);
    // Clear cached context insights for this video in UI state so user can generate for the new category
    setInsightsByVideo((prev) => {
      const copy = { ...prev };
      delete copy[activeVideo.video_id];
      return copy;
    });
    refreshBackendState(settings.apiBaseUrl);
  }

  async function handleDeleteWorkspace(videoId: string) {
    try {
      await deleteWorkspace(videoId, settings.apiBaseUrl);
      setWorkspaces((prev) => prev.filter((w) => w.video_id !== videoId));
      if (activeVideo?.video_id === videoId) {
        setActiveVideo(null);
        setActiveStats(null);
        setActiveCategory(null);
        setActiveTranscript([]);
        setSuggestedQuestions([]);
        setActiveSection("new-analysis");
        try {
          localStorage.removeItem(STORAGE_KEYS.activeVideoId);
        } catch {
          // Ignore
        }
      }
    } catch (err) {
      setProcessError(
        err instanceof Error ? err.message : "Failed to delete workspace."
      );
    }
  }

  async function withWorkspaceRecovery<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      const watchUrl =
        activeVideo?.url ||
        (activeVideo && !activeVideo.video_id.startsWith("local_")
          ? `https://www.youtube.com/watch?v=${activeVideo.video_id}`
          : null);
      if (err instanceof ApiError && err.status === 404 && watchUrl) {
        await processVideo(watchUrl, settings.apiBaseUrl, {
          preferredLanguage: activeStats?.language_code || undefined,
        });
        return await fn();
      }
      throw err;
    }
  }

  async function handleSendQuestion(question: string) {
    if (!activeVideo || asking) return;
    const videoId = activeVideo.video_id;
    const currentHistory = chatByVideo[videoId] || [];

    const userMessage: ChatMessage = {
      id: makeId(),
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };

    setChatByVideo((prev) => ({
      ...prev,
      [videoId]: [...(prev[videoId] || []), userMessage],
    }));
    setAsking(true);

    try {
      const res = await withWorkspaceRecovery(() =>
        askVideoQuestion(
          {
            question,
            videoId,
            topK: settings.topK,
            history: currentHistory,
            answerLanguage: settings.answerLanguage,
          },
          settings.apiBaseUrl
        )
      );

      const assistantMessage: ChatMessage = {
        id: makeId(),
        role: "assistant",
        content: res.answer,
        createdAt: new Date().toISOString(),
        sources: res.sources,
        timestamps: res.timestamps,
      };

      setChatByVideo((prev) => ({
        ...prev,
        [videoId]: [...(prev[videoId] || []), assistantMessage],
      }));
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: makeId(),
        role: "assistant",
        content:
          err instanceof Error
            ? err.message
            : "Could not get an answer from the backend.",
        createdAt: new Date().toISOString(),
        isError: true,
      };

      setChatByVideo((prev) => ({
        ...prev,
        [videoId]: [...(prev[videoId] || []), errorMsg],
      }));
    } finally {
      setAsking(false);
    }
  }

  async function handleExplainSimply(message: ChatMessage) {
    if (!activeVideo || simplifyingId) return;
    const videoId = activeVideo.video_id;
    setSimplifyingId(message.id);

    try {
      const res = await explainAnswerSimply(
        videoId,
        message.content,
        undefined,
        settings.apiBaseUrl,
        settings.answerLanguage
      );
      setChatByVideo((prev) => ({
        ...prev,
        [videoId]: (prev[videoId] || []).map((m) =>
          m.id === message.id
            ? { ...m, simplifiedContent: res.simplified_answer }
            : m
        ),
      }));
    } catch (err) {
      const errorText =
        err instanceof Error ? err.message : "Could not simplify explanation.";
      setChatByVideo((prev) => ({
        ...prev,
        [videoId]: (prev[videoId] || []).map((m) =>
          m.id === message.id
            ? { ...m, simplifiedContent: `Error: ${errorText}` }
            : m
        ),
      }));
    } finally {
      setSimplifyingId(null);
    }
  }

  function handleSaveMessageToNotes(message: ChatMessage) {
    if (!activeVideo) return;
    const now = new Date().toISOString();
    const firstLine = message.content
      .replace(/^#+\s*/gm, "")
      .split("\n")
      .find((line) => line.trim().length > 0);
    const title = firstLine
      ? firstLine.slice(0, 60) + (firstLine.length > 60 ? "..." : "")
      : "AI Insight";

    const newNote: SmartNote = {
      id: makeId(),
      videoId: activeVideo.video_id,
      videoTitle: activeVideo.title,
      title,
      content: message.content,
      timestampSeconds: message.timestamps?.[0],
      createdAt: now,
      updatedAt: now,
    };

    setNotes((prev) => [newNote, ...prev]);
  }

  function handleCreateManualNote(input: { title: string; content: string }) {
    if (!activeVideo) return;
    const now = new Date().toISOString();
    const newNote: SmartNote = {
      id: makeId(),
      videoId: activeVideo.video_id,
      videoTitle: activeVideo.title,
      title: input.title,
      content: input.content,
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [newNote, ...prev]);
  }

  function handleUpdateNote(id: string, title: string, content: string) {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id
          ? { ...n, title, content, updatedAt: new Date().toISOString() }
          : n
      )
    );
  }

  function handleDeleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }

  async function handleGenerateSummary(forceRegenerate = false) {
    if (!activeVideo || summaryLoading) return;
    const vid = activeVideo.video_id;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await withWorkspaceRecovery(() =>
        generateVideoSummary(vid, settings.apiBaseUrl, {
          answerLanguage: settings.answerLanguage,
          forceRegenerate,
        })
      );
      setSummaryByVideo((prev) => ({ ...prev, [vid]: data }));
      refreshBackendState(settings.apiBaseUrl);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : "Failed to generate summary."
      );
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleGenerateInsights(forceRegenerate = false) {
    if (!activeVideo || insightsLoading) return;
    const vid = activeVideo.video_id;
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const data = await withWorkspaceRecovery(() =>
        generateContextInsights(vid, settings.apiBaseUrl, {
          answerLanguage: settings.answerLanguage,
          forceRegenerate,
        })
      );
      setInsightsByVideo((prev) => ({ ...prev, [vid]: data }));
    } catch (err) {
      setInsightsError(
        err instanceof Error
          ? err.message
          : "Failed to generate context-aware guide."
      );
    } finally {
      setInsightsLoading(false);
    }
  }

  async function handleGenerateQuiz(numQuestions: number) {
    if (!activeVideo || quizLoading) return;
    const vid = activeVideo.video_id;
    setQuizLoading(true);
    setQuizError(null);
    try {
      const data = await withWorkspaceRecovery(() =>
        generateVideoQuiz(
          vid,
          numQuestions,
          settings.apiBaseUrl,
          settings.answerLanguage
        )
      );
      setQuizByVideo((prev) => ({ ...prev, [vid]: data.questions }));
    } catch (err) {
      setQuizError(
        err instanceof Error ? err.message : "Failed to generate quiz."
      );
    } finally {
      setQuizLoading(false);
    }
  }

  async function handleGenerateFlashcards(numCards: number) {
    if (!activeVideo || flashcardsLoading) return;
    const vid = activeVideo.video_id;
    setFlashcardsLoading(true);
    setFlashcardsError(null);
    try {
      const data = await withWorkspaceRecovery(() =>
        generateVideoFlashcards(
          vid,
          numCards,
          settings.apiBaseUrl,
          settings.answerLanguage
        )
      );
      setFlashcardsByVideo((prev) => ({ ...prev, [vid]: data.flashcards }));
    } catch (err) {
      setFlashcardsError(
        err instanceof Error ? err.message : "Failed to generate flashcards."
      );
    } finally {
      setFlashcardsLoading(false);
    }
  }

  function handleSeekTo(seconds: number) {
    setSeekSeconds(seconds);
    setSeekVersion((v) => v + 1);
    if (activeSection !== "workspace") {
      setActiveSection("workspace");
    }
  }

  function handleResetLocalData() {
    setNotes([]);
    setChatByVideo({});
    try {
      localStorage.removeItem(STORAGE_KEYS.notes);
      localStorage.removeItem(STORAGE_KEYS.chats);
    } catch {
      // Ignore
    }
  }

  const activeVideoId = activeVideo?.video_id ?? null;
  const activeMessages = activeVideoId ? chatByVideo[activeVideoId] || [] : [];
  const activeSummary = activeVideoId
    ? summaryByVideo[activeVideoId] || null
    : null;
  const activeInsights = activeVideoId
    ? insightsByVideo[activeVideoId] || null
    : null;
  const activeQuiz = activeVideoId ? quizByVideo[activeVideoId] || [] : [];
  const activeFlashcards = activeVideoId
    ? flashcardsByVideo[activeVideoId] || []
    : [];

  const categoryKey: VideoCategoryKey =
    activeCategory?.category || "educational";
  const categoryMeta =
    VIDEO_CATEGORY_OPTIONS.find((c) => c.key === categoryKey) ||
    VIDEO_CATEGORY_OPTIONS[0];
  const showStudyTabs = categoryMeta.studyFocused || showOptionalTools;

  return (
    <div className="min-h-screen flex bg-[#070b14] text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        workspaces={workspaces}
        activeVideoId={activeVideoId}
        onSelectWorkspace={(vid) => openWorkspace(vid)}
        onDeleteWorkspace={handleDeleteWorkspace}
        notesCount={notes.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Navbar
          activeSection={activeSection}
          activeVideo={activeVideo}
          backendHealthy={backendHealthy}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewAnalysis={() => {
            setProcessError(null);
            setActiveSection("new-analysis");
          }}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          {activeSection === "new-analysis" && (
            <VideoInput
              apiBaseUrl={settings.apiBaseUrl}
              processing={processing}
              errorMessage={processError}
              playlistResult={playlistResult}
              onProcessVideo={handleProcessVideo}
              onProcessPlaylist={handleProcessPlaylist}
              onUploadAudio={handleUploadAudio}
              onOpenWorkspace={(vid) => openWorkspace(vid)}
            />
          )}

          {activeSection === "workspace" && (
            <>
              {!activeVideo ? (
                <div className="max-w-3xl mx-auto">
                  <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/70 p-10 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-slate-100">
                      No Active Video Workspace
                    </h2>
                    <p className="text-sm text-slate-400">
                      Process a YouTube video first or select one of your existing workspaces from the sidebar.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection("new-analysis")}
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                    >
                      Process a YouTube Video
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <div className="xl:col-span-5 space-y-4">
                    <VideoPreview
                      video={activeVideo}
                      stats={activeStats}
                      categoryInfo={activeCategory}
                      needsReindex={needsReindex}
                      reindexing={reindexing}
                      switchingLanguage={switchingLanguage}
                      transcript={activeTranscript}
                      seekSeconds={seekSeconds}
                      seekVersion={seekVersion}
                      onSeekTo={handleSeekTo}
                      onChangeCategory={handleChangeCategory}
                      onSwitchTranscriptLanguage={handleSwitchTranscriptLanguage}
                      onReindexWorkspace={handleReindexWorkspace}
                    />

                    {/* Context-aware Tools Launchpad */}
                    <div className="rounded-2xl border border-slate-800/90 bg-[#0d1322] p-4 space-y-3">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {categoryMeta.label} Tools
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLearningTab("insights");
                            setActiveSection("learning");
                          }}
                          className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-2.5 text-xs font-medium text-indigo-200 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                          <span className="truncate">
                            {categoryMeta.insightsTitle}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLearningTab("summary");
                            setActiveSection("learning");
                          }}
                          className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-indigo-500/40 px-3 py-2.5 text-xs font-medium text-slate-200 cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                          <span>AI Summary</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection("notes")}
                          className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-indigo-500/40 px-3 py-2.5 text-xs font-medium text-slate-200 cursor-pointer"
                        >
                          <StickyNote className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                          <span>
                            Notes (
                            {
                              notes.filter(
                                (n) => n.videoId === activeVideo.video_id
                              ).length
                            }
                            )
                          </span>
                        </button>
                        {categoryMeta.studyFocused && (
                          <button
                            type="button"
                            onClick={() => {
                              setLearningTab("quiz");
                              setActiveSection("learning");
                            }}
                            className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-indigo-500/40 px-3 py-2.5 text-xs font-medium text-slate-200 cursor-pointer"
                          >
                            <FileQuestion className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            <span>Optional Quiz</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="xl:col-span-7">
                    <ChatInterface
                      videoId={activeVideoId}
                      videoTitle={activeVideo.title}
                      messages={activeMessages}
                      suggestedQuestions={suggestedQuestions}
                      answerLanguage={settings.answerLanguage}
                      onChangeAnswerLanguage={(lang) =>
                        setSettings((prev) => ({ ...prev, answerLanguage: lang }))
                      }
                      asking={asking}
                      simplifyingId={simplifyingId}
                      onSendQuestion={handleSendQuestion}
                      onClearChat={() => {
                        if (!activeVideoId) return;
                        setChatByVideo((prev) => ({
                          ...prev,
                          [activeVideoId]: [],
                        }));
                      }}
                      onNewAnalysis={() => setActiveSection("new-analysis")}
                      onSeekTo={handleSeekTo}
                      onSaveToNotes={handleSaveMessageToNotes}
                      onExplainSimply={handleExplainSimply}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {activeSection === "history" && (
            <ChatHistoryPanel
              workspaces={workspaces}
              chatByVideo={chatByVideo}
              onOpenWorkspace={(vid) => openWorkspace(vid)}
              onClearVideoChat={(vid) =>
                setChatByVideo((prev) => ({ ...prev, [vid]: [] }))
              }
            />
          )}

          {activeSection === "notes" && (
            <div className="max-w-5xl mx-auto">
              <NotesPanel
                notes={notes}
                activeVideo={activeVideo}
                onCreateNote={handleCreateManualNote}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onOpenVideoWorkspace={(vid) => openWorkspace(vid)}
              />
            </div>
          )}

          {activeSection === "learning" && (
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Sub-navigation Tabs + Answer Language */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-[#0d1322] p-1">
                    <button
                      type="button"
                      onClick={() => setLearningTab("insights")}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        learningTab === "insights"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                      {categoryMeta.insightsTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLearningTab("summary")}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        learningTab === "summary"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <BookOpen className="h-4 w-4" />
                      Summary
                    </button>

                    {showStudyTabs && (
                      <>
                        <button
                          type="button"
                          onClick={() => setLearningTab("quiz")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                            learningTab === "quiz"
                              ? "bg-indigo-600 text-white"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          <FileQuestion className="h-4 w-4" />
                          Quiz (Optional)
                        </button>
                        <button
                          type="button"
                          onClick={() => setLearningTab("flashcards")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                            learningTab === "flashcards"
                              ? "bg-indigo-600 text-white"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          <Layers className="h-4 w-4" />
                          Flashcards (Optional)
                        </button>
                      </>
                    )}
                  </div>

                  {!categoryMeta.studyFocused && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowOptionalTools((prev) => {
                          const next = !prev;
                          if (!next && (learningTab === "quiz" || learningTab === "flashcards")) {
                            setLearningTab("insights");
                          }
                          return next;
                        });
                      }}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 px-3 py-2 text-xs text-slate-300 cursor-pointer"
                    >
                      {showOptionalTools
                        ? "Hide Optional Study Tools"
                        : "+ Optional Quiz & Flashcards"}
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0d1322] px-3 py-1.5">
                  <Globe className="h-3.5 w-3.5 text-indigo-400" />
                  <select
                    aria-label="Output language"
                    value={settings.answerLanguage}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        answerLanguage: e.target.value,
                      }))
                    }
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  >
                    {ANSWER_LANGUAGE_OPTIONS.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-slate-900"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {learningTab === "insights" && (
                <ContextInsightsPanel
                  videoId={activeVideoId}
                  videoTitle={activeVideo?.title || ""}
                  category={categoryKey}
                  insights={activeInsights}
                  loading={insightsLoading}
                  error={insightsError}
                  onGenerate={handleGenerateInsights}
                  onSeekTo={handleSeekTo}
                />
              )}

              {learningTab === "summary" && (
                <SummaryPanel
                  videoId={activeVideoId}
                  videoTitle={activeVideo?.title || ""}
                  summary={activeSummary}
                  loading={summaryLoading}
                  error={summaryError}
                  onGenerate={handleGenerateSummary}
                />
              )}

              {learningTab === "quiz" && (
                <QuizPanel
                  videoId={activeVideoId}
                  questions={activeQuiz}
                  loading={quizLoading}
                  error={quizError}
                  onGenerateQuiz={handleGenerateQuiz}
                  onSeekTo={handleSeekTo}
                />
              )}

              {learningTab === "flashcards" && (
                <FlashcardPanel
                  videoId={activeVideoId}
                  flashcards={activeFlashcards}
                  loading={flashcardsLoading}
                  error={flashcardsError}
                  onGenerateFlashcards={handleGenerateFlashcards}
                  onSeekTo={handleSeekTo}
                />
              )}
            </div>
          )}

          {activeSection === "settings" && (
            <SettingsPanel
              settings={settings}
              onUpdateSettings={(next) => {
                setSettings(next);
                refreshBackendState(next.apiBaseUrl);
              }}
              onResetLocalData={handleResetLocalData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
