from datetime import datetime, time
from zoneinfo import ZoneInfo
from django.db.models import Q
from django.utils import timezone
from automation.models import GlobalRateLimitConfig, SocialJob


class QuotaService:
    @staticmethod
    def get_today_range():
        """Returns the start and end of the current day in the configured timezone."""
        config = GlobalRateLimitConfig.get_config()
        tz_name = config.timezone_name or 'Asia/Karachi'
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = ZoneInfo('Asia/Karachi')

        now_in_tz = timezone.now().astimezone(tz)
        start_of_day = datetime.combine(now_in_tz.date(), time.min, tzinfo=tz)
        end_of_day = datetime.combine(now_in_tz.date(), time.max, tzinfo=tz)
        return start_of_day, end_of_day

    @classmethod
    def check_active_generation(cls, client_ip=None):
        """
        Concurrency guard:
        If allow_parallel_jobs is False, checks if there is any job currently
        in 'queued' or 'processing' state.
        Returns the active SocialJob if found, else None.
        """
        config = GlobalRateLimitConfig.get_config()
        if config.allow_parallel_jobs:
            return None

        # Look for any job currently processing
        active_job = SocialJob.objects.filter(
            status__in=['queued', 'processing']
        ).first()

        return active_job

    @classmethod
    def check_daily_limits(cls, requested_format='reel', client_ip=None):
        """
        Checks if the daily rate limit for the requested format has been exceeded.
        Default: 1 video per day, 1 post per day.
        Configurable via Django Admin in GlobalRateLimitConfig.
        
        Returns:
            (allowed: bool, reason: str, usage_info: dict)
        """
        config = GlobalRateLimitConfig.get_config()
        start_of_day, end_of_day = cls.get_today_range()

        # Query jobs counted toward today's quota:
        # - queued/processing/completed jobs created or updated today (covers drafts created earlier and approved today)
        # - published jobs published today (or created today if published_at is unset), so engagement syncs on older posts don't consume today's quota
        today_jobs = SocialJob.objects.filter(
            (
                Q(status__in=['queued', 'processing', 'completed'])
                & (
                    Q(created_at__gte=start_of_day, created_at__lte=end_of_day)
                    | Q(updated_at__gte=start_of_day, updated_at__lte=end_of_day)
                )
            )
            | (
                Q(status='published')
                & (
                    Q(published_at__gte=start_of_day, published_at__lte=end_of_day)
                    | Q(published_at__isnull=True, created_at__gte=start_of_day, created_at__lte=end_of_day)
                )
            )
        ).distinct()

        videos_today = today_jobs.filter(format__in=['reel', 'both']).count()
        posts_today = today_jobs.filter(format__in=['post', 'both']).count()

        usage_info = {
            'videos_used_today': videos_today,
            'max_videos_per_day': config.daily_video_limit,
            'posts_used_today': posts_today,
            'max_posts_per_day': config.daily_post_limit,
            'timezone': config.timezone_name,
        }

        # Check video limits
        if requested_format in ['reel', 'both']:
            if videos_today >= config.daily_video_limit:
                return (
                    False,
                    f"Daily video generation limit reached ({videos_today}/{config.daily_video_limit} videos today). "
                    f"To manage AI costs, only {config.daily_video_limit} video is allowed per day. "
                    "Rate limits can be adjusted in Django Admin.",
                    usage_info
                )

        # Check post limits
        if requested_format in ['post', 'both']:
            if posts_today >= config.daily_post_limit:
                return (
                    False,
                    f"Daily post generation limit reached ({posts_today}/{config.daily_post_limit} posts today). "
                    f"To manage AI costs, only {config.daily_post_limit} post is allowed per day. "
                    "Rate limits can be adjusted in Django Admin.",
                    usage_info
                )

        return (True, "", usage_info)
