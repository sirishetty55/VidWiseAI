import type {
  CaptionTrackInfo,
  ChatApiResponse,
  ChatMessage,
  ContextInsightsResponse,
  FlashcardResponse,
  PlaylistResponse,
  ProcessVideoResponse,
  QuizResponse,
  VideoCategoryInfo,
  VideoCategoryKey,
  VideoSummaryData,
  VideoWorkspaceDetails,
  VideoWorkspaceSummary,
} from "@/types";

export const DEFAULT_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const url = `${cleanBase}${path}`;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: isFormData
        ? { ...(options.headers || {}) }
        : {
            "Content-Type": "application/json",
            ...(options.headers || {}),
          },
    });
  } catch {
    throw new ApiError(
      `Could not reach the backend server at ${cleanBase}. Make sure FastAPI is running.`,
      0
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed with status ${response.status}`;
    throw new ApiError(detail, response.status);
  }

  return data as T;
}

export async function checkBackendHealth(
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<{
  status: string;
  gemini_configured?: boolean;
  embedding_model?: string;
  configured_embedding_model?: string;
  gemini_model?: string;
  whisper_available?: boolean;
  whisper_model_size?: string;
}> {
  return requestJson(baseUrl, "/health", { method: "GET" });
}

export async function getCaptionTracks(
  url: string,
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<{ video_id: string; tracks: CaptionTrackInfo[] }> {
  return requestJson(
    baseUrl,
    `/caption-tracks?url=${encodeURIComponent(url)}`,
    { method: "GET" }
  );
}

export async function processVideo(
  url: string,
  baseUrl: string = DEFAULT_API_BASE_URL,
  options: {
    forceReprocess?: boolean;
    preferredLanguage?: string;
    enableAudioFallback?: boolean;
    confirmAudioRights?: boolean;
    fallbackLanguage?: string;
  } = {}
): Promise<ProcessVideoResponse> {
  return requestJson<ProcessVideoResponse>(baseUrl, "/process-video", {
    method: "POST",
    body: JSON.stringify({
      url,
      force_reprocess: options.forceReprocess ?? false,
      preferred_language: options.preferredLanguage || null,
      enable_audio_fallback: options.enableAudioFallback ?? false,
      confirm_audio_rights: options.confirmAudioRights ?? false,
      fallback_language: options.fallbackLanguage || null,
    }),
  });
}

export async function transcribeUploadedAudio(
  params: {
    file: File;
    title?: string;
    language?: string;
    videoUrl?: string;
  },
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<ProcessVideoResponse> {
  const formData = new FormData();
  formData.append("file", params.file);
  if (params.title) formData.append("title", params.title);
  if (params.language) formData.append("language", params.language);
  if (params.videoUrl) formData.append("video_url", params.videoUrl);

  return requestJson<ProcessVideoResponse>(baseUrl, "/videos/transcribe-audio", {
    method: "POST",
    body: formData,
  });
}

export async function processPlaylist(
  url: string,
  maxVideos = 5,
  baseUrl: string = DEFAULT_API_BASE_URL,
  preferredLanguage?: string
): Promise<PlaylistResponse> {
  return requestJson<PlaylistResponse>(baseUrl, "/process-playlist", {
    method: "POST",
    body: JSON.stringify({
      url,
      max_videos: maxVideos,
      preferred_language: preferredLanguage || null,
    }),
  });
}

export async function askVideoQuestion(
  params: {
    question: string;
    videoId: string;
    topK?: number;
    history?: ChatMessage[];
    answerLanguage?: string;
  },
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<ChatApiResponse> {
  const historyPayload = (params.history || [])
    .filter((m) => !m.isError)
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content }));

  return requestJson<ChatApiResponse>(baseUrl, "/chat", {
    method: "POST",
    body: JSON.stringify({
      question: params.question,
      video_id: params.videoId,
      top_k: params.topK ?? 5,
      history: historyPayload,
      answer_language: params.answerLanguage || "original",
    }),
  });
}

export async function listWorkspaces(
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<VideoWorkspaceSummary[]> {
  return requestJson<VideoWorkspaceSummary[]>(baseUrl, "/videos", {
    method: "GET",
  });
}

export async function getWorkspaceDetails(
  videoId: string,
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<VideoWorkspaceDetails> {
  return requestJson<VideoWorkspaceDetails>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}`,
    { method: "GET" }
  );
}

export async function reindexWorkspace(
  videoId: string,
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<{
  message: string;
  video_id: string;
  embedding_model: string;
  chunk_count: number;
  needs_reindex: boolean;
}> {
  return requestJson(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/reindex`,
    { method: "POST" }
  );
}

export async function updateVideoCategory(
  videoId: string,
  category: VideoCategoryKey,
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<VideoCategoryInfo> {
  return requestJson<VideoCategoryInfo>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/category`,
    {
      method: "PATCH",
      body: JSON.stringify({ category }),
    }
  );
}

export async function deleteWorkspace(
  videoId: string,
  baseUrl: string = DEFAULT_API_BASE_URL
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}`,
    { method: "DELETE" }
  );
}

export async function generateVideoSummary(
  videoId: string,
  baseUrl: string = DEFAULT_API_BASE_URL,
  options: { answerLanguage?: string; forceRegenerate?: boolean } = {}
): Promise<VideoSummaryData> {
  return requestJson<VideoSummaryData>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/summary`,
    {
      method: "POST",
      body: JSON.stringify({
        answer_language: options.answerLanguage || "original",
        force_regenerate: options.forceRegenerate ?? false,
      }),
    }
  );
}

export async function generateContextInsights(
  videoId: string,
  baseUrl: string = DEFAULT_API_BASE_URL,
  options: { answerLanguage?: string; forceRegenerate?: boolean } = {}
): Promise<ContextInsightsResponse> {
  return requestJson<ContextInsightsResponse>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/insights`,
    {
      method: "POST",
      body: JSON.stringify({
        answer_language: options.answerLanguage || "original",
        force_regenerate: options.forceRegenerate ?? false,
      }),
    }
  );
}

export async function generateVideoQuiz(
  videoId: string,
  numQuestions = 5,
  baseUrl: string = DEFAULT_API_BASE_URL,
  answerLanguage = "original"
): Promise<QuizResponse> {
  return requestJson<QuizResponse>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/quiz`,
    {
      method: "POST",
      body: JSON.stringify({
        num_questions: numQuestions,
        answer_language: answerLanguage,
      }),
    }
  );
}

export async function generateVideoFlashcards(
  videoId: string,
  numCards = 8,
  baseUrl: string = DEFAULT_API_BASE_URL,
  answerLanguage = "original"
): Promise<FlashcardResponse> {
  return requestJson<FlashcardResponse>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/flashcards`,
    {
      method: "POST",
      body: JSON.stringify({
        num_cards: numCards,
        answer_language: answerLanguage,
      }),
    }
  );
}

export async function explainAnswerSimply(
  videoId: string,
  answerText: string,
  question?: string,
  baseUrl: string = DEFAULT_API_BASE_URL,
  answerLanguage = "original"
): Promise<{ video_id: string; simplified_answer: string }> {
  return requestJson<{ video_id: string; simplified_answer: string }>(
    baseUrl,
    `/videos/${encodeURIComponent(videoId)}/explain-simply`,
    {
      method: "POST",
      body: JSON.stringify({
        answer_text: answerText,
        question,
        answer_language: answerLanguage,
      }),
    }
  );
}
