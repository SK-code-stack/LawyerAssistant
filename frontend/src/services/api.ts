import { SocialJob, HistoryRecord, HistoryResponse, HistoryDeleteResult, PlatformChoice, FormatChoice, ScheduleChoice, AudioLanguage } from '../types';
import { parseSpokenCommand, generateMockJob } from './mockData';

const BASE_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');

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

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name?: string;
}

const ACCESS_TOKEN_KEY = 'chambers_access_token';
const REFRESH_TOKEN_KEY = 'chambers_refresh_token';
const AUTH_USER_KEY = 'chambers_auth_user';

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(access: string, refresh: string, user?: AuthUser | null): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  if (user) {
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

let activeRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refresh = getRefreshToken();
    if (!refresh) return null;

    try {
      const resp = await fetch(`${BASE_URL}/api/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh }),
      });

      if (!resp.ok) {
        return null;
      }

      const data = await safeJson(resp);
      if (!data?.access) {
        return null;
      }

      localStorage.setItem(ACCESS_TOKEN_KEY, data.access);
      if (data.refresh) {
        localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh);
      }
      return data.access as string;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const buildHeaders = (token: string | null): Headers => {
    const headers = new Headers(init.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  let resp = await fetch(url, { ...init, headers: buildHeaders(getAccessToken()) });

  if (resp.status === 401) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      resp = await fetch(url, { ...init, headers: buildHeaders(newAccess) });
    }
    if (resp.status === 401) {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
  }

  return resp;
}

export const api = {
  async login(username: string, password: string): Promise<{ access: string; refresh: string; user: AuthUser }> {
    const resp = await fetch(`${BASE_URL}/api/auth/login/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      const err: any = new Error(data?.error || data?.detail || 'Invalid username or password.');
      if (data?.requires_otp) {
        err.requiresOtp = true;
        err.email = data.email;
      }
      throw err;
    }
    setAuthSession(data.access, data.refresh, data.user);
    return data;
  },

  async register(payload: {
    username: string;
    email: string;
    password: string;
    full_name?: string;
  }): Promise<{
    requires_otp?: boolean;
    email?: string;
    message?: string;
    access?: string;
    refresh?: string;
    user?: AuthUser;
  }> {
    const resp = await fetch(`${BASE_URL}/api/auth/register/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Failed to create account.');
    }
    if (data.access && data.refresh) {
      setAuthSession(data.access, data.refresh, data.user);
    }
    return data;
  },

  async verifySignupOTP(
    email: string,
    otpCode: string
  ): Promise<{ access: string; refresh: string; user: AuthUser }> {
    const resp = await fetch(`${BASE_URL}/api/auth/register/verify-otp/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, otp_code: otpCode }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Invalid or expired verification OTP.');
    }
    setAuthSession(data.access, data.refresh, data.user);
    return data;
  },

  async resendSignupOTP(email: string): Promise<{ sent: boolean; message: string }> {
    const resp = await fetch(`${BASE_URL}/api/auth/register/resend-otp/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Failed to resend verification OTP.');
    }
    return data;
  },

  async logout(): Promise<void> {
    const refresh = getRefreshToken();
    const access = getAccessToken();
    // Clear local session immediately for instant UI response
    clearAuthSession();
    if (refresh) {
      fetch(`${BASE_URL}/api/auth/logout/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(access ? { Authorization: `Bearer ${access}` } : {}),
        },
        body: JSON.stringify({ refresh }),
      }).catch(() => {});
    }
  },

  async fetchMe(): Promise<AuthUser | null> {
    if (!getAccessToken() && !getRefreshToken()) return null;
    try {
      const resp = await authFetch(`${BASE_URL}/api/auth/me/`);
      if (!resp.ok) return null;
      const user = (await resp.json()) as AuthUser;
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      return user;
    } catch {
      return null;
    }
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<{ message: string; require_relogin?: boolean }> {
    const resp = await authFetch(`${BASE_URL}/api/auth/change-password/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Failed to change password.');
    }
    return data;
  },

  async requestPasswordOTP(email: string): Promise<{ sent: boolean; message: string }> {
    const resp = await fetch(`${BASE_URL}/api/auth/password-reset/request-otp/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Failed to send OTP email.');
    }
    return data;
  },

  async verifyOTPResetPassword(payload: {
    email: string;
    otp_code: string;
    new_password: string;
  }): Promise<{ message: string }> {
    const resp = await fetch(`${BASE_URL}/api/auth/password-reset/verify-otp/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || data?.detail || 'Failed to verify OTP and reset password.');
    }
    return data;
  },
  /**
   * Sends voice or typed command to backend for intelligent intent parsing & quota check.
   */
  async submitCommand(commandText: string, mediaFile?: File | null): Promise<SocialJob> {
    try {
      const resp = mediaFile
        ? await (() => {
            const formData = new FormData();
            formData.append('command', commandText);
            formData.append('file', mediaFile);
            return authFetch(`${BASE_URL}/api/commands/parse/`, {
              method: 'POST',
              body: formData,
            });
          })()
        : await authFetch(`${BASE_URL}/api/commands/parse/`, {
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
      audioLanguage?: AudioLanguage;
      schedule: ScheduleChoice;
      customDate?: string;
      customTime?: string;
    }
  ): Promise<SocialJob> {
    try {
      const resp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/approve/`, {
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
      const resp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/status/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Status poll warning:', err);
    }
    return null;
  },

  /**
   * Uploads a browser-stitched MP4 (video + 3s Chambers Outro Card) to Supabase via backend.
   */
  async uploadStitchedVideo(jobId: string, videoBlob: Blob): Promise<SocialJob> {
    const formData = new FormData();
    formData.append('file', videoBlob, `reel_${jobId}_stitched.mp4`);
    const resp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/media/`, {
      method: 'POST',
      body: formData,
    });
    if (!resp.ok) {
      const errData = await safeJson(resp).catch(() => ({}));
      throw new Error(errData?.error || `Failed to upload stitched video (HTTP ${resp.status}).`);
    }
    return await resp.json();
  },

  /**
   * Publishes approved post to Facebook Page & Instagram.
   */
  async publishJob(
    jobId: string,
    caption?: string
  ): Promise<{ success: boolean; url: string; time: string; error?: string }> {
    try {
      const resp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/publish/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ caption }),
      });

      const data = await safeJson(resp);
      if (resp.ok && data.pending_ig) {
        // Poll Instagram container status every 5s without holding a single request open >10s on Vercel
        for (let attempt = 0; attempt < 24; attempt++) {
          await new Promise((r) => setTimeout(r, 5000));
          const stResp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/publish-status/`);
          if (!stResp.ok) continue;
          const stData = await safeJson(stResp).catch(() => null);
          if (stData?.done) {
            if (stData.success) {
              return {
                success: true,
                url: stData.url || data.url || 'https://instagram.com/rana_shujaa_farooq_adv',
                time: stData.published_at || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              };
            }
            return {
              success: false,
              url: '',
              time: '',
              error: stData.error || 'Instagram could not publish your video. Please try again.',
            };
          }
        }
        return {
          success: false,
          url: '',
          time: '',
          error: 'Instagram is still processing your video. Please check History shortly.',
        };
      }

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
   * Fetches persistent social history records and live Meta engagement totals.
   */
  async fetchHistory(forceSync = false): Promise<HistoryResponse> {
    try {
      const qs = forceSync ? '?sync=1' : '';
      const resp = await authFetch(`${BASE_URL}/api/history/${qs}`);
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data)) {
          return { records: data };
        }
        if (data && Array.isArray(data.records)) {
          return {
            records: data.records,
            totals: data.totals,
            sync_errors: Array.isArray(data.sync_errors) ? data.sync_errors : [],
            synced_at: data.synced_at,
          };
        }
      } else {
        let errText = `History request failed (HTTP ${resp.status})`;
        try {
          const errJson = await resp.json();
          if (errJson?.detail || errJson?.error) {
            errText = String(errJson.detail || errJson.error);
          }
        } catch {
          // ignore non-JSON error body
        }
        return {
          records: [],
          sync_errors: [{ platform: 'meta', kind: 'api', code: resp.status, message: errText }],
        };
      }
    } catch (err: any) {
      console.warn('Fetch history warning:', err);
      return {
        records: [],
        sync_errors: [{ platform: 'meta', kind: 'network', message: err?.message || 'Network error loading history' }],
      };
    }
    return { records: [], sync_errors: [] };
  },

  /**
   * Streams media for a history record via backend proxy (avoids Meta CDN CORS issues).
   */
  async downloadHistoryMedia(jobId: string): Promise<{ blob: Blob; filename: string }> {
    const resp = await authFetch(`${BASE_URL}/api/history/${encodeURIComponent(jobId)}/download/`);
    if (!resp.ok) {
      let msg = 'No downloadable media for this post.';
      try {
        const errData = await resp.json();
        if (errData?.error) msg = errData.error;
      } catch {
        // ignore JSON parse failure
      }
      const err = new Error(msg) as Error & { status?: number };
      err.status = resp.status;
      throw err;
    }
    const blob = await resp.blob();
    if (!blob || blob.size === 0) {
      throw new Error('No downloadable media for this post.');
    }
    const disp = resp.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const ext = blob.type.includes('video') ? 'mp4' : (blob.type.includes('png') ? 'png' : 'jpg');
    const filename = match?.[1] || `${jobId}.${ext}`;
    return { blob, filename };
  },

  /**
   * Deletes a history record (and optionally deletes the post from Facebook).
   */
  async deleteHistoryRecord(jobId: string, deleteFromFacebook = false): Promise<HistoryDeleteResult> {
    const resp = await authFetch(`${BASE_URL}/api/history/${encodeURIComponent(jobId)}/`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delete_from_facebook: deleteFromFacebook }),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data?.error || 'Could not delete history record.');
    }
    return data as HistoryDeleteResult;
  },

  /**
   * Fetches current daily usage and rate limit configuration.
   */
  async fetchQuota(): Promise<{ usage: QuotaInfo; config: any } | null> {
    try {
      const resp = await authFetch(`${BASE_URL}/api/quota/`);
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
      const resp = await authFetch(`${BASE_URL}/api/settings/outro-card/`);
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

    const resp = await authFetch(`${BASE_URL}/api/settings/outro-card/`, {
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
    const resp = await authFetch(`${BASE_URL}/api/settings/outro-card/`, {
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
   * Fetches the currently active transparent PNG video watermark settings.
   */
  async getWatermark(): Promise<{
    active_watermark_url: string;
    has_custom_watermark: boolean;
    default_preview_path: string;
  } | null> {
    try {
      const resp = await fetch(`${BASE_URL}/api/settings/watermark/`);
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('Fetch watermark notice:', err);
    }
    return null;
  },

  /**
   * Uploads a reusable 9:16 transparent PNG watermark asset (stored persistently in Supabase).
   */
  async uploadWatermark(file: File): Promise<{
    success: boolean;
    active_watermark_url: string;
    has_custom_watermark: boolean;
    default_preview_path: string;
  }> {
    const formData = new FormData();
    formData.append('image', file);

    const resp = await fetch(`${BASE_URL}/api/settings/watermark/`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
    });

    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to upload watermark PNG.');
    }
    return data;
  },

  /**
   * Resets the video watermark back to the bundled default 1080x1920 transparent PNG.
   */
  async resetWatermark(): Promise<{
    success: boolean;
    active_watermark_url: string;
    has_custom_watermark: boolean;
    default_preview_path: string;
  }> {
    const resp = await fetch(`${BASE_URL}/api/settings/watermark/`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to reset watermark.');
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
      const resp = await authFetch(`${BASE_URL}/api/settings/meta/`);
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
    const resp = await authFetch(`${BASE_URL}/api/settings/meta/`, {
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
    const resp = await authFetch(`${BASE_URL}/api/jobs/schedule-pending/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (resp.status === 429) {
      throw new QuotaExceededError(data.message || 'Daily slot is already booked.', data.usage_info);
    }
    if (!resp.ok) {
      throw new Error(data.error || data.message || 'Failed to schedule pending post.');
    }
    return data;
  },

  async deleteJob(jobId: string): Promise<{ deleted: boolean; id: string }> {
    const resp = await authFetch(`${BASE_URL}/api/jobs/${jobId}/`, {
      method: 'DELETE',
    });
    const data = await safeJson(resp).catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to delete scheduled job.');
    }
    return data;
  },

  async processScheduledJobs(): Promise<{ processed: Array<{ id: string; status: string }>; count: number }> {
    try {
      const resp = await authFetch(`${BASE_URL}/api/jobs/process-scheduled/`, {
        method: 'POST',
      });
      if (!resp.ok) return { processed: [], count: 0 };
      return await resp.json();
    } catch {
      return { processed: [], count: 0 };
    }
  },
};

