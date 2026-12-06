import { SocialJob, HistoryRecord, PlatformChoice, FormatChoice, ScheduleChoice } from '../types';
import { parseSpokenCommand, generateMockJob } from './mockData';

const BASE_URL = import.meta.env.VITE_BACKEND_URL || '';

async function safeJson(resp: Response): Promise<any> {
  const text = await resp.text();
  try {
    return JSON.parse(text);
  } catch {
    const preview = text.trim().slice(0, 80);
    throw new Error(
      `Backend returned non-JSON response (HTTP ${resp.status}). Make sure Django server is running on port 8000 and migrated. (${preview})`
    );
  }
}

export interface QuotaInfo {
  videos_used_today: number;
  max_videos_per_day: number;
  posts_used_today: number;
  max_posts_per_day: number;
  timezone: string;
}

export class ActiveJobError extends Error {
  activeJob: SocialJob;
  constructor(message: string, activeJob: SocialJob) {
    super(message);
    this.name = 'ActiveJobError';
    this.activeJob = activeJob;
  }
}

export class QuotaExceededError extends Error {
  usageInfo?: QuotaInfo;
  constructor(message: string, usageInfo?: QuotaInfo) {
    super(message);
    this.name = 'QuotaExceededError';
    this.usageInfo = usageInfo;
  }
}

export const api = {
  /**
   * Sends voice or typed command to backend for intelligent intent parsing & quota check.
   */
  async submitCommand(commandText: string): Promise<SocialJob> {
    try {
      const resp = await fetch(`${BASE_URL}/api/commands/parse/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: commandText }),
      });

      if (resp.status === 409) {
        const data = await resp.json();
        throw new ActiveJobError(data.message, data.active_job);
      }

      if (resp.status === 429) {
        const data = await resp.json();
        throw new QuotaExceededError(data.message, data.usage_info);
      }

      if (resp.ok) {
        const job: SocialJob = await resp.json();
        return job;
      }

      const errData = await safeJson(resp).catch(() => ({}));
      throw new Error(errData?.error || errData?.message || `Failed to parse command (HTTP ${resp.status}).`);
    } catch (err: any) {
      if (err instanceof ActiveJobError || err instanceof QuotaExceededError) {
        throw err;
      }
      throw new Error(err?.message || 'Unable to reach backend server. Please make sure Django is running.');
    }
  },

  /**
   * Advocate confirms parameters; triggers AI generation pipeline.
   */
  async approveJob(
    jobId: string,
    options: {
      topic: string;
      platform: PlatformChoice;
      format: FormatChoice;
      duration?: number;
      schedule: ScheduleChoice;
      customTime?: string;
    }
  ): Promise<SocialJob> {
    try {
      const resp = await fetch(`${BASE_URL}/api/jobs/${jobId}/approve/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      });

      if (resp.status === 429) {
        const data = await resp.json();
        throw new QuotaExceededError(data.message, data.usage_info);
      }

      if (resp.ok) {
        return await resp.json();
      }

      const errData = await safeJson(resp).catch(() => ({}));
      throw new Error(errData?.error || errData?.message || `Failed to approve job (HTTP ${resp.status}).`);
    } catch (err: any) {
      if (err instanceof QuotaExceededError) throw err;
      throw new Error(err?.message || 'Unable to reach backend server to start generation.');
    }
  },

  /**
   * Status polling endpoint for Vercel/serverless background operations.
   */
  async getJobStatus(jobId: string): Promise<SocialJob | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/jobs/${jobId}/status/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Status poll warning:', err);
    }
    return null;
  },

  /**
   * Publishes approved post to Facebook Page & Instagram.
   */
  async publishJob(
    jobId: string,
    caption?: string
  ): Promise<{ success: boolean; url: string; time: string; error?: string }> {
    try {
      const resp = await fetch(`${BASE_URL}/api/jobs/${jobId}/publish/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ caption }),
      });

      const data = await safeJson(resp);
      if (resp.ok && data.success) {
        return {
          success: true,
          url: data.url || 'https://instagram.com/rana_shujaa_farooq_adv',
          time: data.published_at || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
      }

      const fbErr = data?.facebook?.error;
      const igErr = data?.instagram?.error;
      const errMsg = [fbErr ? `Facebook: ${fbErr}` : '', igErr ? `Instagram: ${igErr}` : '', data?.error || '']
        .filter(Boolean)
        .join(' · ') || `Publishing failed (HTTP ${resp.status})`;

      return {
        success: false,
        url: '',
        time: '',
        error: errMsg,
      };
    } catch (err: any) {
      return {
        success: false,
        url: '',
        time: '',
        error: err?.message || 'Network error while publishing to Meta.',
      };
    }
  },

  /**
   * Fetches persistent social history records from Neon PostgreSQL.
   */
  async fetchHistory(forceSync = false): Promise<HistoryRecord[]> {
    try {
      const qs = forceSync ? '?sync=1' : '';
      const resp = await fetch(`${BASE_URL}/api/history/${qs}`);
      if (resp.ok) {
        const records = await resp.json();
        if (Array.isArray(records)) {
          return records;
        }
      }
    } catch (err) {
      console.warn('Fetch history warning:', err);
    }
    return [];
  },

  /**
   * Fetches current daily usage and rate limit configuration.
   */
  async fetchQuota(): Promise<{ usage: QuotaInfo; config: any } | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/quota/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Quota fetch notice:', err);
    }
    return null;
  },

  /**
   * Fetches the currently active 3-second outro card URL.
   */
  async getOutroCard(): Promise<{ active_outro_card_url: string } | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/settings/outro-card/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Fetch outro card notice:', err);
    }
    return null;
  },

  /**
   * Uploads a custom outro card image from the user's gallery/device.
   */
  async uploadOutroCard(file: File): Promise<{ success: boolean; active_outro_card_url: string }> {
    const formData = new FormData();
    formData.append('image', file);

    const resp = await fetch(`${BASE_URL}/api/settings/outro-card/`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
    });

    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to upload outro card image.');
    }
    return data;
  },

  /**
   * Resets the outro card back to the default Chambers branding card.
   */
  async resetOutroCard(): Promise<{ success: boolean; active_outro_card_url: string }> {
    const resp = await fetch(`${BASE_URL}/api/settings/outro-card/`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to reset outro card.');
    }
    return data;
  },

  /**
   * Fetches current Meta Graph API credentials (token is masked).
   */
  async getMetaSettings(): Promise<{
    meta_page_id: string;
    meta_instagram_account_id: string;
    has_access_token: boolean;
    access_token_masked: string;
  } | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/settings/meta/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Fetch Meta settings notice:', err);
    }
    return null;
  },

  /**
   * Saves updated Meta Page ID, Instagram Account ID, and Page Access Token.
   */
  async saveMetaSettings(payload: {
    meta_page_id: string;
    meta_instagram_account_id: string;
    meta_page_access_token?: string;
  }): Promise<{
    success: boolean;
    meta_page_id: string;
    meta_instagram_account_id: string;
    has_access_token: boolean;
    access_token_masked: string;
  }> {
    const resp = await fetch(`${BASE_URL}/api/settings/meta/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to save Meta credentials.');
    }
    return data;
  },

  /**
   * Saves a prompt & post data for a future date/time with status='pending' when daily limit is reached.
   */
  async schedulePendingJob(payload: {
    command: string;
    scheduled_for: string;
    platform?: PlatformChoice;
    format?: FormatChoice;
    duration?: number;
    topic?: string;
  }): Promise<SocialJob> {
    const resp = await fetch(`${BASE_URL}/api/jobs/schedule-pending/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to schedule pending post.');
    }
    return data;
  },

  /**
   * Fetches the saved video generation resolution ('360p' | '720p').
   */
  async getVideoQuality(): Promise<{ video_resolution: '360p' | '720p' } | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/settings/video-quality/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Fetch video quality notice:', err);
    }
    return null;
  },

  /**
   * Persists the selected video generation resolution ('360p' | '720p') for future videos.
   */
  async saveVideoQuality(video_resolution: '360p' | '720p'): Promise<{ success: boolean; video_resolution: '360p' | '720p' }> {
    const resp = await fetch(`${BASE_URL}/api/settings/video-quality/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ video_resolution }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to update video quality.');
    }
    return data;
  },
};

