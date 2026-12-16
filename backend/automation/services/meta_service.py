import logging
import os
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
import requests
from django.conf import settings
from django.utils import timezone
from automation.models import SocialJob, PublishingLog, GlobalRateLimitConfig

logger = logging.getLogger(__name__)


class MetaService:
    GRAPH_API_VERSION = 'v22.0'
    BASE_URL = f"https://graph.facebook.com/{GRAPH_API_VERSION}"
    VIDEO_BASE_URL = f"https://graph-video.facebook.com/{GRAPH_API_VERSION}"

    @classmethod
    def _resolve_local_media_path(cls, media_url: str | None) -> Path | None:
        """Resolves a relative /media/... URL or local filesystem path to an existing file."""
        if not media_url or media_url.startswith(('http://', 'https://')):
            return None

        media_prefix = getattr(settings, 'MEDIA_URL', '/media/') or '/media/'
        if media_url.startswith(media_prefix):
            rel_path = media_url[len(media_prefix):].lstrip('/')
            candidate = Path(settings.MEDIA_ROOT) / rel_path
            if candidate.is_file():
                return candidate

        candidate = Path(media_url)
        if candidate.is_file():
            return candidate
        return None

    @classmethod
    def _resolve_page_access_token(cls, page_id: str, access_token: str) -> str:
        """
        Ensures a Facebook Page Access Token is used for Page publishing.
        If access_token is a User token with pages_show_list/pages_manage_posts,
        exchanges it via GET /{page_id}?fields=access_token; otherwise returns access_token.
        """
        try:
            resp = requests.get(
                f"{cls.BASE_URL}/{page_id}",
                params={'fields': 'access_token', 'access_token': access_token},
                timeout=15,
            )
            if resp.ok:
                page_token = resp.json().get('access_token')
                if page_token:
                    return page_token
        except Exception:
            pass
        return access_token

    @classmethod
    def publish_job(cls, job: SocialJob, async_ig: bool = False) -> dict:
        """
        Publishes the generated content (image or reel) to Facebook and/or Instagram.
        Uses 100% free Meta Graph API developer endpoints.
        """
        config = GlobalRateLimitConfig.get_config()
        page_id = config.meta_page_id or getattr(settings, 'META_PAGE_ID', '') or os.getenv('META_PAGE_ID', '')
        page_token = config.meta_page_access_token or getattr(settings, 'META_PAGE_ACCESS_TOKEN', '') or os.getenv('META_PAGE_ACCESS_TOKEN', '')
        ig_user_id = config.meta_instagram_account_id or getattr(settings, 'META_INSTAGRAM_ACCOUNT_ID', '') or os.getenv('META_INSTAGRAM_ACCOUNT_ID', '')

        results = {
            'success': False,
            'facebook': None,
            'instagram': None,
            'post_url': None,
        }

        # Build full caption with hashtags (avoid duplicating if already inside caption)
        missing_tags = [t for t in (job.hashtags or []) if t and t not in (job.caption or '')]
        hashtags_str = " ".join(missing_tags)
        full_caption = f"{job.caption}\n\n{hashtags_str}".strip() if hashtags_str else (job.caption or '').strip()

        platform_outcomes = []
        errors = []

        # 1. Publish to Facebook Page (idempotent: skip if already published for this job)
        if job.platform in ['facebook', 'both']:
            existing_fb = job.publishing_logs.filter(platform='facebook', status='success').order_by('-created_at').first()
            if existing_fb:
                existing_url = (existing_fb.response_payload or {}).get('url') or f"https://facebook.com/{existing_fb.meta_post_id}"
                results['facebook'] = {'success': True, 'post_id': existing_fb.meta_post_id, 'url': existing_url, 'already_published': True}
                results['post_url'] = existing_url
                platform_outcomes.append(True)
            else:
                fb_res = cls._publish_to_facebook(page_id, page_token, job, full_caption)
                results['facebook'] = fb_res
                platform_outcomes.append(bool(fb_res.get('success')))
                if fb_res.get('success'):
                    results['post_url'] = fb_res.get('url', f"https://facebook.com/{page_id or 'ranashujaafarooqadv'}")
                    PublishingLog.objects.create(
                        job=job,
                        platform='facebook',
                        meta_post_id=fb_res.get('post_id', 'simulated_fb_post_id'),
                        status='success',
                        response_payload=fb_res
                    )
                else:
                    err_msg = fb_res.get('error', 'Facebook publishing error')
                    errors.append(f"Facebook: {err_msg}")
                    PublishingLog.objects.create(
                        job=job,
                        platform='facebook',
                        status='failed',
                        response_payload=fb_res,
                        error_message=err_msg
                    )

        # 2. Publish to Instagram Business/Creator Account (idempotent: skip if already published)
        if job.platform in ['instagram', 'both']:
            existing_ig = job.publishing_logs.filter(platform='instagram', status='success').order_by('-created_at').first()
            if existing_ig:
                existing_url = (existing_ig.response_payload or {}).get('url') or 'https://instagram.com/rana_shujaa_farooq_adv'
                results['instagram'] = {'success': True, 'post_id': existing_ig.meta_post_id, 'url': existing_url, 'already_published': True}
                results['post_url'] = existing_url
                platform_outcomes.append(True)
            else:
                ig_res = cls._publish_to_instagram(ig_user_id, page_token, job, full_caption, async_ig=async_ig)
                results['instagram'] = ig_res
                if ig_res.get('pending_ig'):
                    results['pending_ig'] = True
                    results['ig_container_id'] = ig_res.get('ig_container_id')
                    results['success'] = True
                    job.ig_container_id = ig_res.get('ig_container_id')
                    if any(platform_outcomes):
                        job.status = 'published'
                        job.published_at = timezone.now()
                        job.post_url = results['post_url']
                    else:
                        job.status = 'processing'
                    job.save()
                    return results
                platform_outcomes.append(bool(ig_res.get('success')))
                if ig_res.get('success'):
                    # Prefer Instagram URL if published to Instagram
                    results['post_url'] = ig_res.get('url', 'https://instagram.com/rana_shujaa_farooq_adv')
                    PublishingLog.objects.create(
                        job=job,
                        platform='instagram',
                        meta_post_id=ig_res.get('post_id', 'simulated_ig_post_id'),
                        status='success',
                        response_payload=ig_res
                    )
                else:
                    err_msg = ig_res.get('error', 'Instagram publishing error')
                    errors.append(f"Instagram: {err_msg}")
                    PublishingLog.objects.create(
                        job=job,
                        platform='instagram',
                        status='failed',
                        response_payload=ig_res,
                        error_message=err_msg
                    )

        all_ok = bool(platform_outcomes) and all(platform_outcomes)
        any_ok = any(platform_outcomes)
        results['success'] = all_ok

        # Update Job status in database accurately
        if any_ok:
            job.status = 'published'
            job.published_at = timezone.now()
            job.post_url = results['post_url']
            job.error_message = "; ".join(errors) if errors else None
        else:
            job.status = 'failed'
            job.error_message = "; ".join(errors) if errors else 'Publishing failed.'
        job.save()

        return results

    @classmethod
    def _publish_to_facebook(cls, page_id: str, access_token: str, job: SocialJob, caption: str) -> dict:
        if not (page_id and access_token):
            # Token not set: return structured simulated response
            return {
                'success': True,
                'post_id': f"fb_mock_{job.job_code}",
                'url': 'https://facebook.com/ranashujaafarooqadv',
                'note': 'Meta credentials not configured; simulated test post registered.'
            }

        try:
            access_token = cls._resolve_page_access_token(page_id, access_token)
            local_path = cls._resolve_local_media_path(job.media_url)

            # Check if media is video or image
            if job.format in ['reel', 'both'] and job.media_url and job.media_type == 'video':
                if local_path:
                    endpoint = f"{cls.VIDEO_BASE_URL}/{page_id}/videos"
                    data = {
                        'description': caption,
                        'published': 'true',
                        'access_token': access_token,
                    }
                    with open(local_path, 'rb') as video_file:
                        resp = requests.post(
                            endpoint,
                            data=data,
                            files={'source': (local_path.name, video_file, 'video/mp4')},
                            timeout=120,
                        )
                elif job.media_url.startswith(('http://', 'https://')):
                    endpoint = f"{cls.BASE_URL}/{page_id}/videos"
                    data = {
                        'description': caption,
                        'file_url': job.media_url,
                        'published': 'true',
                        'access_token': access_token,
                    }
                    resp = requests.post(endpoint, data=data, timeout=60)
                else:
                    return {'success': False, 'error': f"Local video file not found for media_url={job.media_url}"}

            elif job.media_url and job.media_type == 'image':
                endpoint = f"{cls.BASE_URL}/{page_id}/photos"
                if local_path:
                    data = {
                        'caption': caption,
                        'access_token': access_token,
                    }
                    with open(local_path, 'rb') as img_file:
                        resp = requests.post(
                            endpoint,
                            data=data,
                            files={'source': (local_path.name, img_file, 'image/png')},
                            timeout=60,
                        )
                elif job.media_url.startswith(('http://', 'https://')):
                    data = {
                        'caption': caption,
                        'url': job.media_url,
                        'access_token': access_token,
                    }
                    resp = requests.post(endpoint, data=data, timeout=30)
                else:
                    return {'success': False, 'error': f"Local image file not found for media_url={job.media_url}"}
            else:
                endpoint = f"{cls.BASE_URL}/{page_id}/feed"
                data = {
                    'message': caption,
                    'access_token': access_token,
                }
                resp = requests.post(endpoint, data=data, timeout=15)

            payload = resp.json()

            if resp.status_code in [200, 201]:
                post_id = payload.get('id') or payload.get('post_id')
                post_url = f"https://facebook.com/{post_id}"
                if post_id:
                    try:
                        pm_resp = requests.get(
                            f"{cls.BASE_URL}/{post_id}",
                            params={'fields': 'permalink_url', 'access_token': access_token},
                            timeout=10,
                        )
                        if pm_resp.ok:
                            permalink = pm_resp.json().get('permalink_url')
                            if permalink:
                                post_url = (
                                    f"https://www.facebook.com{permalink}"
                                    if permalink.startswith('/')
                                    else permalink
                                )
                    except Exception:
                        pass
                return {
                    'success': True,
                    'post_id': post_id,
                    'url': post_url,
                    'payload': payload
                }
            else:
                return {
                    'success': False,
                    'error': payload.get('error', {}).get('message', 'Unknown FB error'),
                    'payload': payload,
                }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    @classmethod
    def _wait_for_ig_container(cls, creation_id: str, access_token: str, max_attempts: int = 30, delay_seconds: int = 3) -> tuple[bool, dict]:
        """Polls Instagram media container status until FINISHED (or ERROR/EXPIRED/timeout)."""
        status_endpoint = f"{cls.BASE_URL}/{creation_id}"
        last_payload = {}
        for _ in range(max_attempts):
            resp = requests.get(
                status_endpoint,
                params={'fields': 'status_code,status', 'access_token': access_token},
                timeout=15,
            )
            last_payload = resp.json()
            status_code = last_payload.get('status_code')
            if status_code == 'FINISHED':
                return True, last_payload
            if status_code in ('ERROR', 'EXPIRED'):
                return False, last_payload
            time.sleep(delay_seconds)
        return False, {'error': 'Timed out waiting for Instagram container processing', 'last_status': last_payload}

    @classmethod
    def _publish_to_instagram(cls, ig_user_id: str, access_token: str, job: SocialJob, caption: str, async_ig: bool = False) -> dict:
        if not (ig_user_id and access_token):
            return {
                'success': True,
                'post_id': f"ig_mock_{job.job_code}",
                'url': 'https://instagram.com/rana_shujaa_farooq_adv',
                'note': 'Meta credentials not configured; simulated test post registered.'
            }

        try:
            local_path = cls._resolve_local_media_path(job.media_url)
            is_video = job.format in ['reel', 'both'] and job.media_url and job.media_type == 'video'

            # Step 1: Create Container
            container_endpoint = f"{cls.BASE_URL}/{ig_user_id}/media"
            container_data = {
                'caption': caption,
                'access_token': access_token,
            }

            if is_video:
                container_data['media_type'] = 'REELS'
                if local_path:
                    # Resumable upload requires no video_url; binary is uploaded to rupload.facebook.com
                    container_data['upload_type'] = 'resumable'
                elif job.media_url.startswith(('http://', 'https://')):
                    container_data['video_url'] = job.media_url
                else:
                    return {'success': False, 'error': f"Local video file not found for media_url={job.media_url}"}
            else:
                if not job.media_url or not job.media_url.startswith(('http://', 'https://')):
                    return {'success': False, 'error': f"Instagram photo requires a public HTTP(S) image_url (got {job.media_url})"}
                container_data['image_url'] = job.media_url

            c_resp = requests.post(container_endpoint, data=container_data, timeout=30)
            c_json = c_resp.json()

            creation_id = c_json.get('id')
            if not creation_id:
                return {
                    'success': False,
                    'error': c_json.get('error', {}).get('message', 'Failed to create container'),
                    'payload': c_json,
                }

            # Step 1b: If using resumable upload for local video, push binary bytes to rupload URI
            if is_video and local_path:
                upload_uri = c_json.get('uri') or f"https://rupload.facebook.com/ig-api-upload/{cls.GRAPH_API_VERSION}/{creation_id}"
                video_bytes = local_path.read_bytes()
                u_resp = requests.post(
                    upload_uri,
                    headers={
                        'Authorization': f'OAuth {access_token}',
                        'offset': '0',
                        'file_size': str(len(video_bytes)),
                    },
                    data=video_bytes,
                    timeout=120,
                )
                u_json = u_resp.json() if u_resp.content else {}
                if u_resp.status_code not in [200, 201] or u_json.get('success') is False:
                    return {
                        'success': False,
                        'error': u_json.get('debug_info', {}).get('message') or u_json.get('error', {}).get('message') or f"Resumable upload failed ({u_resp.status_code})",
                        'payload': u_json,
                    }

            # Step 2: Poll container status until FINISHED for video/reels
            if is_video:
                if async_ig:
                    try:
                        st_resp = requests.get(
                            f"{cls.BASE_URL}/{creation_id}",
                            params={'fields': 'status_code,status', 'access_token': access_token},
                            timeout=10,
                        )
                        st_json = st_resp.json() if st_resp.ok else {}
                    except Exception:
                        st_json = {}
                    st_code = st_json.get('status_code')
                    if st_code in ('ERROR', 'EXPIRED'):
                        return {
                            'success': False,
                            'error': 'Instagram could not process this video. Please try again.',
                            'payload': st_json,
                        }
                    if st_code != 'FINISHED':
                        return {
                            'success': True,
                            'pending_ig': True,
                            'ig_container_id': creation_id,
                            'payload': st_json,
                        }
                else:
                    ready, status_payload = cls._wait_for_ig_container(creation_id, access_token)
                    if not ready:
                        return {
                            'success': False,
                            'error': 'Instagram is still processing your video. Please wait a moment and try again.',
                            'payload': status_payload,
                        }

            # Step 3: Publish Container
            publish_endpoint = f"{cls.BASE_URL}/{ig_user_id}/media_publish"
            p_resp = requests.post(publish_endpoint, data={
                'creation_id': creation_id,
                'access_token': access_token,
            }, timeout=30)
            p_json = p_resp.json()

            if p_resp.status_code in [200, 201]:
                published_id = p_json.get('id', creation_id)
                permalink = f"https://instagram.com/p/{creation_id}/"
                try:
                    pm_resp = requests.get(
                        f"{cls.BASE_URL}/{published_id}",
                        params={'fields': 'permalink', 'access_token': access_token},
                        timeout=15,
                    )
                    if pm_resp.ok:
                        permalink = pm_resp.json().get('permalink', permalink)
                except Exception:
                    pass

                return {
                    'success': True,
                    'post_id': published_id,
                    'url': permalink,
                    'payload': p_json
                }
            else:
                return {
                    'success': False,
                    'error': p_json.get('error', {}).get('message', 'Failed to publish IG container'),
                    'payload': p_json,
                }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    @classmethod
    def check_and_publish_ig_container(cls, job: SocialJob) -> dict:
        """
        Single non-blocking check for a pending Instagram container.
        If FINISHED, calls media_publish immediately (<2s, Vercel-safe).
        """
        creation_id = (job.ig_container_id or '').strip()
        if not creation_id:
            return {
                'done': True,
                'success': job.status == 'published',
                'url': job.post_url,
                'error': job.error_message,
            }

        _, access_token, ig_user_id = cls._get_credentials()
        if not access_token or not ig_user_id:
            return {'done': True, 'success': False, 'error': 'Instagram credentials are missing.'}

        try:
            st_resp = requests.get(
                f"{cls.BASE_URL}/{creation_id}",
                params={'fields': 'status_code,status', 'access_token': access_token},
                timeout=10,
            )
            st_json = st_resp.json() if st_resp.content else {}
            err_obj = st_json.get('error') if isinstance(st_json, dict) else None
            if st_resp.status_code == 403 or (isinstance(err_obj, dict) and err_obj.get('code') in (4, 17, 32, 613)):
                err_msg = 'Meta API hourly rate limit reached. Please wait a few minutes and tap Retry.'
                if job.status != 'published':
                    job.status = 'failed'
                job.error_message = f"Instagram: {err_msg}"
                job.save()
                return {'done': True, 'success': False, 'error': err_msg}
            st_code = st_json.get('status_code')
        except Exception:
            return {'done': False, 'status': 'IN_PROGRESS'}

        if st_code in ('IN_PROGRESS', None, ''):
            return {'done': False, 'status': st_code or 'IN_PROGRESS'}

        if st_code in ('ERROR', 'EXPIRED'):
            err_msg = 'Instagram could not process this video. Please try again.'
            PublishingLog.objects.create(
                job=job,
                platform='instagram',
                status='failed',
                response_payload=st_json,
                error_message=err_msg,
            )
            job.ig_container_id = None
            if job.status != 'published':
                job.status = 'failed'
            job.error_message = f"Instagram: {err_msg}"
            job.save()
            return {'done': True, 'success': False, 'error': err_msg}

        if st_code == 'FINISHED':
            p_resp = requests.post(
                f"{cls.BASE_URL}/{ig_user_id}/media_publish",
                data={'creation_id': creation_id, 'access_token': access_token},
                timeout=15,
            )
            p_json = p_resp.json() if p_resp.content else {}
            if p_resp.status_code in [200, 201]:
                published_id = p_json.get('id', creation_id)
                permalink = f"https://instagram.com/p/{creation_id}/"
                try:
                    pm_resp = requests.get(
                        f"{cls.BASE_URL}/{published_id}",
                        params={'fields': 'permalink', 'access_token': access_token},
                        timeout=10,
                    )
                    if pm_resp.ok:
                        permalink = pm_resp.json().get('permalink', permalink)
                except Exception:
                    pass

                ig_res = {'success': True, 'post_id': published_id, 'url': permalink, 'payload': p_json}
                PublishingLog.objects.create(
                    job=job,
                    platform='instagram',
                    meta_post_id=published_id,
                    status='success',
                    response_payload=ig_res,
                )
                job.ig_container_id = None
                job.status = 'published'
                job.published_at = job.published_at or timezone.now()
                job.post_url = permalink
                job.error_message = None
                job.save()
                return {'done': True, 'success': True, 'url': permalink}

            err_msg = p_json.get('error', {}).get('message', 'Failed to publish Instagram video.')
            PublishingLog.objects.create(
                job=job,
                platform='instagram',
                status='failed',
                response_payload=p_json,
                error_message=err_msg,
            )
            job.ig_container_id = None
            if job.status != 'published':
                job.status = 'failed'
            job.error_message = f"Instagram: {err_msg}"
            job.save()
            return {'done': True, 'success': False, 'error': err_msg}

        return {'done': False, 'status': st_code}

    @classmethod
    def _get_credentials(cls) -> tuple[str, str, str]:
        config = GlobalRateLimitConfig.get_config()
        page_id = config.meta_page_id or getattr(settings, 'META_PAGE_ID', '') or os.getenv('META_PAGE_ID', '')
        page_token = config.meta_page_access_token or getattr(settings, 'META_PAGE_ACCESS_TOKEN', '') or os.getenv('META_PAGE_ACCESS_TOKEN', '')
        ig_user_id = config.meta_instagram_account_id or getattr(settings, 'META_INSTAGRAM_ACCOUNT_ID', '') or os.getenv('META_INSTAGRAM_ACCOUNT_ID', '')
        return page_id, page_token, ig_user_id

    @classmethod
    def _graph_get(
        cls,
        path: str,
        params: dict | None = None,
        token: str = '',
        job_id: str | None = None,
        timeout: int = 10,
        quiet_unsupported: bool = False,
    ) -> tuple[bool, dict, dict | None]:
        """
        Executes a single Meta Graph API GET request.
        Returns (ok, json_payload, error_info). Never swallows errors silently.
        """
        clean_path = path.lstrip('/')
        url = f"{cls.BASE_URL}/{clean_path}"
        req_params = dict(params or {})
        if token:
            req_params['access_token'] = token

        try:
            resp = requests.get(url, params=req_params, timeout=timeout)
            try:
                payload = resp.json() if resp.content else {}
            except Exception:
                payload = {}

            if resp.ok and isinstance(payload, dict) and 'error' not in payload:
                return True, payload, None

            err_obj = payload.get('error', {}) if isinstance(payload, dict) else {}
            code = err_obj.get('code')
            subcode = err_obj.get('error_subcode')
            msg = err_obj.get('message') or (resp.text[:240] if resp.text else f"HTTP {resp.status_code}")

            err_info = {
                'path': clean_path,
                'status': resp.status_code,
                'code': code,
                'subcode': subcode,
                'message': msg,
            }
            msg_lower = str(msg).lower()
            is_unsupported = (
                code == 100
                or 'unsupported' in msg_lower
                or 'valid insights metric' in msg_lower
                or 'nonexisting field' in msg_lower
            )
            if quiet_unsupported and is_unsupported:
                logger.info(
                    "Meta Graph API unsupported metric/field [job=%s path=%s status=%s code=%s subcode=%s]: %s",
                    job_id, clean_path, resp.status_code, code, subcode, msg,
                )
            else:
                logger.warning(
                    "Meta Graph API error [job=%s path=%s status=%s code=%s subcode=%s]: %s",
                    job_id, clean_path, resp.status_code, code, subcode, msg,
                )
            return False, payload if isinstance(payload, dict) else {}, err_info
        except Exception as exc:
            err_info = {
                'path': clean_path,
                'status': None,
                'code': None,
                'subcode': None,
                'message': str(exc),
            }
            logger.warning(
                "Meta Graph API request exception [job=%s path=%s]: %s",
                job_id, clean_path, exc,
            )
            return False, {}, err_info

    @staticmethod
    def _extract_insight_value(payload: dict) -> int | None:
        """Extracts a numeric value from Meta /insights response (values[0] or total_value)."""
        data_list = payload.get('data') if isinstance(payload, dict) else None
        if not data_list or not isinstance(data_list, list):
            return None
        item = data_list[0] or {}
        vals = item.get('values')
        if isinstance(vals, list) and vals:
            raw = vals[0].get('value')
            if isinstance(raw, (int, float)):
                return int(raw)
        total_val = item.get('total_value')
        if isinstance(total_val, dict) and isinstance(total_val.get('value'), (int, float)):
            return int(total_val['value'])
        return None

    PERMISSION_ERROR_CODES = {10, 200, 190, 3}
    RATE_LIMIT_CODES = {4, 17, 32, 613}

    @classmethod
    def _is_permission_error(cls, err_info: dict | None) -> bool:
        if not err_info:
            return False
        return err_info.get('code') in cls.PERMISSION_ERROR_CODES or err_info.get('status') in (401, 403)

    @classmethod
    def _is_rate_limit_error(cls, err_info: dict | None) -> bool:
        if not err_info:
            return False
        return err_info.get('code') in cls.RATE_LIMIT_CODES or err_info.get('status') == 429

    @staticmethod
    def _build_structured_error(job_code: str, platform: str, err_info: dict, default_needs: str) -> dict:
        code = err_info.get('code')
        if code in (4, 17, 32, 613) or err_info.get('status') == 429:
            kind = 'rate_limit'
            needs = 'Meta API rate limit reached; retry shortly'
        elif code == 190 or err_info.get('status') == 401:
            kind = 'token'
            needs = 'valid Meta access token'
        elif code in (10, 200, 3) or err_info.get('status') == 403:
            kind = 'permission'
            needs = default_needs
        else:
            kind = 'api'
            needs = default_needs
        return {
            'job_id': job_code,
            'platform': platform,
            'code': code,
            'kind': kind,
            'needs': needs,
            'message': err_info.get('message') or 'Meta Graph API error',
        }

    @staticmethod
    def _derive_page_post_id_from_permalink(page_id: str, permalink_url: str) -> str | None:
        """Best-effort extraction of {page_id}_{post_id} from a Facebook permalink_url."""
        if not page_id or not permalink_url:
            return None
        import re
        m = re.search(r'(?:story_fbid=|/posts/|/videos/|/reel/)(\d+)', permalink_url)
        if m:
            return f"{page_id}_{m.group(1)}"
        return None

    @classmethod
    def sync_job_engagement(cls, job: SocialJob, debug: bool = False) -> dict:
        """
        Fetches latest likes/reactions, comments, shares, views, and reach
        from Meta Graph API for a published job and persists them on SocialJob.
        Never overwrites existing DB metrics with 0 when a Graph API call fails.
        Stops immediately on permission/token errors (codes 10, 200, 190, 3).
        """
        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return {
                'updated': False,
                'errors': [{
                    'job_id': job.job_code,
                    'platform': 'meta',
                    'code': 190,
                    'kind': 'token',
                    'needs': 'META_PAGE_ACCESS_TOKEN',
                    'message': 'Meta access token is not configured.',
                }],
            }

        logs = job.publishing_logs.filter(status='success').exclude(meta_post_id__isnull=True)
        if not logs.exists():
            return {'updated': False, 'errors': []}

        total_likes = 0
        total_comments = 0
        total_shares = 0
        total_reach = 0
        total_views = 0

        has_likes = False
        has_comments = False
        has_shares = False
        has_reach = False
        has_views = False

        errors: list[dict] = []
        raw_debug: list[dict] = []
        metric_sources: dict[str, list[str]] = {
            'likes': [],
            'comments': [],
            'shares': [],
            'views': [],
            'reach': [],
            'impressions': [],
        }

        def add_source(metric: str, source_str: str):
            if debug and source_str not in metric_sources[metric]:
                metric_sources[metric].append(source_str)

        def record_call(platform: str, label: str, path: str, params: dict, ok: bool, payload: dict, err: dict | None):
            if debug:
                raw_debug.append({
                    'platform': platform,
                    'step': label,
                    'path': path,
                    'params': params,
                    'ok': ok,
                    'response': payload,
                    'error': err,
                })

        for log in logs:
            post_id = (log.meta_post_id or '').strip()
            if not post_id or post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
                continue

            log_vals: dict[str, int] = {}
            for _once in (1,):
                if log.platform == 'facebook':
                    token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
                    is_page_post_node = '_' in post_id
                    fb_perm_stopped = False

                    if is_page_post_node:
                        # Page Post node ({page_id}_{post_id}): ONLY reactions/comments/shares & /{id}/insights
                        page_post_id = post_id

                        # Likes (reactions.summary(total_count), fallback likes.summary(total_count))
                        r_params = {'fields': 'reactions.summary(total_count)'}
                        r_ok, r_data, r_err = cls._graph_get(page_post_id, r_params, token, job_id=job.job_code)
                        record_call('facebook', 'reactions', page_post_id, r_params, r_ok, r_data, r_err)
                        if cls._is_permission_error(r_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', r_err, 'pages_read_engagement'))
                            continue

                        reactions_count = (r_data.get('reactions') or {}).get('summary', {}).get('total_count') if r_ok else None
                        if reactions_count is not None:
                            val = int(reactions_count)
                            total_likes += val
                            has_likes = True
                            log_vals['likes'] = val
                            add_source('likes', f"graph:/{page_post_id}?fields=reactions.summary(total_count)")
                        else:
                            l_params = {'fields': 'likes.summary(total_count)'}
                            l_ok, l_data, l_err = cls._graph_get(page_post_id, l_params, token, job_id=job.job_code)
                            record_call('facebook', 'likes_fallback', page_post_id, l_params, l_ok, l_data, l_err)
                            if cls._is_permission_error(l_err):
                                errors.append(cls._build_structured_error(job.job_code, 'facebook', l_err, 'pages_read_engagement'))
                                continue
                            likes_count = (l_data.get('likes') or {}).get('summary', {}).get('total_count') if l_ok else None
                            if likes_count is not None:
                                val = int(likes_count)
                                total_likes += val
                                has_likes = True
                                log_vals['likes'] = val
                                add_source('likes', f"graph:/{page_post_id}?fields=likes.summary(total_count)")

                        # Comments
                        c_params = {'fields': 'comments.summary(total_count)'}
                        c_ok, c_data, c_err = cls._graph_get(page_post_id, c_params, token, job_id=job.job_code)
                        record_call('facebook', 'comments', page_post_id, c_params, c_ok, c_data, c_err)
                        if cls._is_permission_error(c_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', c_err, 'pages_read_engagement'))
                            continue
                        if c_ok:
                            comments_count = (c_data.get('comments') or {}).get('summary', {}).get('total_count')
                            if comments_count is not None:
                                val = int(comments_count)
                                total_comments += val
                                has_comments = True
                                log_vals['comments'] = val
                                add_source('comments', f"graph:/{page_post_id}?fields=comments.summary(total_count)")

                        # Shares (absent 'shares' means 0, not an error)
                        s_params = {'fields': 'shares'}
                        s_ok, s_data, s_err = cls._graph_get(page_post_id, s_params, token, job_id=job.job_code, quiet_unsupported=True)
                        record_call('facebook', 'shares', page_post_id, s_params, s_ok, s_data, s_err)
                        if cls._is_permission_error(s_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', s_err, 'pages_read_engagement'))
                            continue
                        if s_ok:
                            val = int((s_data.get('shares') or {}).get('count') or 0)
                            total_shares += val
                            has_shares = True
                            log_vals['shares'] = val
                            add_source('shares', f"graph:/{page_post_id}?fields=shares")

                        # Views on Page Post node: post_media_view -> post_video_views (do NOT mix impressions into views)
                        for metric_name in ('post_media_view', 'post_video_views'):
                            i_path = f"{page_post_id}/insights"
                            i_params = {'metric': metric_name}
                            i_ok, i_data, i_err = cls._graph_get(i_path, i_params, token, job_id=job.job_code, quiet_unsupported=True)
                            record_call('facebook', f'insights_{metric_name}', i_path, i_params, i_ok, i_data, i_err)
                            if cls._is_permission_error(i_err) or cls._is_rate_limit_error(i_err):
                                errors.append(cls._build_structured_error(job.job_code, 'facebook', i_err, 'read_insights'))
                                fb_perm_stopped = True
                                break
                            if i_ok:
                                val = cls._extract_insight_value(i_data)
                                if val is not None:
                                    total_views += val
                                    has_views = True
                                    log_vals['views'] = val
                                    add_source('views', f"graph:/{i_path}?metric={metric_name}")
                                    break

                        if fb_perm_stopped:
                            continue

                        # Impressions on Page Post node (stored separately from Views)
                        imp_path = f"{page_post_id}/insights"
                        imp_params = {'metric': 'post_impressions'}
                        imp_ok, imp_data, imp_err = cls._graph_get(imp_path, imp_params, token, job_id=job.job_code, quiet_unsupported=True)
                        record_call('facebook', 'insights_post_impressions', imp_path, imp_params, imp_ok, imp_data, imp_err)
                        if cls._is_permission_error(imp_err) or cls._is_rate_limit_error(imp_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', imp_err, 'read_insights'))
                            continue
                        if imp_ok:
                            val = cls._extract_insight_value(imp_data)
                            if val is not None:
                                log_vals['impressions'] = val
                                add_source('impressions', f"graph:/{imp_path}?metric=post_impressions")

                        # Reach on Page Post node: post_total_media_view_unique -> post_impressions_unique
                        for metric_name in ('post_total_media_view_unique', 'post_impressions_unique'):
                            i_path = f"{page_post_id}/insights"
                            i_params = {'metric': metric_name}
                            i_ok, i_data, i_err = cls._graph_get(i_path, i_params, token, job_id=job.job_code, quiet_unsupported=True)
                            record_call('facebook', f'insights_{metric_name}', i_path, i_params, i_ok, i_data, i_err)
                            if cls._is_permission_error(i_err):
                                errors.append(cls._build_structured_error(job.job_code, 'facebook', i_err, 'read_insights'))
                                fb_perm_stopped = True
                                break
                            if i_ok:
                                val = cls._extract_insight_value(i_data)
                                if val is not None:
                                    total_reach += val
                                    has_reach = True
                                    log_vals['reach'] = val
                                    add_source('reach', f"graph:/{i_path}?metric={metric_name}")
                                    break

                    else:
                        # Video/Reel node (no '_'): NEVER request fields=post_id
                        video_id = post_id
                        v_params = {'fields': 'likes.summary(true),comments.summary(true),views,permalink_url'}
                        v_ok, v_data, v_err = cls._graph_get(video_id, v_params, token, job_id=job.job_code)
                        record_call('facebook', 'video_fields', video_id, v_params, v_ok, v_data, v_err)
                        if cls._is_permission_error(v_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', v_err, 'pages_read_engagement'))
                            continue

                        video_plain_views = None
                        derived_page_post_id = None
                        if v_ok:
                            v_likes = (v_data.get('likes') or {}).get('summary', {}).get('total_count')
                            if v_likes is not None:
                                val = int(v_likes)
                                total_likes += val
                                has_likes = True
                                log_vals['likes'] = val
                                add_source('likes', f"graph:/{video_id}?fields=likes.summary(true)")
                            v_comments = (v_data.get('comments') or {}).get('summary', {}).get('total_count')
                            if v_comments is not None:
                                val = int(v_comments)
                                total_comments += val
                                has_comments = True
                                log_vals['comments'] = val
                                add_source('comments', f"graph:/{video_id}?fields=comments.summary(true)")
                            if isinstance(v_data.get('views'), (int, float)):
                                video_plain_views = int(v_data['views'])
                            derived_page_post_id = cls._derive_page_post_id_from_permalink(
                                page_id, str(v_data.get('permalink_url') or '')
                            )

                        # Optional shares via derived page_post_id (failure must not break anything)
                        if derived_page_post_id:
                            s_params = {'fields': 'shares'}
                            s_ok, s_data, s_err = cls._graph_get(
                                derived_page_post_id, s_params, token, job_id=job.job_code, quiet_unsupported=True
                            )
                            record_call('facebook', 'shares_derived', derived_page_post_id, s_params, s_ok, s_data, s_err)
                            if cls._is_permission_error(s_err):
                                errors.append(cls._build_structured_error(job.job_code, 'facebook', s_err, 'pages_read_engagement'))
                                continue
                            if s_ok:
                                val = int((s_data.get('shares') or {}).get('count') or 0)
                                total_shares += val
                                has_shares = True
                                log_vals['shares'] = val
                                add_source('shares', f"graph:/{derived_page_post_id}?fields=shares")

                        # Views on Video node: video_insights total_video_views -> derived page post views -> plain views field
                        fb_video_views_found = False
                        vi_path = f"{video_id}/video_insights"
                        vi_params = {'metric': 'total_video_views'}
                        vi_ok, vi_data, vi_err = cls._graph_get(
                            vi_path, vi_params, token, job_id=job.job_code, quiet_unsupported=True
                        )
                        record_call('facebook', 'video_insights_total_video_views', vi_path, vi_params, vi_ok, vi_data, vi_err)
                        if cls._is_permission_error(vi_err) or cls._is_rate_limit_error(vi_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', vi_err, 'read_insights'))
                            fb_perm_stopped = True
                        elif vi_ok:
                            val = cls._extract_insight_value(vi_data)
                            if val is not None:
                                total_views += val
                                has_views = True
                                fb_video_views_found = True
                                log_vals['views'] = val
                                add_source('views', f"graph:/{vi_path}?metric=total_video_views")

                        if not fb_video_views_found and not fb_perm_stopped and derived_page_post_id:
                            for metric_name in ('post_media_view', 'post_video_views'):
                                dp_path = f"{derived_page_post_id}/insights"
                                dp_params = {'metric': metric_name}
                                dp_ok, dp_data, dp_err = cls._graph_get(
                                    dp_path, dp_params, token, job_id=job.job_code, quiet_unsupported=True
                                )
                                record_call('facebook', f'derived_insights_{metric_name}', dp_path, dp_params, dp_ok, dp_data, dp_err)
                                if cls._is_permission_error(dp_err) or cls._is_rate_limit_error(dp_err):
                                    errors.append(cls._build_structured_error(job.job_code, 'facebook', dp_err, 'read_insights'))
                                    fb_perm_stopped = True
                                    break
                                if dp_ok:
                                    val = cls._extract_insight_value(dp_data)
                                    if val is not None:
                                        total_views += val
                                        has_views = True
                                        fb_video_views_found = True
                                        log_vals['views'] = val
                                        add_source('views', f"graph:/{dp_path}?metric={metric_name}")
                                        break

                        if not fb_video_views_found and video_plain_views is not None:
                            total_views += video_plain_views
                            has_views = True
                            log_vals['views'] = video_plain_views
                            add_source('views', f"graph:/{video_id}?fields=views")

                        if fb_perm_stopped:
                            continue

                        # Impressions on Video node (stored separately from Views)
                        vi_imp_params = {'metric': 'total_video_impressions'}
                        vi_imp_ok, vi_imp_data, vi_imp_err = cls._graph_get(
                            vi_path, vi_imp_params, token, job_id=job.job_code, quiet_unsupported=True
                        )
                        record_call('facebook', 'video_insights_total_video_impressions', vi_path, vi_imp_params, vi_imp_ok, vi_imp_data, vi_imp_err)
                        if cls._is_permission_error(vi_imp_err) or cls._is_rate_limit_error(vi_imp_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', vi_imp_err, 'read_insights'))
                            continue
                        if vi_imp_ok:
                            val = cls._extract_insight_value(vi_imp_data)
                            if val is not None:
                                log_vals['impressions'] = val
                                add_source('impressions', f"graph:/{vi_path}?metric=total_video_impressions")

                        # Reach on Video node: video_insights total_video_impressions_unique
                        vi_path = f"{video_id}/video_insights"
                        vi_params = {'metric': 'total_video_impressions_unique'}
                        vi_ok, vi_data, vi_err = cls._graph_get(
                            vi_path, vi_params, token, job_id=job.job_code, quiet_unsupported=True
                        )
                        record_call('facebook', 'video_insights_total_video_impressions_unique', vi_path, vi_params, vi_ok, vi_data, vi_err)
                        if cls._is_permission_error(vi_err):
                            errors.append(cls._build_structured_error(job.job_code, 'facebook', vi_err, 'read_insights'))
                            continue
                        if vi_ok:
                            val = cls._extract_insight_value(vi_data)
                            if val is not None:
                                total_reach += val
                                has_reach = True
                                log_vals['reach'] = val
                                add_source('reach', f"graph:/{vi_path}?metric=total_video_impressions_unique")

                elif log.platform == 'instagram':
                    # a) Basic media fields
                    ig_params = {'fields': 'like_count,comments_count,media_type,media_product_type,permalink'}
                    ig_ok, ig_data, ig_err = cls._graph_get(post_id, ig_params, page_token, job_id=job.job_code)
                    record_call('instagram', 'media_fields', post_id, ig_params, ig_ok, ig_data, ig_err)
                    if cls._is_permission_error(ig_err):
                        errors.append(cls._build_structured_error(job.job_code, 'instagram', ig_err, 'instagram_basic'))
                        continue
                    if ig_ok:
                        if ig_data.get('like_count') is not None:
                            val = int(ig_data['like_count'])
                            total_likes += val
                            has_likes = True
                            log_vals['likes'] = val
                            add_source('likes', f"graph:/{post_id}?fields=like_count")
                        if ig_data.get('comments_count') is not None:
                            val = int(ig_data['comments_count'])
                            total_comments += val
                            has_comments = True
                            log_vals['comments'] = val
                            add_source('comments', f"graph:/{post_id}?fields=comments_count")

                    # b) Insights: each metric in its own request; keep views, plays, impressions, reach, shares, saved separate
                    ig_views_found = False
                    for metric_name in ('views', 'plays', 'impressions', 'reach', 'shares', 'saved'):
                        ins_path = f"{post_id}/insights"
                        ins_params = {'metric': metric_name}
                        ins_ok, ins_data, ins_err = cls._graph_get(
                            ins_path, ins_params, page_token, job_id=job.job_code, quiet_unsupported=True
                        )
                        record_call('instagram', f'insights_{metric_name}', ins_path, ins_params, ins_ok, ins_data, ins_err)
                        if cls._is_permission_error(ins_err) or cls._is_rate_limit_error(ins_err):
                            errors.append(
                                cls._build_structured_error(job.job_code, 'instagram', ins_err, 'instagram_manage_insights')
                            )
                            break
                        if ins_ok:
                            val = cls._extract_insight_value(ins_data)
                            if val is not None:
                                if metric_name == 'views':
                                    total_views += val
                                    has_views = True
                                    ig_views_found = True
                                    log_vals['views'] = val
                                    add_source('views', f"graph:/{ins_path}?metric=views")
                                elif metric_name == 'plays':
                                    log_vals['plays'] = val
                                    if not ig_views_found:
                                        total_views += val
                                        has_views = True
                                        ig_views_found = True
                                        log_vals['views'] = val
                                        add_source('views', f"graph:/{ins_path}?metric=plays")
                                elif metric_name == 'impressions':
                                    log_vals['impressions'] = val
                                    add_source('impressions', f"graph:/{ins_path}?metric=impressions")
                                elif metric_name == 'reach':
                                    total_reach += val
                                    has_reach = True
                                    log_vals['reach'] = val
                                    add_source('reach', f"graph:/{ins_path}?metric=reach")
                                elif metric_name == 'shares':
                                    total_shares += val
                                    has_shares = True
                                    log_vals['shares'] = val
                                    add_source('shares', f"graph:/{ins_path}?metric=shares")
                                elif metric_name == 'saved':
                                    log_vals['saves'] = val

            if not debug:
                payload_copy = dict(log.response_payload) if isinstance(log.response_payload, dict) else {}
                if log_vals:
                    existing_metrics = dict(payload_copy.get('metrics') or {})
                    existing_metrics.update(log_vals)
                    payload_copy['metrics'] = existing_metrics
                payload_copy['metrics_updated_at'] = timezone.now().isoformat()
                plat_errors = [e for e in errors if e.get('platform') == log.platform]
                if 'views' in log_vals or 'reach' in log_vals:
                    payload_copy['metrics_status'] = 'available'
                    payload_copy['metrics_needs'] = ''
                elif any(e.get('kind') in ('permission', 'token') for e in plat_errors):
                    payload_copy['metrics_status'] = 'permission_missing'
                    payload_copy['metrics_needs'] = ', '.join(sorted({e.get('needs', '') for e in plat_errors if e.get('needs')}))
                elif plat_errors:
                    payload_copy['metrics_status'] = 'error'
                else:
                    payload_copy['metrics_status'] = 'unavailable'
                log.response_payload = payload_copy
                log.save(update_fields=['response_payload'])

        update_fields: list[str] = []
        if has_likes:
            job.likes = total_likes
            update_fields.append('likes')
        if has_comments:
            job.comments = total_comments
            update_fields.append('comments')
        if has_shares:
            job.shares = total_shares
            update_fields.append('shares')
        if has_reach:
            job.reach = str(total_reach)
            update_fields.append('reach')
        if has_views:
            job.views = str(total_views)
            update_fields.append('views')

        updated = bool(update_fields)
        if not debug:
            # Always touch updated_at so the 5-minute sync throttle records the attempt
            update_fields.append('updated_at')
            job.save(update_fields=update_fields)

        if has_views or has_reach:
            insights_status = 'ok'
            insights_needs = ''
        else:
            perm_needs = sorted({
                e['needs'] for e in errors
                if e.get('kind') in ('permission', 'token') and e.get('needs')
            })
            if perm_needs:
                insights_status = 'permission_missing'
                insights_needs = ', '.join(perm_needs)
            elif errors:
                insights_status = 'error'
                insights_needs = ''
            else:
                insights_status = 'ok'
                insights_needs = ''

        result = {
            'updated': updated,
            'errors': errors,
            'insights_status': insights_status,
            'needs': insights_needs,
        }
        if debug:
            result['raw'] = raw_debug
            result['sources'] = {
                k: (v[0] if len(v) == 1 else (v if v else None))
                for k, v in metric_sources.items()
            }
            result['resolved_metrics'] = {
                'likes': {'value': total_likes if has_likes else None, 'source': result['sources']['likes']},
                'comments': {'value': total_comments if has_comments else None, 'source': result['sources']['comments']},
                'shares': {'value': total_shares if has_shares else None, 'source': result['sources']['shares']},
                'reach': {'value': total_reach if has_reach else None, 'source': result['sources']['reach']},
                'views': {'value': total_views if has_views else None, 'source': result['sources']['views']},
            }
        return result

    @classmethod
    def resolve_download_media_url(cls, job: SocialJob) -> str | None:
        """
        Fetches a fresh downloadable media URL from Meta Graph API for a published job
        when SocialJob.media_url is missing or expired.
        """
        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return None

        logs = job.publishing_logs.filter(status='success').exclude(meta_post_id__isnull=True).order_by('-created_at')
        for log in logs:
            post_id = (log.meta_post_id or '').strip()
            if not post_id or post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
                continue

            if log.platform == 'instagram':
                ok, data, _ = cls._graph_get(
                    post_id, {'fields': 'media_url,thumbnail_url'}, page_token, job_id=job.job_code, quiet_unsupported=True
                )
                if ok:
                    url = data.get('media_url') or data.get('thumbnail_url')
                    if url:
                        return url

            elif log.platform == 'facebook':
                token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
                if '_' in post_id:
                    ok, data, _ = cls._graph_get(
                        post_id, {'fields': 'full_picture'}, token, job_id=job.job_code, quiet_unsupported=True
                    )
                    if ok and data.get('full_picture'):
                        return data['full_picture']
                else:
                    ok, data, _ = cls._graph_get(
                        post_id, {'fields': 'source,picture'}, token, job_id=job.job_code, quiet_unsupported=True
                    )
                    if ok:
                        url = data.get('source') or data.get('picture')
                        if url:
                            return url
        return None

    @classmethod
    def delete_facebook_post(cls, job: SocialJob) -> tuple[bool, str | None]:
        """
        Deletes the Facebook Page Post or Video via Graph API DELETE /{meta_post_id}.
        Returns (ok, error_message).
        If Meta reports the post no longer exists, returns (True, None) so history cleanup proceeds.
        """
        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return False, 'Meta access token is not configured.'

        fb_log = (
            job.publishing_logs.filter(platform='facebook', status='success')
            .exclude(meta_post_id__isnull=True)
            .order_by('-created_at')
            .first()
        )
        if not fb_log or not fb_log.meta_post_id:
            return True, None

        post_id = fb_log.meta_post_id.strip()
        if post_id.startswith(('fb_mock_', 'simulated_')):
            return True, None

        token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
        try:
            resp = requests.delete(
                f"{cls.BASE_URL}/{post_id}",
                params={'access_token': token},
                timeout=15,
            )
            try:
                payload = resp.json() if resp.content else {}
            except Exception:
                payload = {}

            if resp.ok and payload.get('success', True):
                return True, None

            err_obj = payload.get('error', {}) if isinstance(payload, dict) else {}
            code = err_obj.get('code')
            subcode = err_obj.get('error_subcode')
            msg = err_obj.get('message') or f"HTTP {resp.status_code}"
            msg_lower = str(msg).lower()

            # Treat already-deleted / non-existent post as deleted
            if resp.status_code == 404 or (code == 100 and ('does not exist' in msg_lower or subcode == 33)):
                return True, None

            if code in (10, 200) or resp.status_code == 403:
                return False, 'Missing permission: pages_manage_posts'
            if code == 190 or resp.status_code == 401:
                return False, 'Meta access token expired or invalid'
            return False, str(msg)[:200]
        except Exception as exc:
            logger.warning("Facebook delete failed [job=%s post=%s]: %s", job.job_code, post_id, exc)
            return False, str(exc)[:200]

    @classmethod
    def cleanup_expired_published_reels(cls, retention_days: int = 3) -> int:
        """
        Deletes reel videos from Supabase Storage once `retention_days` (default 3)
        have elapsed after publication.
        Syncs final engagement metrics first and preserves the SocialJob history record.
        Returns the number of purged reel videos.
        """
        from automation.services.storage_service import StorageService

        cutoff = timezone.now() - timedelta(days=retention_days)
        expired_jobs = SocialJob.objects.filter(
            status='published',
            format__in=['reel', 'both'],
            media_type='video',
            published_at__isnull=False,
            published_at__lte=cutoff,
            media_deleted_at__isnull=True,
        ).exclude(media_url__isnull=True).exclude(media_url='')

        cleaned = 0
        for job in expired_jobs:
            # Sync final likes/comments/reach before removing video
            cls.sync_job_engagement(job)

            if job.media_url:
                StorageService.delete_file(job.media_url)
            if job.raw_prompt_video_url:
                StorageService.delete_file(job.raw_prompt_video_url)

            job.media_url = None
            job.raw_prompt_video_url = None
            job.media_deleted_at = timezone.now()
            job.save(update_fields=['media_url', 'raw_prompt_video_url', 'media_deleted_at', 'updated_at'])
            cleaned += 1

        return cleaned

    @classmethod
    def resolve_post_permalink(cls, platform: str, meta_post_id: str, is_video: bool = False) -> str | None:
        """
        Fetches the exact live permalink for an existing Facebook or Instagram post/reel
        from Meta Graph API using its `meta_post_id`.
        """
        if not meta_post_id or meta_post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
            return None

        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return None

        try:
            if platform == 'facebook':
                token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
                resp = requests.get(
                    f"{cls.BASE_URL}/{meta_post_id}",
                    params={'fields': 'permalink_url', 'access_token': token},
                    timeout=10,
                )
                if resp.ok:
                    permalink = resp.json().get('permalink_url')
                    if permalink:
                        return f"https://www.facebook.com{permalink}" if permalink.startswith('/') else permalink
                if page_id and is_video:
                    return f"https://www.facebook.com/{page_id}/videos/{meta_post_id}/"
                return f"https://www.facebook.com/{meta_post_id}"

            if platform == 'instagram':
                resp = requests.get(
                    f"{cls.BASE_URL}/{meta_post_id}",
                    params={'fields': 'permalink', 'access_token': page_token},
                    timeout=10,
                )
                if resp.ok:
                    permalink = resp.json().get('permalink')
                    if permalink:
                        return permalink
        except Exception as e:
            print(f"Permalink resolution warning for {platform}/{meta_post_id}: {e}")

        return None

    @classmethod
    def backfill_published_urls(cls, limit: int = 30) -> int:
        """
        Updates older published SocialJob / PublishingLog records with exact
        Facebook and Instagram reel/post permalinks from Meta Graph API.
        """
        generic_urls = {
            '',
            'https://facebook.com/ranashujaafarooqadv',
            'https://instagram.com/rana_shujaa_farooq_adv',
        }
        logs = (
            PublishingLog.objects.filter(status='success')
            .exclude(meta_post_id__isnull=True)
            .exclude(meta_post_id='')
            .select_related('job')
            .order_by('-created_at')[:limit]
        )

        updated_count = 0
        for log in logs:
            payload = dict(log.response_payload) if isinstance(log.response_payload, dict) else {}
            current_url = (payload.get('url') or '').strip()
            needs_refresh = (
                not current_url
                or current_url in generic_urls
                or (log.platform == 'instagram' and '/p/' in current_url and current_url.rstrip('/').rsplit('/', 1)[-1].isdigit())
            )
            if not needs_refresh:
                continue

            is_video = log.job.media_type == 'video' or log.job.format in ('reel', 'both')
            exact_url = cls.resolve_post_permalink(log.platform, log.meta_post_id, is_video=is_video)
            if exact_url and exact_url != current_url:
                payload['url'] = exact_url
                log.response_payload = payload
                log.save(update_fields=['response_payload'])
                if not log.job.post_url or log.job.post_url in generic_urls:
                    log.job.post_url = exact_url
                    log.job.save(update_fields=['post_url', 'updated_at'])
                updated_count += 1

        return updated_count

    @classmethod
    def get_history_start_date(cls) -> datetime:
        """Cutoff date: only keep/import history from 4 Dec 2026 (Asia/Karachi) onward."""
        return datetime(2026, 12, 4, 0, 0, 0, tzinfo=ZoneInfo('Asia/Karachi'))

    @classmethod
    def sync_recent_meta_posts(
        cls,
        limit: int = 25,
        errors_out: list[dict] | None = None,
        max_pages: int = 5,
    ) -> int:
        """
        Fetches published posts/reels from the connected Facebook Page and
        Instagram account (from 4 Dec 2026 onward) with pagination support,
        imports missing ones into SocialJob + PublishingLog, and updates
        engagement fields on existing ones.
        """
        page_id, page_token, ig_user_id = cls._get_credentials()
        if not page_token:
            return 0

        cutoff_dt = cls.get_history_start_date()
        imported = 0

        def _update_log_metrics(log_obj: PublishingLog, metrics_delta: dict):
            if not metrics_delta:
                return
            payload_copy = dict(log_obj.response_payload) if isinstance(log_obj.response_payload, dict) else {}
            existing_metrics = dict(payload_copy.get('metrics') or {})
            existing_metrics.update(metrics_delta)
            payload_copy['metrics'] = existing_metrics
            log_obj.response_payload = payload_copy
            log_obj.save(update_fields=['response_payload'])

        # 1. Import/update from Instagram Business/Creator Account (paginated)
        if ig_user_id:
            try:
                next_url: str | None = f"{cls.BASE_URL}/{ig_user_id}/media"
                next_params: dict | None = {
                    'fields': 'id,caption,media_type,media_product_type,media_url,permalink,timestamp,like_count,comments_count',
                    'limit': limit,
                    'access_token': page_token,
                }
                for _page in range(max_pages):
                    if not next_url:
                        break
                    resp = requests.get(next_url, params=next_params, timeout=15)
                    next_params = None  # paging.next already embeds query params
                    if not resp.ok:
                        if errors_out is not None:
                            errors_out.append({
                                'job_id': 'import',
                                'platform': 'instagram',
                                'code': resp.status_code,
                                'kind': 'rate_limit' if resp.status_code == 429 else ('token' if resp.status_code in (400, 401) else 'api'),
                                'message': (resp.text or f'HTTP {resp.status_code}')[:180],
                            })
                        break

                    body = resp.json()
                    hit_cutoff = False
                    for item in body.get('data', []):
                        ig_id = str(item.get('id') or '').strip()
                        if not ig_id:
                            continue

                        ts_str = item.get('timestamp')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            hit_cutoff = True
                            continue

                        existing_log = PublishingLog.objects.select_related('job').filter(
                            platform='instagram', meta_post_id=ig_id
                        ).first()
                        if existing_log and existing_log.job:
                            ejob = existing_log.job
                            if ejob.status != 'deleted':
                                update_fields = []
                                log_delta: dict[str, int] = {}
                                if item.get('like_count') is not None:
                                    ejob.likes = int(item['like_count'])
                                    log_delta['likes'] = ejob.likes
                                    update_fields.append('likes')
                                if item.get('comments_count') is not None:
                                    ejob.comments = int(item['comments_count'])
                                    log_delta['comments'] = ejob.comments
                                    update_fields.append('comments')
                                if update_fields:
                                    update_fields.append('updated_at')
                                    ejob.save(update_fields=update_fields)
                                _update_log_metrics(existing_log, log_delta)
                            continue

                        caption = (item.get('caption') or '').strip()
                        first_line = caption.splitlines()[0][:120] if caption else 'Instagram Legal Publication'
                        is_vid = item.get('media_type') == 'VIDEO' or item.get('media_product_type') == 'REELS'
                        permalink = item.get('permalink') or ''
                        job = SocialJob.objects.create(
                            transcript=first_line,
                            detected_topic=first_line,
                            avatar_reply='Synced from Instagram account.',
                            platform='instagram',
                            format='reel' if is_vid else 'post',
                            schedule='now',
                            status='published',
                            progress=100,
                            active_agent='publisher',
                            status_message='Synced from Instagram',
                            caption=caption,
                            media_type='video' if is_vid else 'image',
                            media_url=item.get('media_url'),
                            published_at=pub_dt,
                            post_url=permalink,
                            likes=int(item.get('like_count') or 0),
                            comments=int(item.get('comments_count') or 0),
                        )
                        PublishingLog.objects.create(
                            job=job,
                            platform='instagram',
                            meta_post_id=ig_id,
                            status='success',
                            response_payload={'id': ig_id, 'url': permalink},
                        )
                        cls.sync_job_engagement(job)
                        imported += 1

                    next_url = (body.get('paging') or {}).get('next') if not hit_cutoff else None
            except Exception as e:
                print(f"Instagram history import warning: {e}")
                if errors_out is not None:
                    errors_out.append({'job_id': 'import', 'platform': 'instagram', 'kind': 'exception', 'message': str(e)[:180]})

        # 2. Import/update from Facebook Page (published_posts + videos, paginated)
        if page_id:
            try:
                token = cls._resolve_page_access_token(page_id, page_token)
                next_url = f"{cls.BASE_URL}/{page_id}/published_posts"
                next_params = {
                    'fields': 'id,message,created_time,permalink_url,reactions.summary(total_count),comments.summary(total_count),shares',
                    'limit': limit,
                    'access_token': token,
                }
                for _page in range(max_pages):
                    if not next_url:
                        break
                    resp = requests.get(next_url, params=next_params, timeout=15)
                    next_params = None
                    if not resp.ok:
                        if errors_out is not None:
                            errors_out.append({
                                'job_id': 'import',
                                'platform': 'facebook',
                                'code': resp.status_code,
                                'kind': 'rate_limit' if resp.status_code == 429 else ('token' if resp.status_code in (400, 401) else 'api'),
                                'message': (resp.text or f'HTTP {resp.status_code}')[:180],
                            })
                        break

                    body = resp.json()
                    hit_cutoff = False
                    for item in body.get('data', []):
                        fb_id = str(item.get('id') or '').strip()
                        if not fb_id:
                            continue

                        ts_str = item.get('created_time')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            hit_cutoff = True
                            continue

                        likes_cnt = (item.get('reactions') or {}).get('summary', {}).get('total_count')
                        comments_cnt = (item.get('comments') or {}).get('summary', {}).get('total_count')
                        shares_cnt = (item.get('shares') or {}).get('count')

                        existing_log = PublishingLog.objects.select_related('job').filter(
                            platform='facebook', meta_post_id=fb_id
                        ).first()
                        if existing_log and existing_log.job:
                            ejob = existing_log.job
                            if ejob.status != 'deleted':
                                update_fields = []
                                log_delta = {}
                                if likes_cnt is not None:
                                    ejob.likes = int(likes_cnt)
                                    log_delta['likes'] = ejob.likes
                                    update_fields.append('likes')
                                if comments_cnt is not None:
                                    ejob.comments = int(comments_cnt)
                                    log_delta['comments'] = ejob.comments
                                    update_fields.append('comments')
                                if shares_cnt is not None:
                                    ejob.shares = int(shares_cnt)
                                    log_delta['shares'] = ejob.shares
                                    update_fields.append('shares')
                                if update_fields:
                                    update_fields.append('updated_at')
                                    ejob.save(update_fields=update_fields)
                                _update_log_metrics(existing_log, log_delta)
                            continue

                        msg = (item.get('message') or '').strip()
                        first_line = msg.splitlines()[0][:120] if msg else 'Facebook Legal Publication'
                        permalink = item.get('permalink_url') or f"https://www.facebook.com/{fb_id}"
                        is_vid = '/videos/' in permalink or '/reel/' in permalink

                        job = SocialJob.objects.create(
                            transcript=first_line,
                            detected_topic=first_line,
                            avatar_reply='Synced from Facebook Page.',
                            platform='facebook',
                            format='reel' if is_vid else 'post',
                            schedule='now',
                            status='published',
                            progress=100,
                            active_agent='publisher',
                            status_message='Synced from Facebook',
                            caption=msg,
                            media_type='video' if is_vid else 'image',
                            published_at=pub_dt,
                            post_url=permalink,
                            likes=int(likes_cnt or 0),
                            comments=int(comments_cnt or 0),
                            shares=int(shares_cnt or 0),
                        )
                        PublishingLog.objects.create(
                            job=job,
                            platform='facebook',
                            meta_post_id=fb_id,
                            status='success',
                            response_payload={'id': fb_id, 'url': permalink},
                        )
                        cls.sync_job_engagement(job)
                        imported += 1

                    next_url = (body.get('paging') or {}).get('next') if not hit_cutoff else None
            except Exception as e:
                print(f"Facebook history import warning: {e}")
                if errors_out is not None:
                    errors_out.append({'job_id': 'import', 'platform': 'facebook', 'kind': 'exception', 'message': str(e)[:180]})

        return imported

