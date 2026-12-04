export type NavSection =
  | "new-analysis"
  | "workspace"
  | "history"
  | "notes"
  | "learning"
  | "settings";

export type LearningTab = "insights" | "summary" | "quiz" | "flashcards";

export type VideoCategoryKey =
  | "educational"
  | "programming"
  | "cooking"
  | "travel"
  | "fitness"
  | "documentary"
  | "product_review"
  | "entertainment";

export const VIDEO_CATEGORY_OPTIONS: {
  key: VideoCategoryKey;
  label: string;
  insightsTitle: string;
  studyFocused: boolean;
}[] = [
  {
    key: "educational",
    label: "Educational / Academic",
    insightsTitle: "Study Guide & Definitions",
    studyFocused: true,
  },
  {
    key: "programming",
    label: "Programming / Technical Tutorial",
    insightsTitle: "Technical Breakdown & Code",
    studyFocused: true,
  },
  {
    key: "cooking",
    label: "Cooking / Recipe",
    insightsTitle: "Recipe & Preparation",
    studyFocused: false,
  },
  {
    key: "travel",
    label: "Travel / Vlog",
    insightsTitle: "Itinerary & Places",
    studyFocused: false,
  },
  {
    key: "fitness",
    label: "Fitness / Workout",
    insightsTitle: "Workout Routine & Form",
    studyFocused: false,
  },
  {
    key: "documentary",
    label: "Documentary / Informational",
    insightsTitle: "Timeline & Key Facts",
    studyFocused: false,
  },
  {
    key: "product_review",
    label: "Product Review",
    insightsTitle: "Features, Pros & Cons",
    studyFocused: false,
  },
  {
    key: "entertainment",
    label: "Entertainment / General",
    insightsTitle: "Highlights & Moments",
    studyFocused: false,
  },
];

export interface VideoCategoryInfo {
  category: VideoCategoryKey;
  label: string;
  confidence: number;
  reasoning: string;
  source: "ai" | "manual";
}

export interface CaptionTrackInfo {
  language_code: string;
  language_name: string;
  is_generated: boolean;
  is_translatable?: boolean;
}

export interface VideoInfo {
  video_id: string;
  title: string;
  channel?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  language?: string | null;
  url?: string | null;
}

export interface TranscriptStats {
  segment_count: number;
  chunk_count: number;
  word_count: number;
  language_code?: string | null;
  language_name?: string | null;
  is_generated?: boolean | null;
  transcript_source?: string;
  available_tracks?: CaptionTrackInfo[];
}

export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
  duration: number;
}

export interface ProcessVideoResponse {
  message: string;
  video: VideoInfo;
  already_processed: boolean;
  suggested_questions: string[];
  transcript_stats?: TranscriptStats | null;
  category_info?: VideoCategoryInfo | null;
  embedding_model?: string | null;
  needs_reindex?: boolean;
}

export interface PlaylistVideoItemResult {
  video_id: string;
  title?: string | null;
  status: "processed" | "cached" | "failed" | string;
  detail?: string | null;
  video?: VideoInfo | null;
}

export interface PlaylistResponse {
  message: string;
  playlist_title?: string | null;
  total_found: number;
  processed_count: number;
  results: PlaylistVideoItemResult[];
}

export interface VideoWorkspaceSummary {
  video_id: string;
  title: string;
  channel?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  language?: string | null;
  transcript_source?: string;
  category_info?: VideoCategoryInfo | null;
  embedding_model?: string | null;
  needs_reindex?: boolean;
  processed_at: string;
  chunk_count: number;
  word_count: number;
  has_summary: boolean;
  suggested_questions: string[];
}

export interface VideoWorkspaceDetails {
  video: VideoInfo;
  transcript_stats?: TranscriptStats | null;
  processed_at: string;
  suggested_questions: string[];
  category_info?: VideoCategoryInfo | null;
  embedding_model?: string | null;
  needs_reindex?: boolean;
  summary?: VideoSummaryData | null;
  context_insights?: Record<string, Record<string, unknown>>;
  transcript: TranscriptSegment[];
}

export interface SourceCitation {
  chunk_index: number;
  start: number;
  end: number;
  text_preview: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: SourceCitation[];
  timestamps?: number[];
  simplifiedContent?: string;
  isError?: boolean;
}

export interface ChatApiResponse {
  answer: string;
  video_id?: string | null;
  answer_language?: string;
  sources: SourceCitation[];
  timestamps: number[];
}

export interface VideoSummaryData {
  video_id: string;
  main_topic: string;
  overview: string;
  important_ideas: string[];
  key_takeaways: string[];
  important_concepts: string[];
  answer_language?: string;
}

export interface ContextInsightsResponse {
  video_id: string;
  category: VideoCategoryKey;
  category_label: string;
  answer_language: string;
  data: Record<string, unknown>;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  timestamp_seconds?: number | null;
}

export interface QuizResponse {
  video_id: string;
  questions: QuizQuestion[];
  answer_language?: string;
}

export interface Flashcard {
  concept: string;
  front: string;
  back: string;
  timestamp_seconds?: number | null;
}

export interface FlashcardResponse {
  video_id: string;
  flashcards: Flashcard[];
  answer_language?: string;
}

export interface SmartNote {
  id: string;
  videoId: string;
  videoTitle: string;
  title: string;
  content: string;
  sourceQuestion?: string;
  timestampSeconds?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettingsConfig {
  apiBaseUrl: string;
  topK: number;
  answerLanguage: string;
}
