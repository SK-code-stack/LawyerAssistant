import uuid
from django.db import models
from django.utils import timezone
from django.conf import settings


class GlobalRateLimitConfig(models.Model):
    """
    Singleton configuration manageable directly through Django Admin.
    Allows changing daily quotas (1 video & 1 post per day default)
    and advocate details without code redeployment.
    """
    daily_video_limit = models.PositiveIntegerField(
        default=1,
        help_text="Maximum AI video (Reel) generations allowed per day (Default: 1 to manage costs)"
    )
    daily_post_limit = models.PositiveIntegerField(
        default=1,
        help_text="Maximum AI image (Post) generations allowed per day (Default: 1)"
    )
    max_video_duration = models.PositiveIntegerField(
        default=90,
        help_text="Maximum allowed video duration in seconds for security and cost control (Default: 90s, Min: 10s)"
    )
    video_resolution = models.CharField(
        max_length=10,
        choices=[('360p', '360p (Low Cost / Fast)'), ('720p', '720p (Standard HD)')],
        default='360p',
        help_text="Video generation resolution for Gemini Omni Flash (360p or 720p, editable in Django Admin)"
    )
    outro_adds_extra_duration = models.BooleanField(
        default=True,
        help_text="Checked (10+3s): adds 3s outro on top of selected duration (10s AI + 3s card = 13s). Unchecked (7+3s): includes 3s outro inside selected duration (7s AI + 3s card = 10s)."
    )
    allow_parallel_jobs = models.BooleanField(
        default=False,
        help_text="If False, prevents starting a new generation while another is PROCESSING"
    )
    timezone_name = models.CharField(
        max_length=64,
        default='Asia/Karachi',
        help_text="Timezone used to calculate the 24-hour daily quota reset window"
    )

    # Chambers Branding Configuration for 3-Second Outro Bumper Card
    advocate_name = models.CharField(
        max_length=255,
        default='Rana Shujaa Farooq Adv.',
        help_text="Advocate Name displayed on the 3-second Reel outro ad card"
    )
    advocate_title = models.CharField(
        max_length=255,
        default='Advocates & Legal Consultants · High Court Bar Association Lahore',
        help_text="Advocate title/credentials"
    )
    advocate_phone = models.CharField(
        max_length=64,
        default='+92 300 1234567',
        help_text="Chambers telephone / WhatsApp displayed on video outro"
    )
    advocate_chambers = models.CharField(
        max_length=255,
        default='4-Turner Road, Near High Court, Lahore',
        help_text="Chambers office address"
    )

    # Custom 3-Second Outro Studio: AI Prompt & Direct PC Upload
    outro_prompt = models.TextField(
        blank=True,
        default='',
        help_text="Custom AI Prompt to generate an Outro Card with Imagen/Gemini (e.g., 'High Court legal chambers vertical poster, navy blue and burnished gold typography, scales of justice, executive legal seal')."
    )
    custom_outro_image = models.ImageField(
        upload_to='outro_cards/',
        blank=True,
        null=True,
        help_text="Upload your own custom designed image from your PC. Required Specs: 1080 px (Width) × 1920 px (Height), 9:16 Vertical Reel Ratio (PNG or JPG under 5MB)."
    )
    active_outro_card_url = models.TextField(
        blank=True,
        default='',
        help_text="Currently active 3-second Outro Card URL used across all reels."
    )
    active_watermark_url = models.TextField(
        blank=True,
        default='',
        help_text="Currently active 1080x1920 transparent PNG watermark URL overlaid on generated reel content."
    )

    # Meta Graph API Credentials (editable from frontend Settings when token expires)
    meta_page_id = models.CharField(
        max_length=128,
        blank=True,
        default='',
        help_text="Facebook Page ID (overrides META_PAGE_ID from .env when set)"
    )
    meta_page_access_token = models.TextField(
        blank=True,
        default='',
        help_text="Meta Page Access Token (overrides META_PAGE_ACCESS_TOKEN from .env when set)"
    )
    meta_instagram_account_id = models.CharField(
        max_length=128,
        blank=True,
        default='',
        help_text="Instagram Business/Creator Account ID (overrides META_INSTAGRAM_ACCOUNT_ID from .env when set)"
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Global Rate Limit & Chambers Profile"
        verbose_name_plural = "Global Rate Limit & Chambers Profile"

    def __str__(self):
        return f"Rate Limits (Video: {self.daily_video_limit}/day, Post: {self.daily_post_limit}/day)"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # If user uploaded a new custom outro card from their PC, sync to active_outro_card_url
        if self.custom_outro_image:
            try:
                from automation.services.storage_service import StorageService
                with self.custom_outro_image.open('rb') as f:
                    file_bytes = f.read()
                file_name = self.custom_outro_image.name.split('/')[-1]
                url = StorageService.upload_file(file_bytes, f"pc_{file_name}", content_type="image/png")
                if url and self.active_outro_card_url != url:
                    GlobalRateLimitConfig.objects.filter(pk=self.pk).update(active_outro_card_url=url)
                    self.active_outro_card_url = url
            except Exception as e:
                print(f"Error syncing custom outro image: {e}")

    @classmethod
    def get_config(cls):
        """Returns the singleton config instance, creating it if not present."""
        from django.db.utils import OperationalError, ProgrammingError
        defaults = {
            'daily_video_limit': 1,
            'daily_post_limit': 1,
            'advocate_name': getattr(settings, 'ADVOCATE_NAME', 'Rana Shujaa Farooq Adv.'),
            'advocate_title': getattr(settings, 'ADVOCATE_TITLE', 'Advocates & Legal Consultants · High Court Bar Association Lahore'),
            'advocate_phone': getattr(settings, 'ADVOCATE_PHONE', '+92 300 1234567'),
            'advocate_chambers': getattr(settings, 'ADVOCATE_CHAMBERS', '4-Turner Road, Near High Court, Lahore'),
        }
        try:
            config, _ = cls.objects.get_or_create(pk=1, defaults=defaults)
            return config
        except (ProgrammingError, OperationalError):
            config, _ = cls.objects.defer('active_watermark_url').get_or_create(pk=1, defaults=defaults)
            config.__dict__['active_watermark_url'] = ''
            return config


class SocialJob(models.Model):
    PLATFORM_CHOICES = [
        ('instagram', 'Instagram'),
        ('facebook', 'Facebook'),
        ('both', 'Both (Instagram & Facebook)'),
    ]

    FORMAT_CHOICES = [
        ('post', 'Editorial Post (Graphic)'),
        ('reel', 'Awareness Reel (10-Second Video)'),
        ('both', 'Both (Post & Reel)'),
    ]

    SCHEDULE_CHOICES = [
        ('now', 'Publish Immediately'),
        ('evening', 'This Evening (6:00 PM)'),
        ('pick_time', 'Custom Schedule'),
    ]

    STATUS_CHOICES = [
        ('draft', 'Draft (Awaiting Advocate Approval)'),
        ('pending', 'Pending (Scheduled for Future Date)'),
        ('queued', 'Queued'),
        ('processing', 'Processing (AI Agent Generation)'),
        ('completed', 'Completed (Ready for Inspection / Publish)'),
        ('published', 'Published to Social Media'),
        ('failed', 'Failed'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    job_code = models.CharField(max_length=32, unique=True, db_index=True)

    transcript = models.TextField(help_text="User's original voice or typed legal command")
    detected_topic = models.CharField(max_length=255)
    avatar_reply = models.TextField(help_text="Personal Chief of Staff response in Urdu/English")

    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES, default='both')
    format = models.CharField(max_length=20, choices=FORMAT_CHOICES, default='reel')
    video_duration = models.PositiveIntegerField(
        default=10,
        help_text="Configured duration in seconds (10 to 90 seconds, default: 10s)"
    )
    audio_language = models.CharField(
        max_length=16,
        choices=[('english', 'English'), ('urdu', 'Urdu')],
        default='english',
        help_text="Requested spoken audio language for generated reel"
    )
    schedule = models.CharField(max_length=20, choices=SCHEDULE_CHOICES, default='now')
    scheduled_time_text = models.CharField(max_length=64, blank=True, null=True)
    scheduled_for = models.DateTimeField(blank=True, null=True, help_text="Scheduled future date/time for pending posts")

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', db_index=True)
    progress = models.PositiveIntegerField(default=0)
    active_agent = models.CharField(max_length=50, default='researcher')
    status_message = models.CharField(max_length=255, default='Initializing legal review...')

    # Generated Copy & Compliance
    caption = models.TextField(blank=True, default='')
    hashtags = models.JSONField(default=list, blank=True)
    statute_reference = models.CharField(max_length=255, blank=True, default='')
    preview_graphic = models.JSONField(default=dict, blank=True)

    # Generated Media Assets (Supabase CDN)
    is_user_uploaded = models.BooleanField(
        default=False,
        help_text="True if media was uploaded by the user (does not count toward daily AI generation limits)"
    )
    media_type = models.CharField(max_length=20, choices=[('image', 'Image'), ('video', 'Video'), ('none', 'None')], default='none')
    media_url = models.TextField(blank=True, null=True, help_text="Supabase CDN URL for 10-sec reel or graphic")
    raw_prompt_video_url = models.TextField(blank=True, null=True, help_text="Veo 7-second prompt video before bumper stitching")
    media_deleted_at = models.DateTimeField(blank=True, null=True, help_text="Set when reel video is purged from Supabase after 3 days")
    operation_id = models.CharField(max_length=255, blank=True, null=True, help_text="Google GenAI async operation ID for Veo")
    ig_container_id = models.CharField(max_length=128, blank=True, null=True, help_text="Pending Instagram Reels container ID")

    error_message = models.TextField(blank=True, null=True)
    client_ip = models.GenericIPAddressField(blank=True, null=True)

    # Metrics & History
    published_at = models.DateTimeField(blank=True, null=True)
    post_url = models.URLField(max_length=500, blank=True, null=True)
    likes = models.PositiveIntegerField(default=0)
    shares = models.PositiveIntegerField(default=0)
    comments = models.PositiveIntegerField(default=0)
    views = models.CharField(max_length=32, default='0')
    reach = models.CharField(max_length=32, default='0')

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.job_code}: {self.detected_topic} ({self.status})"

    def save(self, *args, **kwargs):
        if not self.job_code:
            self.job_code = f"JOB-{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)


class PublishingLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    job = models.ForeignKey(SocialJob, on_delete=models.CASCADE, related_name='publishing_logs')
    platform = models.CharField(max_length=20)
    meta_post_id = models.CharField(max_length=128, blank=True, null=True)
    status = models.CharField(max_length=20, choices=[('success', 'Success'), ('failed', 'Failed')])
    response_payload = models.JSONField(default=dict, blank=True)
    error_message = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.job.job_code} -> {self.platform} ({self.status})"


class PasswordResetOTP(models.Model):
    """Stores 6-digit OTP codes for password reset via EmailJS."""
    user = models.ForeignKey(
        'auth.User',
        on_delete=models.CASCADE,
        related_name='password_reset_otps',
    )
    email = models.EmailField(db_index=True)
    otp_code = models.CharField(max_length=6)
    purpose = models.CharField(
        max_length=20,
        choices=[('signup', 'Signup'), ('password_reset', 'Password Reset')],
        default='password_reset',
    )
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"OTP for {self.email} ({'used' if self.is_used else 'active'})"
