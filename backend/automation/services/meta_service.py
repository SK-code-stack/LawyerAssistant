import os
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
import requests
from django.conf import settings
from django.utils import timezone
from automation.models import SocialJob, PublishingLog, GlobalRateLimitConfig


class MetaService:
    GRAPH_API_VERSION = 'v19.0'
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
    def sync_job_engagement(cls, job: SocialJob) -> bool:
        """
        Fetches latest likes/reactions, comments, shares, and reach/views
        from Meta Graph API for a published job and persists them on SocialJob.
        """
        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return False

        logs = job.publishing_logs.filter(status='success').exclude(meta_post_id__isnull=True)
        if not logs.exists():
            return False

        total_likes = 0
        total_comments = 0
        total_shares = 0
        total_reach = 0
        total_views = 0
        updated = False

        for log in logs:
            post_id = (log.meta_post_id or '').strip()
            if not post_id or post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
                continue

            try:
                if log.platform == 'facebook':
                    token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
                    resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}",
                        params={
                            'fields': 'reactions.summary(total_count),likes.summary(total_count),comments.summary(total_count)',
                            'access_token': token,
                        },
                        timeout=10,
                    )
                    if resp.ok:
                        data = resp.json()
                        reactions_count = data.get('reactions', {}).get('summary', {}).get('total_count')
                        likes_count = data.get('likes', {}).get('summary', {}).get('total_count')
                        total_likes += int(reactions_count if reactions_count is not None else (likes_count or 0))
                        total_comments += int(data.get('comments', {}).get('summary', {}).get('total_count') or 0)
                        updated = True

                    # Shares is only available on Post nodes (not Video nodes), so fetch separately
                    try:
                        sh_resp = requests.get(
                            f"{cls.BASE_URL}/{post_id}",
                            params={'fields': 'shares', 'access_token': token},
                            timeout=8,
                        )
                        if sh_resp.ok:
                            total_shares += int(sh_resp.json().get('shares', {}).get('count') or 0)
                    except Exception:
                        pass

                    # Try Facebook reach insights
                    ins_resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}/insights",
                        params={'metric': 'post_impressions_unique', 'access_token': token},
                        timeout=10,
                    )
                    if ins_resp.ok:
                        for item in ins_resp.json().get('data', []):
                            vals = item.get('values', [])
                            if vals:
                                total_reach += int(vals[0].get('value') or 0)

                elif log.platform == 'instagram':
                    resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}",
                        params={'fields': 'like_count,comments_count', 'access_token': page_token},
                        timeout=10,
                    )
                    if resp.ok:
                        data = resp.json()
                        total_likes += int(data.get('like_count') or 0)
                        total_comments += int(data.get('comments_count') or 0)
                        updated = True

                    ins_resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}/insights",
                        params={'metric': 'reach,plays,shares', 'access_token': page_token},
                        timeout=10,
                    )
                    if ins_resp.ok:
                        for item in ins_resp.json().get('data', []):
                            name = item.get('name')
                            vals = item.get('values', [])
                            val = int(vals[0].get('value') or 0) if vals else 0
                            if name == 'reach':
                                total_reach += val
                            elif name == 'plays':
                                total_views += val
                            elif name == 'shares':
                                total_shares += val
            except Exception as e:
                print(f"Meta engagement sync warning for {post_id}: {e}")

        if updated:
            job.likes = total_likes
            job.comments = total_comments
            job.shares = total_shares
            if total_reach > 0:
                job.reach = f"{total_reach:,}"
            if total_views > 0:
                job.views = f"{total_views:,}"
            job.save(update_fields=['likes', 'comments', 'shares', 'reach', 'views', 'updated_at'])
        return updated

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
    def sync_recent_meta_posts(cls, limit: int = 10) -> int:
        """
        Fetches recent published posts/reels from the connected Facebook Page and
        Instagram account (from 4 Dec 2026 onward) and imports any missing ones
        into SocialJob + PublishingLog.
        """
        page_id, page_token, ig_user_id = cls._get_credentials()
        if not page_token:
            return 0

        cutoff_dt = cls.get_history_start_date()
        imported = 0

        # 1. Import from Instagram Business/Creator Account
        if ig_user_id:
            try:
                resp = requests.get(
                    f"{cls.BASE_URL}/{ig_user_id}/media",
                    params={
                        'fields': 'id,caption,media_type,media_product_type,media_url,permalink,timestamp,like_count,comments_count',
                        'limit': limit,
                        'access_token': page_token,
                    },
                    timeout=15,
                )
                if resp.ok:
                    for item in resp.json().get('data', []):
                        ig_id = str(item.get('id') or '').strip()
                        if not ig_id:
                            continue
                        if PublishingLog.objects.filter(platform='instagram', meta_post_id=ig_id).exists():
                            continue

                        caption = (item.get('caption') or '').strip()
                        first_line = caption.splitlines()[0][:120] if caption else 'Instagram Legal Publication'
                        is_vid = item.get('media_type') == 'VIDEO' or item.get('media_product_type') == 'REELS'
                        ts_str = item.get('timestamp')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            continue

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
                        imported += 1
            except Exception as e:
                print(f"Instagram history import warning: {e}")

        # 2. Import from Facebook Page
        if page_id:
            try:
                token = cls._resolve_page_access_token(page_id, page_token)
                resp = requests.get(
                    f"{cls.BASE_URL}/{page_id}/published_posts",
                    params={
                        'fields': 'id,message,created_time,permalink_url,reactions.summary(total_count),comments.summary(total_count),shares',
                        'limit': limit,
                        'access_token': token,
                    },
                    timeout=15,
                )
                if resp.ok:
                    for item in resp.json().get('data', []):
                        fb_id = str(item.get('id') or '').strip()
                        if not fb_id:
                            continue
                        if PublishingLog.objects.filter(platform='facebook', meta_post_id=fb_id).exists():
                            continue

                        msg = (item.get('message') or '').strip()
                        first_line = msg.splitlines()[0][:120] if msg else 'Facebook Legal Publication'
                        permalink = item.get('permalink_url') or f"https://www.facebook.com/{fb_id}"
                        is_vid = '/videos/' in permalink or '/reel/' in permalink
                        ts_str = item.get('created_time')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            continue

                        likes_cnt = int(item.get('reactions', {}).get('summary', {}).get('total_count') or 0)
                        comments_cnt = int(item.get('comments', {}).get('summary', {}).get('total_count') or 0)
                        shares_cnt = int(item.get('shares', {}).get('count') or 0)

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
                            likes=likes_cnt,
                            comments=comments_cnt,
                            shares=shares_cnt,
                        )
                        PublishingLog.objects.create(
                            job=job,
                            platform='facebook',
                            meta_post_id=fb_id,
                            status='success',
                            response_payload={'id': fb_id, 'url': permalink},
                        )
                        imported += 1
            except Exception as e:
                print(f"Facebook history import warning: {e}")

        return imported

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
    def sync_job_engagement(cls, job: SocialJob) -> bool:
        """
        Fetches latest likes/reactions, comments, shares, and reach/views
        from Meta Graph API for a published job and persists them on SocialJob.
        """
        page_id, page_token, _ = cls._get_credentials()
        if not page_token:
            return False

        logs = job.publishing_logs.filter(status='success').exclude(meta_post_id__isnull=True)
        if not logs.exists():
            return False

        total_likes = 0
        total_comments = 0
        total_shares = 0
        total_reach = 0
        total_views = 0
        updated = False

        for log in logs:
            post_id = (log.meta_post_id or '').strip()
            if not post_id or post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
                continue

            try:
                if log.platform == 'facebook':
                    token = cls._resolve_page_access_token(page_id, page_token) if page_id else page_token
                    resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}",
                        params={
                            'fields': 'reactions.summary(total_count),likes.summary(total_count),comments.summary(total_count)',
                            'access_token': token,
                        },
                        timeout=10,
                    )
                    if resp.ok:
                        data = resp.json()
                        reactions_count = data.get('reactions', {}).get('summary', {}).get('total_count')
                        likes_count = data.get('likes', {}).get('summary', {}).get('total_count')
                        total_likes += int(reactions_count if reactions_count is not None else (likes_count or 0))
                        total_comments += int(data.get('comments', {}).get('summary', {}).get('total_count') or 0)
                        updated = True

                    # Shares is only available on Post nodes (not Video nodes), so fetch separately
                    try:
                        sh_resp = requests.get(
                            f"{cls.BASE_URL}/{post_id}",
                            params={'fields': 'shares', 'access_token': token},
                            timeout=8,
                        )
                        if sh_resp.ok:
                            total_shares += int(sh_resp.json().get('shares', {}).get('count') or 0)
                    except Exception:
                        pass

                    # Try Facebook reach insights
                    ins_resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}/insights",
                        params={'metric': 'post_impressions_unique', 'access_token': token},
                        timeout=10,
                    )
                    if ins_resp.ok:
                        for item in ins_resp.json().get('data', []):
                            vals = item.get('values', [])
                            if vals:
                                total_reach += int(vals[0].get('value') or 0)

                elif log.platform == 'instagram':
                    resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}",
                        params={'fields': 'like_count,comments_count', 'access_token': page_token},
                        timeout=10,
                    )
                    if resp.ok:
                        data = resp.json()
                        total_likes += int(data.get('like_count') or 0)
                        total_comments += int(data.get('comments_count') or 0)
                        updated = True

                    ins_resp = requests.get(
                        f"{cls.BASE_URL}/{post_id}/insights",
                        params={'metric': 'reach,plays,shares', 'access_token': page_token},
                        timeout=10,
                    )
                    if ins_resp.ok:
                        for item in ins_resp.json().get('data', []):
                            name = item.get('name')
                            vals = item.get('values', [])
                            val = int(vals[0].get('value') or 0) if vals else 0
                            if name == 'reach':
                                total_reach += val
                            elif name == 'plays':
                                total_views += val
                            elif name == 'shares':
                                total_shares += val
            except Exception as e:
                print(f"Meta engagement sync warning for {post_id}: {e}")

        if updated:
            job.likes = total_likes
            job.comments = total_comments
            job.shares = total_shares
            if total_reach > 0:
                job.reach = f"{total_reach:,}"
            if total_views > 0:
                job.views = f"{total_views:,}"
            job.save(update_fields=['likes', 'comments', 'shares', 'reach', 'views', 'updated_at'])
        return updated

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
    def sync_recent_meta_posts(cls, limit: int = 10) -> int:
        """
        Fetches recent published posts/reels from the connected Facebook Page and
        Instagram account (from 4 Dec 2026 onward) and imports any missing ones
        into SocialJob + PublishingLog.
        """
        page_id, page_token, ig_user_id = cls._get_credentials()
        if not page_token:
            return 0

        cutoff_dt = cls.get_history_start_date()
        imported = 0

        # 1. Import from Instagram Business/Creator Account
        if ig_user_id:
            try:
                resp = requests.get(
                    f"{cls.BASE_URL}/{ig_user_id}/media",
                    params={
                        'fields': 'id,caption,media_type,media_product_type,media_url,permalink,timestamp,like_count,comments_count',
                        'limit': limit,
                        'access_token': page_token,
                    },
                    timeout=15,
                )
                if resp.ok:
                    for item in resp.json().get('data', []):
                        ig_id = str(item.get('id') or '').strip()
                        if not ig_id:
                            continue
                        if PublishingLog.objects.filter(platform='instagram', meta_post_id=ig_id).exists():
                            continue

                        caption = (item.get('caption') or '').strip()
                        first_line = caption.splitlines()[0][:120] if caption else 'Instagram Legal Publication'
                        is_vid = item.get('media_type') == 'VIDEO' or item.get('media_product_type') == 'REELS'
                        ts_str = item.get('timestamp')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            continue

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
                        imported += 1
            except Exception as e:
                print(f"Instagram history import warning: {e}")

        # 2. Import from Facebook Page
        if page_id:
            try:
                token = cls._resolve_page_access_token(page_id, page_token)
                resp = requests.get(
                    f"{cls.BASE_URL}/{page_id}/published_posts",
                    params={
                        'fields': 'id,message,created_time,permalink_url,reactions.summary(total_count),comments.summary(total_count),shares',
                        'limit': limit,
                        'access_token': token,
                    },
                    timeout=15,
                )
                if resp.ok:
                    for item in resp.json().get('data', []):
                        fb_id = str(item.get('id') or '').strip()
                        if not fb_id:
                            continue
                        if PublishingLog.objects.filter(platform='facebook', meta_post_id=fb_id).exists():
                            continue

                        msg = (item.get('message') or '').strip()
                        first_line = msg.splitlines()[0][:120] if msg else 'Facebook Legal Publication'
                        permalink = item.get('permalink_url') or f"https://www.facebook.com/{fb_id}"
                        is_vid = '/videos/' in permalink or '/reel/' in permalink
                        ts_str = item.get('created_time')
                        pub_dt = timezone.now()
                        if ts_str:
                            try:
                                pub_dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
                            except Exception:
                                pass
                        if pub_dt < cutoff_dt:
                            continue

                        likes_cnt = int(item.get('reactions', {}).get('summary', {}).get('total_count') or 0)
                        comments_cnt = int(item.get('comments', {}).get('summary', {}).get('total_count') or 0)
                        shares_cnt = int(item.get('shares', {}).get('count') or 0)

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
                            likes=likes_cnt,
                            comments=comments_cnt,
                            shares=shares_cnt,
                        )
                        PublishingLog.objects.create(
                            job=job,
                            platform='facebook',
                            meta_post_id=fb_id,
                            status='success',
                            response_payload={'id': fb_id, 'url': permalink},
                        )
                        imported += 1
            except Exception as e:
                print(f"Facebook history import warning: {e}")

        return imported

