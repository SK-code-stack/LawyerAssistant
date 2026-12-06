from django.contrib import admin, messages
from django.utils.html import format_html
from django.http import HttpResponseRedirect
from .models import GlobalRateLimitConfig, SocialJob, PublishingLog
from automation.services.video_service import VideoService


@admin.register(GlobalRateLimitConfig)
class GlobalRateLimitConfigAdmin(admin.ModelAdmin):
    list_display = (
        '__str__',
        'daily_video_limit',
        'daily_post_limit',
        'video_resolution',
        'allow_parallel_jobs',
        'advocate_name',
        'advocate_phone',
        'active_card_preview_thumbnail',
        'updated_at'
    )
    readonly_fields = ('updated_at', 'active_card_preview', 'active_outro_card_url')
    actions = ['generate_outro_card_action']

    fieldsets = (
        ('Daily Quota & Cost Management', {
            'description': 'Configure the maximum number of AI generations permitted per day to control Gemini Veo and Imagen API costs.',
            'fields': (
                ('daily_video_limit', 'daily_post_limit'),
                ('max_video_duration', 'video_resolution'),
                'outro_adds_extra_duration',
                'allow_parallel_jobs',
                'timezone_name',
            )
        }),
        ('Chambers Branding (Advocate Details)', {
            'description': 'Configure the advocate credentials and contact info stamped across all reel outros.',
            'fields': (
                'advocate_name',
                'advocate_title',
                ('advocate_phone', 'advocate_chambers'),
            )
        }),
        ('3-Second Outro Card Studio (AI Prompt & PC Upload)', {
            'description': (
                '<div style="background-color: #0A1020; color: #F3EEE3; padding: 12px 16px; border-radius: 8px; border-left: 4px solid #C8A24A; margin-bottom: 12px;">'
                '<strong style="color: #DFBE6E; font-size: 13px;">OUTRO BUMPER CARD SPECIFICATIONS FOR PC UPLOADS:</strong><br>'
                '• <strong>Resolution</strong>: 1080 px (Width) × 1920 px (Height)<br>'
                '• <strong>Aspect Ratio</strong>: 9:16 Vertical Reel Format<br>'
                '• <strong>Accepted Formats</strong>: PNG, JPG, JPEG (under 5MB)<br><br>'
                '<em>Choose how to customize your card:</em><br>'
                '1. <strong>Upload from PC</strong>: Choose a custom image below to immediately replace the active outro card.<br>'
                '2. <strong>Generate with AI</strong>: Enter a prompt (e.g. <em>"Navy and gold scales of justice modern legal poster"</em>) and save, or use the action to generate with Imagen 3.'
                '</div>'
            ),
            'fields': (
                'custom_outro_image',
                'outro_prompt',
                'active_card_preview',
                'active_outro_card_url',
            )
        }),
        ('Meta Graph API Credentials', {
            'description': 'Optional overrides for Facebook & Instagram Graph API credentials (used when tokens expire).',
            'fields': (
                'meta_page_id',
                'meta_instagram_account_id',
                'meta_page_access_token',
            )
        }),
    )

    def active_card_preview(self, obj):
        url = obj.active_outro_card_url or (obj.custom_outro_image.url if obj.custom_outro_image else None)
        if url:
            return format_html(
                '<div style="margin-top: 8px;">'
                '<img src="{}" style="max-height: 320px; border-radius: 8px; border: 2px solid #C8A24A; box-shadow: 0 4px 12px rgba(0,0,0,0.3);" /><br>'
                '<small style="color: #64748B;">Active 3s Outro Bumper Card (1080x1920, 9:16)</small>'
                '</div>',
                url
            )
        return format_html('<span style="color: #94A3B8;">No outro card generated yet. Save this page to generate default.</span>')
    active_card_preview.short_description = "Live Outro Card Preview"

    def active_card_preview_thumbnail(self, obj):
        url = obj.active_outro_card_url or (obj.custom_outro_image.url if obj.custom_outro_image else None)
        if url:
            return format_html('<img src="{}" style="height: 36px; border-radius: 4px; border: 1px solid #C8A24A;" />', url)
        return "—"
    active_card_preview_thumbnail.short_description = "Outro Card"

    @admin.action(description="Generate new Outro Card using AI Prompt")
    def generate_outro_card_action(self, request, queryset):
        for config in queryset:
            prompt = config.outro_prompt or "High court law firm vertical legal notice, dark navy and metallic gold, scales of justice"
            url = VideoService.generate_outro_from_prompt(prompt)
            self.message_user(request, f"Generated and activated new AI Outro Card: {url}", messages.SUCCESS)

    def response_change(self, request, obj):
        # If user provided an outro_prompt and clicked save, generate card if requested
        if 'outro_prompt' in request.POST and request.POST.get('outro_prompt').strip() and not obj.custom_outro_image:
            prompt = request.POST.get('outro_prompt').strip()
            VideoService.generate_outro_from_prompt(prompt)
            self.message_user(request, "Outro Card generated from prompt and activated successfully!", messages.SUCCESS)
        return super().response_change(request, obj)

    def has_add_permission(self, request):
        if GlobalRateLimitConfig.objects.exists():
            return False
        return super().has_add_permission(request)

    def has_delete_permission(self, request, obj=None):
        return False


class PublishingLogInline(admin.TabularInline):
    model = PublishingLog
    extra = 0
    readonly_fields = ('platform', 'meta_post_id', 'status', 'created_at', 'error_message')
    can_delete = False


@admin.register(SocialJob)
class SocialJobAdmin(admin.ModelAdmin):
    list_display = (
        'job_code',
        'detected_topic',
        'format_badge',
        'platform',
        'status_badge',
        'progress_bar',
        'media_preview',
        'created_at'
    )
    list_filter = ('status', 'format', 'platform', 'created_at')
    search_fields = ('job_code', 'detected_topic', 'transcript', 'caption')
    readonly_fields = (
        'id',
        'job_code',
        'operation_id',
        'created_at',
        'updated_at',
        'media_preview_large'
    )
    inlines = [PublishingLogInline]

    fieldsets = (
        ('Job Overview', {
            'fields': (
                ('job_code', 'status'),
                ('platform', 'format', 'video_duration', 'schedule'),
                'detected_topic',
                'transcript',
                'avatar_reply',
            )
        }),
        ('AI Agent Work Floor Status', {
            'fields': (
                ('progress', 'active_agent'),
                'status_message',
                'operation_id',
                'error_message',
            )
        }),
        ('Generated Copy & Compliance', {
            'fields': (
                'caption',
                'hashtags',
                'statute_reference',
                'preview_graphic',
            )
        }),
        ('Media Assets (10-Sec Reel / Graphic)', {
            'fields': (
                'media_type',
                'media_url',
                'raw_prompt_video_url',
                'media_preview_large',
            )
        }),
        ('Publication & Engagement Metrics', {
            'fields': (
                ('published_at', 'post_url'),
                ('likes', 'shares', 'comments'),
                ('views', 'reach'),
            )
        }),
    )

    def format_badge(self, obj):
        colors = {'reel': '#9381FF', 'post': '#E0A93B', 'both': '#3FB68B'}
        return format_html(
            '<span style="background-color: {}; color: #fff; padding: 3px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            colors.get(obj.format, '#666'),
            obj.get_format_display()
        )
    format_badge.short_description = "Format"

    def status_badge(self, obj):
        colors = {
            'completed': '#3FB68B',
            'published': '#2563EB',
            'processing': '#E0A93B',
            'draft': '#94A3B8',
            'failed': '#EF4444'
        }
        return format_html(
            '<span style="background-color: {}; color: #fff; padding: 3px 8px; border-radius: 4px; font-size: 11px;">{}</span>',
            colors.get(obj.status, '#666'),
            obj.get_status_display()
        )
    status_badge.short_description = "Status"

    def progress_bar(self, obj):
        return format_html(
            '<div style="width: 80px; background-color: #e2e8f0; border-radius: 4px; overflow: hidden;">'
            '<div style="width: {}%; background-color: #3FB68B; height: 10px;"></div>'
            '</div> <small>{}%</small>',
            obj.progress, obj.progress
        )
    progress_bar.short_description = "Progress"

    def media_preview(self, obj):
        if obj.media_url:
            if obj.media_type == 'image':
                return format_html('<img src="{}" style="height: 36px; border-radius: 4px;" />', obj.media_url)
            elif obj.media_type == 'video':
                return format_html('<span style="color: #9381FF; font-weight: bold;">▶ Video Ready</span>')
        return "—"
    media_preview.short_description = "Media"

    def media_preview_large(self, obj):
        if obj.media_url:
            if obj.media_type == 'image':
                return format_html('<img src="{}" style="max-width: 320px; border-radius: 8px;" />', obj.media_url)
            elif obj.media_type == 'video':
                return format_html(
                    '<video src="{}" controls style="max-width: 320px; border-radius: 8px;"></video>',
                    obj.media_url
                )
        return "No media generated yet."
    media_preview_large.short_description = "Media Preview"
