from datetime import datetime, time
from zoneinfo import ZoneInfo
from django.db.models import Q
from django.utils import timezone
from automation.models import GlobalRateLimitConfig, SocialJob


class QuotaService:
    @staticmethod
    def get_date_range(target_date=None):
        """Returns the start and end of the given date (or today) in the configured timezone."""
        config = GlobalRateLimitConfig.get_config()
        tz_name = config.timezone_name or 'Asia/Karachi'
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = ZoneInfo('Asia/Karachi')

        if target_date is None:
            target_date = timezone.now().astimezone(tz).date()
        start_of_day = datetime.combine(target_date, time.min, tzinfo=tz)
        end_of_day = datetime.combine(target_date, time.max, tzinfo=tz)
        return start_of_day, end_of_day

    @staticmethod
    def get_today_range():
        """Returns the start and end of the current day in the configured timezone."""
        return QuotaService.get_date_range(None)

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
    def check_daily_limits(cls, requested_format='reel', client_ip=None, target_date=None, exclude_job_id=None):
        """
        Checks if the daily rate limit for the requested format has been exceeded
        on target_date (defaults to today), including already-scheduled ('pending') jobs.
        Default: 1 video per day, 1 post per day.
        Configurable via Django Admin in GlobalRateLimitConfig.
        
        Returns:
            (allowed: bool, reason: str, usage_info: dict)
        """
        config = GlobalRateLimitConfig.get_config()
        start_of_day, end_of_day = cls.get_date_range(target_date)
        date_label = start_of_day.strftime('%b %d, %Y')

        # Count ONLY AI-generated jobs (exclude user-uploaded media) on target_date
        day_jobs = SocialJob.objects.filter(
            (
                (
                    Q(created_at__gte=start_of_day, created_at__lte=end_of_day)
                    | Q(published_at__gte=start_of_day, published_at__lte=end_of_day)
                )
                & Q(status__in=['processing', 'completed', 'published'])
            )
            | Q(status='pending', scheduled_for__gte=start_of_day, scheduled_for__lte=end_of_day),
            is_user_uploaded=False,
        ).distinct()

        if exclude_job_id:
            day_jobs = day_jobs.exclude(id=exclude_job_id)

        videos_count = day_jobs.filter(format__in=['reel', 'both']).count()
        posts_count = day_jobs.filter(format__in=['post', 'both']).count()

        usage_info = {
            'videos_used_today': videos_count,
            'max_videos_per_day': config.daily_video_limit,
            'posts_used_today': posts_count,
            'max_posts_per_day': config.daily_post_limit,
            'timezone': config.timezone_name,
            'date': start_of_day.strftime('%Y-%m-%d'),
        }

        # Check video limits
        if requested_format in ['reel', 'both']:
            if videos_count >= config.daily_video_limit:
                msg = (
                    f"Daily video slot for {date_label} is already booked ({videos_count}/{config.daily_video_limit}). "
                    "Please pick another date or delete the scheduled reel from History to free this slot."
                    if target_date is not None
                    else f"Daily video generation limit reached ({videos_count}/{config.daily_video_limit} videos today). "
                    "Please schedule for another date or delete a scheduled reel from History."
                )
                return (False, msg, usage_info)

        # Check post limits
        if requested_format in ['post', 'both']:
            if posts_count >= config.daily_post_limit:
                msg = (
                    f"Daily post slot for {date_label} is already booked ({posts_count}/{config.daily_post_limit}). "
                    "Please pick another date or delete the scheduled post from History to free this slot."
                    if target_date is not None
                    else f"Daily post generation limit reached ({posts_count}/{config.daily_post_limit} posts today). "
                    "Please schedule for another date or delete a scheduled post from History."
                )
                return (False, msg, usage_info)

        return (True, "", usage_info)
