from datetime import timedelta
from zoneinfo import ZoneInfo
from django.utils import timezone
from rest_framework import serializers
from automation.models import SocialJob, GlobalRateLimitConfig, PublishingLog


class SocialJobSerializer(serializers.ModelSerializer):
    # Map model fields to frontend SocialJob format
    id = serializers.CharField(source='job_code', read_only=True)
    uuid = serializers.UUIDField(source='id', read_only=True)
    detectedTopic = serializers.CharField(source='detected_topic')
    avatarReply = serializers.CharField(source='avatar_reply')
    statuteReference = serializers.CharField(source='statute_reference', allow_blank=True)
    previewGraphic = serializers.JSONField(source='preview_graphic', required=False)
    scheduledTimeText = serializers.CharField(source='scheduled_time_text', required=False, allow_null=True)
    mediaUrl = serializers.CharField(source='media_url', required=False, allow_null=True)
    mediaType = serializers.CharField(source='media_type', required=False)
    videoDuration = serializers.IntegerField(source='video_duration', required=False)
    audioLanguage = serializers.CharField(source='audio_language', required=False)
    isUserUploaded = serializers.BooleanField(source='is_user_uploaded', required=False)
    activeAgent = serializers.CharField(source='active_agent', required=False)
    statusMessage = serializers.CharField(source='status_message', required=False)

    class Meta:
        model = SocialJob
        fields = [
            'id',
            'uuid',
            'transcript',
            'detectedTopic',
            'avatarReply',
            'platform',
            'format',
            'videoDuration',
            'audioLanguage',
            'schedule',
            'scheduledTimeText',
            'status',
            'progress',
            'activeAgent',
            'statusMessage',
            'caption',
            'hashtags',
            'statuteReference',
            'previewGraphic',
            'mediaType',
            'mediaUrl',
            'isUserUploaded',
            'post_url',
            'likes',
            'shares',
            'comments',
            'views',
            'reach',
            'created_at',
            'published_at',
        ]


class HistoryRecordSerializer(serializers.ModelSerializer):
    """Formats a SocialJob as a HistoryRecord for the frontend drawer."""
    id = serializers.CharField(source='job_code')
    title = serializers.CharField(source='detected_topic')
    captionExcerpt = serializers.SerializerMethodField()
    timestamp = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    engagement = serializers.SerializerMethodField()
    postUrl = serializers.CharField(source='post_url')
    mediaUrl = serializers.CharField(source='media_url', allow_null=True)
    mediaType = serializers.CharField(source='media_type')
    mediaExpired = serializers.SerializerMethodField()
    mediaExpiresAt = serializers.SerializerMethodField()
    facebookUrl = serializers.SerializerMethodField()
    instagramUrl = serializers.SerializerMethodField()
    platformMetrics = serializers.SerializerMethodField()
    publishedAt = serializers.SerializerMethodField()
    scheduledFor = serializers.SerializerMethodField()

    class Meta:
        model = SocialJob
        fields = [
            'id',
            'title',
            'transcript',
            'platform',
            'format',
            'timestamp',
            'status',
            'engagement',
            'caption',
            'captionExcerpt',
            'likes',
            'shares',
            'comments',
            'views',
            'reach',
            'postUrl',
            'facebookUrl',
            'instagramUrl',
            'platformMetrics',
            'mediaUrl',
            'mediaType',
            'mediaExpired',
            'mediaExpiresAt',
            'publishedAt',
            'scheduledFor',
        ]

    def _get_platform_url(self, obj, platform: str):
        log = obj.publishing_logs.filter(platform=platform, status='success').order_by('-created_at').first()
        if log:
            if isinstance(log.response_payload, dict) and log.response_payload.get('url'):
                return log.response_payload.get('url')
            if log.meta_post_id and not log.meta_post_id.startswith(('fb_mock_', 'ig_mock_', 'simulated_')):
                if platform == 'facebook':
                    return f"https://www.facebook.com/{log.meta_post_id}"
        if obj.post_url:
            if platform == 'facebook' and 'facebook.com' in obj.post_url:
                return obj.post_url
            if platform == 'instagram' and 'instagram.com' in obj.post_url:
                return obj.post_url
        return None

    def get_facebookUrl(self, obj):
        return self._get_platform_url(obj, 'facebook')

    def get_instagramUrl(self, obj):
        return self._get_platform_url(obj, 'instagram')

    def get_publishedAt(self, obj):
        dt = obj.published_at or obj.created_at
        return dt.isoformat() if dt else None

    def get_platformMetrics(self, obj):
        result = {}
        for plat in ('facebook', 'instagram'):
            log = obj.publishing_logs.filter(platform=plat, status='success').order_by('-created_at').first()
            if log and isinstance(log.response_payload, dict) and isinstance(log.response_payload.get('metrics'), dict):
                entry = dict(log.response_payload['metrics'])
                if log.response_payload.get('metrics_updated_at'):
                    entry['metrics_updated_at'] = log.response_payload['metrics_updated_at']
                if log.response_payload.get('metrics_status'):
                    entry['metrics_status'] = log.response_payload['metrics_status']
                if log.response_payload.get('metrics_needs'):
                    entry['metrics_needs'] = log.response_payload['metrics_needs']
                result[plat] = entry
        return result or None

    def get_mediaExpired(self, obj):
        return bool(obj.media_deleted_at)

    def get_mediaExpiresAt(self, obj):
        if obj.status == 'published' and obj.published_at and obj.media_url and obj.media_type == 'video':
            return self._format_local_dt(obj.published_at + timedelta(days=3))
        return None

    def get_captionExcerpt(self, obj):
        if obj.caption:
            return obj.caption[:85] + ("..." if len(obj.caption) > 85 else "")
        return "Legal advisory publication by Rana Shujaa Farooq Adv."

    def _format_local_dt(self, dt):
        if not dt:
            return ''
        config = GlobalRateLimitConfig.get_config()
        tz_name = config.timezone_name or 'Asia/Karachi'
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = ZoneInfo('Asia/Karachi')
        local_dt = timezone.localtime(dt, timezone=tz) if timezone.is_aware(dt) else dt
        return local_dt.strftime("%b %d at %I:%M %p")

    def get_timestamp(self, obj):
        if obj.status == 'pending' and obj.scheduled_for:
            return self._format_local_dt(obj.scheduled_for)
        if obj.published_at:
            return self._format_local_dt(obj.published_at)
        return self._format_local_dt(obj.created_at)

    def get_status(self, obj):
        if obj.status == 'published':
            return 'Published'
        if obj.status == 'pending' or (obj.status == 'completed' and obj.schedule != 'now'):
            return 'Scheduled'
        if obj.status in ('queued', 'processing', 'completed'):
            return 'In Progress'
        if obj.status == 'failed':
            return 'Failed'
        return 'In Progress'

    def get_engagement(self, obj):
        if obj.status == 'published':
            return f"Live · {obj.likes} likes · {obj.shares} shares"
        elif obj.status == 'pending':
            sched_str = self._format_local_dt(obj.scheduled_for) if obj.scheduled_for else (obj.scheduled_time_text or 'Future date')
            return f"Pending · Scheduled for {sched_str}"
        elif obj.schedule == 'evening':
            return "Scheduled for Evening 6:00 PM · Meta Graph Queue"
        return "Draft Ready for Verification"

    def get_scheduledFor(self, obj):
        if obj.scheduled_for:
            return self._format_local_dt(obj.scheduled_for)
        return obj.scheduled_time_text


class QuotaConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = GlobalRateLimitConfig
        fields = [
            'daily_video_limit',
            'daily_post_limit',
            'max_video_duration',
            'video_resolution',
            'outro_adds_extra_duration',
            'allow_parallel_jobs',
            'timezone_name',
            'advocate_name',
            'advocate_title',
            'advocate_phone',
            'advocate_chambers',
            'active_outro_card_url',
            'active_watermark_url',
            'outro_prompt',
        ]

