export type OrbState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'working'
  | 'speaking'
  | 'done';

export type PlatformChoice = 'instagram' | 'facebook' | 'both';
export type FormatChoice = 'post' | 'reel' | 'both';
export type ScheduleChoice = 'now' | 'evening' | 'pick_time';
export type LanguageMode = 'auto' | 'urdu' | 'english';
export type VideoLanguage = 'English' | 'Urdu' | string;
export type AudioLanguage = 'english' | 'urdu';

export type AgentRole =
  | 'researcher'
  | 'writer'
  | 'designer'
  | 'video_editor'
  | 'compliance'
  | 'publisher';

export interface AgentCharacter {
  id: AgentRole;
  name: string;
  title: string;
  deskX: number;
  deskY: number;
  task: string;
  activeBubbles: string[];
  currentBubbleIndex: number;
  isWorking: boolean;
  isComplete: boolean;
  color: string;
}

export interface SocialJob {
  id: string;
  transcript: string;
  detectedTopic: string;
  avatarReply: string;
  platform: PlatformChoice;
  format: FormatChoice;
  duration?: number;
  videoDuration?: number;
  schedule: ScheduleChoice;
  scheduledTimeText?: string;
  progress: number;
  activeAgentIndex: number;
  activeAgent?: string;
  status?: 'draft' | 'pending' | 'queued' | 'processing' | 'completed' | 'published' | 'failed';
  statusMessage?: string;
  caption: string;
  hashtags: string[];
  statuteReference: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  isUserUploaded?: boolean;
  video_language?: VideoLanguage;
  audioLanguage?: AudioLanguage;
  reelLanguage?: VideoLanguage;
  voiceoverAudioLabel?: string;
  voiceoverScript?: string;
  scriptText?: string;
  pakistanLawReference?: string | null;
  publishedAt?: string;
  previewGraphic: {
    title: string;
    subtitle: string;
    points: string[];
    courtCitation: string;
    barRegPassed: boolean;
  };
  metrics?: {
    views?: string;
    shares?: string;
    saves?: string;
  };
}

export interface HistoryRecord {
  id: string;
  title: string;
  transcript: string;
  platform: PlatformChoice;
  format: FormatChoice;
  timestamp: string;
  status: 'Published' | 'Scheduled' | 'Pending' | 'In Progress' | 'Failed';
  engagement: string;
  caption?: string;
  captionExcerpt: string;
  scheduledFor?: string | null;
  likes?: number;
  shares?: number;
  comments?: number;
  views?: string;
  reach?: string;
  postUrl?: string;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  platformMetrics?: {
    facebook?: {
      likes?: number;
      comments?: number;
      shares?: number;
      views?: number;
      plays?: number;
      reach?: number;
      impressions?: number;
      saves?: number;
      metrics_updated_at?: string;
      metrics_status?: string;
      metrics_needs?: string;
    };
    instagram?: {
      likes?: number;
      comments?: number;
      shares?: number;
      views?: number;
      plays?: number;
      reach?: number;
      impressions?: number;
      saves?: number;
      metrics_updated_at?: string;
      metrics_status?: string;
      metrics_needs?: string;
    };
  } | null;
  publishedAt?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | 'none';
  mediaExpired?: boolean;
  mediaExpiresAt?: string | null;
  insights_status?: 'ok' | 'permission_missing' | 'error';
  needs?: string;
}

export interface HistorySyncError {
  job_id?: string;
  platform: string;
  code?: number | null;
  kind?: string;
  needs?: string;
  count?: number;
  job_codes?: string[];
  message: string;
}

export interface HistoryTotalsBucket {
  views?: number;
  likes: number;
  shares: number;
  comments: number;
  reach: number;
  impressions?: number;
  saves?: number;
  post_count?: number;
  reel_count?: number;
}

export interface HistoryTotals {
  all: HistoryTotalsBucket;
  instagram: HistoryTotalsBucket;
  facebook: HistoryTotalsBucket;
}

export interface HistoryResponse {
  records: HistoryRecord[];
  totals?: HistoryTotals;
  sync_errors?: HistorySyncError[];
  synced_at?: string;
}

export interface HistoryDeleteResult {
  removed_from_history: boolean;
  id?: string;
  facebook: 'deleted' | 'skipped' | 'failed';
  instagram: 'not_supported' | 'skipped';
  error?: string;
}

