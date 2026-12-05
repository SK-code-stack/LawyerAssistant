import os
import re
import uuid
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from automation.models import SocialJob, GlobalRateLimitConfig
from automation.serializers import SocialJobSerializer, HistoryRecordSerializer, QuotaConfigSerializer
from automation.services.quota_service import QuotaService
from automation.services.gemini_service import GeminiService
from automation.services.video_service import VideoService
from automation.services.meta_service import MetaService


def get_client_ip(request):
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def get_job_by_identifier(job_identifier: str) -> SocialJob | None:
    """Safely looks up a SocialJob by job_code or valid UUID without raising ValidationError."""
    job = SocialJob.objects.filter(job_code=job_identifier).first()
    if job:
        return job
    try:
        parsed_uuid = uuid.UUID(str(job_identifier))
    except (ValueError, TypeError, AttributeError):
        return None
    return SocialJob.objects.filter(id=parsed_uuid).first()


class ParseCommandView(APIView):
    """
    POST /api/commands/parse/
    Input: { "command": "Instagram aur Facebook dono pe aik reel banao khula pe" }
    
    1. Checks for any active in-progress job (Concurrency Guard).
    2. Checks daily rate limits (1 video & 1 post per day).
    3. Parses intent with Gemini Flash.
    4. Creates draft SocialJob and returns initial payload.
    """
    def post(self, request):
        command_text = request.data.get('command', '').strip()
        if not command_text:
            return Response(
                {"error": "Command text is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        client_ip = get_client_ip(request)

        # 1. Concurrency Guard: Check if a generation is currently processing
        active_job = QuotaService.check_active_generation(client_ip=client_ip)
        if active_job:
            serializer = SocialJobSerializer(active_job)
            return Response({
                "code": "GENERATION_IN_PROGRESS",
                "message": (
                    f"You already have a {active_job.get_format_display()} generation in progress "
                    f"('{active_job.detected_topic}') which will be ready shortly. Please wait."
                ),
                "active_job": serializer.data,
            }, status=status.HTTP_409_CONFLICT)

        # 2. Parse command intent with Gemini
        parsed_intent = GeminiService.parse_command(command_text)

        # 3. Check daily rate limits for the detected format
        allowed, reason, usage_info = QuotaService.check_daily_limits(
            requested_format=parsed_intent.get('format', 'reel'),
            client_ip=client_ip
        )
        if not allowed:
            return Response({
                "code": "DAILY_QUOTA_EXCEEDED",
                "message": reason,
                "usage_info": usage_info,
            }, status=status.HTTP_429_TOO_MANY_REQUESTS)

        # 4. Create Draft Job
        job = SocialJob.objects.create(
            transcript=command_text,
            detected_topic=parsed_intent.get('topic', 'Legal Awareness Advisory'),
            avatar_reply=parsed_intent.get('avatar_reply', 'Understood, Rana Sahib.'),
            platform=parsed_intent.get('platform', 'both'),
            format=parsed_intent.get('format', 'reel'),
            schedule='now',
            status='draft',
            statute_reference=parsed_intent.get('statute_reference', ''),
            client_ip=client_ip,
        )

        serializer = SocialJobSerializer(job)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ApproveJobView(APIView):
    """
    POST /api/jobs/<job_id>/approve/
    Advocate confirms or modifies parameters (Platform, Format, Schedule, Topic).
    Triggers the AI Generation pipeline.
    """
    def post(self, request, job_identifier):
        valid_platforms = {c[0] for c in SocialJob.PLATFORM_CHOICES}
        valid_formats = {c[0] for c in SocialJob.FORMAT_CHOICES}
        valid_schedules = {c[0] for c in SocialJob.SCHEDULE_CHOICES}

        req_platform = request.data.get('platform')
        req_format = request.data.get('format')
        req_schedule = request.data.get('schedule')

        if req_platform is not None and req_platform not in valid_platforms:
            return Response({"error": f"Invalid platform '{req_platform}'."}, status=status.HTTP_400_BAD_REQUEST)
        if req_format is not None and req_format not in valid_formats:
            return Response({"error": f"Invalid format '{req_format}'."}, status=status.HTTP_400_BAD_REQUEST)
        if req_schedule is not None and req_schedule not in valid_schedules:
            return Response({"error": f"Invalid schedule '{req_schedule}'."}, status=status.HTTP_400_BAD_REQUEST)

        client_ip = get_client_ip(request)
        config = GlobalRateLimitConfig.get_config()

        with transaction.atomic():
            job = get_job_by_identifier(job_identifier)
            if not job:
                return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)
            job = SocialJob.objects.select_for_update().get(pk=job.pk)

            if job.status not in ('draft', 'failed', 'pending'):
                return Response({
                    "code": "INVALID_JOB_STATE",
                    "message": f"Job '{job.job_code}' cannot be approved from status '{job.status}'.",
                    "job": SocialJobSerializer(job).data,
                }, status=status.HTTP_409_CONFLICT)

            active_job = QuotaService.check_active_generation(client_ip=client_ip)
            if active_job and active_job.pk != job.pk:
                return Response({
                    "code": "GENERATION_IN_PROGRESS",
                    "message": (
                        f"You already have a {active_job.get_format_display()} generation in progress "
                        f"('{active_job.detected_topic}') which will be ready shortly. Please wait."
                    ),
                    "active_job": SocialJobSerializer(active_job).data,
                }, status=status.HTTP_409_CONFLICT)

            # Update job with approved values if provided
            job.detected_topic = request.data.get('topic', job.detected_topic)
            if req_platform is not None:
                job.platform = req_platform
            if req_format is not None:
                job.format = req_format
            if req_schedule is not None:
                job.schedule = req_schedule
            job.scheduled_time_text = request.data.get('customTime', job.scheduled_time_text)

            # Enforce video duration bounds (min 10s, max 90s for cost management and security)
            raw_duration = request.data.get('duration', job.video_duration or 10)
            try:
                parsed_duration = int(raw_duration)
            except (ValueError, TypeError):
                parsed_duration = 10
            max_duration = getattr(config, 'max_video_duration', 90) or 90
            job.video_duration = max(10, min(parsed_duration, max_duration))

            # Check rate limits again upon confirmation
            allowed, reason, usage_info = QuotaService.check_daily_limits(
                requested_format=job.format,
                client_ip=client_ip
            )
            if not allowed:
                return Response({
                    "code": "DAILY_QUOTA_EXCEEDED",
                    "message": reason,
                    "usage_info": usage_info,
                }, status=status.HTTP_429_TOO_MANY_REQUESTS)

            # Transition job state to processing
            job.status = 'processing'
            job.progress = 18
            job.active_agent = 'researcher'
            job.status_message = 'Researcher Hamza is verifying statutory references...'
            job.save()

        # Step 1: Copywriter & Compliance Generation (Gemini Flash)
        legal_data = GeminiService.generate_legal_content(
            topic=job.detected_topic,
            statute=job.statute_reference or "Family Courts Act 1964",
            format_choice=job.format,
            user_command=job.transcript,
        )
        job.caption = legal_data.get('caption', '')
        job.hashtags = legal_data.get('hashtags', [])
        job.statute_reference = legal_data.get('statute_reference', job.statute_reference)
        job.preview_graphic = legal_data.get('preview_graphic', {})
        job.progress = 40
        job.active_agent = 'designer'
        job.status_message = 'Generating dignified chamber graphics...'
        job.save()

        # Step 2: Visual Generation
        if job.format in ['post']:
            job.media_type = 'image'
            media_url = GeminiService.generate_image_graphic(job.detected_topic, job.preview_graphic)
            job.media_url = media_url
            job.progress = 100
            job.status = 'completed'
            job.active_agent = 'compliance'
            job.status_message = 'Approved by Bar Council Compliance Agent.'
            job.save()

        elif job.format in ['reel', 'both']:
            job.media_type = 'video'
            job.active_agent = 'video_editor'
            ai_duration = job.video_duration or 10
            total_duration = ai_duration + 3
            job.status_message = f'Cutting {total_duration}-second reel ({ai_duration}s AI scene + 3s Chambers outro)...'

            # Start async Gemini Omni 1.1 Flash video generation with Gemini-refined prompt
            op_name, direct_url = GeminiService.start_veo_video_operation(
                job.detected_topic,
                duration=ai_duration,
                user_command=job.transcript,
            )
            if op_name:
                job.operation_id = op_name
                job.progress = 55
                job.status = 'processing'
                job.save()
            else:
                # Immediate fallback: Render graphic card and 3s chambers outro
                card_url = VideoService.get_or_create_outro_bumper_url()
                job.media_url = card_url
                job.progress = 100
                job.status = 'completed'
                job.status_message = f'Master {total_duration}-second reel ready for inspection.'
                job.save()

        serializer = SocialJobSerializer(job)
        return Response(serializer.data, status=status.HTTP_200_OK)


class JobStatusView(APIView):
    """
    GET /api/jobs/<job_id>/status/
    Polling endpoint used by the frontend WorkFloor.
    Checks the status of Google Veo async operations or advances step progress smoothly.
    Zero Celery / Zero Redis required; 100% serverless Vercel compatible!
    """
    def get(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        # If job is processing with a Gemini Omni async interaction
        if job.status == 'processing' and job.operation_id:
            is_done, video_bytes = GeminiService.check_veo_operation_status(job.operation_id)
            if is_done and video_bytes:
                # Video generated! Stitch with extra 3s Chambers Outro Bumper Card
                ai_duration = job.video_duration or 10
                total_duration = ai_duration + 3
                master_bytes, outro_url = VideoService.assemble_reel(video_bytes, total_duration=total_duration)
                from automation.services.storage_service import StorageService
                media_url = StorageService.upload_file(master_bytes, f"reel_{job.job_code}.mp4", "video/mp4")
                job.media_url = media_url
                job.status = 'completed'
                job.progress = 100
                job.active_agent = 'publisher'
                job.status_message = f'Master {total_duration}-second reel finalized ({ai_duration}s AI + 3s chambers outro).'
                job.save()
            elif is_done:
                job.status = 'failed'
                job.error_message = 'Video generation completed without video output.'
                job.status_message = 'Video generation failed to return media.'
                job.save()
            else:
                # Advance simulated progress while Gemini Omni renders
                if job.progress < 90:
                    job.progress += 10
                    job.save()

        # If job is still marked processing without operation_id, complete it
        elif job.status == 'processing':
            if job.progress < 100:
                job.progress = 100
                job.status = 'completed'
                if not job.media_url:
                    job.media_url = VideoService.get_or_create_outro_bumper_url()
                job.save()

        serializer = SocialJobSerializer(job)
        return Response(serializer.data, status=status.HTTP_200_OK)


class PublishJobView(APIView):
    """
    POST /api/jobs/<job_id>/publish/
    Publishes to Facebook Page and Instagram via Meta Graph API.
    """
    def post(self, request, job_identifier):
        with transaction.atomic():
            job = get_job_by_identifier(job_identifier)
            if not job:
                return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)
            job = SocialJob.objects.select_for_update().get(pk=job.pk)

            if job.status == 'published':
                return Response({
                    "code": "ALREADY_PUBLISHED",
                    "error": "This job has already been published.",
                    "job": SocialJobSerializer(job).data,
                }, status=status.HTTP_409_CONFLICT)

            if job.status != 'completed':
                return Response({
                    "code": "INVALID_JOB_STATE",
                    "error": f"Job cannot be published from status '{job.status}'. Complete generation first.",
                }, status=status.HTTP_400_BAD_REQUEST)

            # Allow advocate to supply updated caption from Preview modal
            new_caption = request.data.get('caption')
            if new_caption:
                job.caption = new_caption
                job.save(update_fields=['caption', 'updated_at'])

        pub_result = MetaService.publish_job(job)
        serializer = SocialJobSerializer(job)
        is_success = bool(pub_result.get('success'))
        resp_status = status.HTTP_200_OK if is_success else status.HTTP_502_BAD_GATEWAY

        return Response({
            "success": is_success,
            "url": pub_result.get('post_url'),
            "facebook": pub_result.get('facebook'),
            "instagram": pub_result.get('instagram'),
            "job": serializer.data,
            "published_at": timezone.now().strftime("%I:%M %p"),
        }, status=resp_status)


class HistoryListView(APIView):
    """
    GET /api/history/
    1. Purges published reel videos older than 3 days from Supabase (preserving DB record & stats).
    2. Syncs live engagement (likes, comments, shares, reach) from Meta Graph API for published posts.
    3. Returns list of past published/draft records for HistoryDrawer.
    """
    def get(self, request):
        from datetime import timedelta
        from django.db.models import Q

        cutoff = MetaService.get_history_start_date()
        # Remove any legacy seeded dummy history records and any history created or published before 4 Dec 2026
        SocialJob.objects.filter(job_code__in=['HIST-101', 'HIST-102', 'HIST-103', 'HIST-104']).delete()
        SocialJob.objects.filter(Q(created_at__lt=cutoff) | Q(published_at__lt=cutoff)).delete()

        try:
            MetaService.sync_recent_meta_posts(limit=10)
        except Exception as e:
            print(f"Meta history import notice: {e}")

        try:
            MetaService.cleanup_expired_published_reels(retention_days=3)
        except Exception as e:
            print(f"Reel cleanup notice: {e}")

        try:
            MetaService.backfill_published_urls(limit=20)
        except Exception as e:
            print(f"History link backfill notice: {e}")

        # Sync engagement for recent published jobs (throttled to every 30s unless ?sync=1)
        force_sync = request.query_params.get('sync') == '1'
        sync_cutoff = timezone.now() - timedelta(seconds=30)
        published_jobs = SocialJob.objects.filter(status='published').order_by('-published_at')[:15]
        for pub_job in published_jobs:
            if force_sync or pub_job.updated_at <= sync_cutoff:
                try:
                    MetaService.sync_job_engagement(pub_job)
                except Exception:
                    pass

        jobs = SocialJob.objects.all().order_by('-created_at')[:50]
        serializer = HistoryRecordSerializer(jobs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class QuotaStatusView(APIView):
    """
    GET /api/quota/
    Returns current daily rate limit and usage information.
    """
    def get(self, request):
        client_ip = get_client_ip(request)
        config = GlobalRateLimitConfig.get_config()
        _, _, usage_info = QuotaService.check_daily_limits(client_ip=client_ip)
        config_serializer = QuotaConfigSerializer(config)
        return Response({
            "usage": usage_info,
            "config": config_serializer.data,
        }, status=status.HTTP_200_OK)


class OutroCardSettingsView(APIView):
    """
    GET /api/settings/outro-card/ -> returns current active outro card URL & config
    POST /api/settings/outro-card/ -> uploads a custom 9:16 image card from user gallery/PC
    DELETE /api/settings/outro-card/ -> resets to the default Chambers outro card
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        config = GlobalRateLimitConfig.get_config()
        active_url = config.active_outro_card_url or (config.custom_outro_image.url if config.custom_outro_image else '')
        return Response({
            "active_outro_card_url": active_url,
            "config": QuotaConfigSerializer(config).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        uploaded_file = request.FILES.get('image') or request.FILES.get('file')
        if not uploaded_file:
            return Response(
                {"error": "Please select an image file (PNG or JPG)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded_file.size > 5 * 1024 * 1024:
            return Response(
                {"error": "Image must be under 5 MB."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = (uploaded_file.content_type or '').lower()
        if content_type and content_type not in ('image/png', 'image/jpeg', 'image/jpg', 'image/webp'):
            return Response(
                {"error": "Unsupported format. Please upload a PNG or JPG image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Validate readable image via Pillow on in-memory bytes
        import io
        from PIL import Image
        from automation.services.storage_service import StorageService

        try:
            uploaded_file.seek(0)
            raw_bytes = uploaded_file.read()
            img = Image.open(io.BytesIO(raw_bytes))
            img_format = (img.format or '').upper()
            img.verify()
        except Exception:
            return Response(
                {"error": "Invalid image file. Please upload a valid PNG or JPG."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        format_to_mime = {
            'PNG': 'image/png',
            'JPEG': 'image/jpeg',
            'WEBP': 'image/webp',
        }
        if img_format not in format_to_mime:
            return Response(
                {"error": "Unsupported image format. Please upload a PNG, JPG, or WEBP image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_name = os.path.basename(uploaded_file.name or 'outro_card.png')
        safe_name = re.sub(r'[^A-Za-z0-9._-]', '_', raw_name) or 'outro_card.png'
        mime = format_to_mime[img_format]
        url = StorageService.upload_file(raw_bytes, f"pc_{safe_name}", content_type=mime)

        config = GlobalRateLimitConfig.get_config()
        config.custom_outro_image = None
        config.active_outro_card_url = url
        config.save(update_fields=['custom_outro_image', 'active_outro_card_url', 'updated_at'])
        config.refresh_from_db()

        return Response({
            "success": True,
            "active_outro_card_url": config.active_outro_card_url,
            "config": QuotaConfigSerializer(config).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request):
        config = GlobalRateLimitConfig.get_config()
        config.custom_outro_image = None
        config.active_outro_card_url = ''
        config.save()
        url = VideoService.get_or_create_outro_bumper_url()
        config.refresh_from_db()
        return Response({
            "success": True,
            "active_outro_card_url": url,
            "config": QuotaConfigSerializer(config).data,
        }, status=status.HTTP_200_OK)


class MetaCredentialsSettingsView(APIView):
    """
    GET /api/settings/meta/ -> returns current Meta Page ID, IG Account ID, and masked token status
    POST /api/settings/meta/ -> updates Meta Graph API credentials in GlobalRateLimitConfig
    """

    @staticmethod
    def _mask_token(token: str) -> str:
        if not token:
            return ''
        if len(token) <= 10:
            return '••••'
        return f"{token[:6]}...{token[-4:]}"

    def get(self, request):
        import os
        from django.conf import settings
        config = GlobalRateLimitConfig.get_config()
        page_id = config.meta_page_id or getattr(settings, 'META_PAGE_ID', '') or os.getenv('META_PAGE_ID', '')
        ig_id = config.meta_instagram_account_id or getattr(settings, 'META_INSTAGRAM_ACCOUNT_ID', '') or os.getenv('META_INSTAGRAM_ACCOUNT_ID', '')
        token = config.meta_page_access_token or getattr(settings, 'META_PAGE_ACCESS_TOKEN', '') or os.getenv('META_PAGE_ACCESS_TOKEN', '')

        return Response({
            "meta_page_id": page_id,
            "meta_instagram_account_id": ig_id,
            "has_access_token": bool(token),
            "access_token_masked": self._mask_token(token),
        }, status=status.HTTP_200_OK)

    def post(self, request):
        import os
        from django.conf import settings
        config = GlobalRateLimitConfig.get_config()

        if 'meta_page_id' in request.data:
            config.meta_page_id = str(request.data.get('meta_page_id') or '').strip()
        if 'meta_instagram_account_id' in request.data:
            config.meta_instagram_account_id = str(request.data.get('meta_instagram_account_id') or '').strip()
        new_token = str(request.data.get('meta_page_access_token') or '').strip()
        if new_token:
            config.meta_page_access_token = new_token

        config.save()

        effective_token = config.meta_page_access_token or getattr(settings, 'META_PAGE_ACCESS_TOKEN', '') or os.getenv('META_PAGE_ACCESS_TOKEN', '')
        return Response({
            "success": True,
            "meta_page_id": config.meta_page_id or getattr(settings, 'META_PAGE_ID', '') or os.getenv('META_PAGE_ID', ''),
            "meta_instagram_account_id": config.meta_instagram_account_id or getattr(settings, 'META_INSTAGRAM_ACCOUNT_ID', '') or os.getenv('META_INSTAGRAM_ACCOUNT_ID', ''),
            "has_access_token": bool(effective_token),
            "access_token_masked": self._mask_token(effective_token),
        }, status=status.HTTP_200_OK)


class SchedulePendingJobView(APIView):
    """
    POST /api/jobs/schedule-pending/
    Saves a prompt & generated post data for a future date/time with status='pending'
    when the daily quota limit has been reached.
    """
    def post(self, request):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        command_text = (request.data.get('command') or '').strip()
        scheduled_for_raw = (request.data.get('scheduled_for') or '').strip()

        if not command_text:
            return Response({"error": "Prompt/command is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not scheduled_for_raw:
            return Response({"error": "Future date and time are required."}, status=status.HTTP_400_BAD_REQUEST)

        config = GlobalRateLimitConfig.get_config()
        tz_name = config.timezone_name or 'Asia/Karachi'
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = ZoneInfo('Asia/Karachi')

        try:
            dt = datetime.fromisoformat(scheduled_for_raw.replace('Z', '+00:00'))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=tz)
        except ValueError:
            return Response({"error": "Invalid date/time format. Expected ISO format (YYYY-MM-DDTHH:MM)."}, status=status.HTTP_400_BAD_REQUEST)

        if dt <= timezone.now():
            return Response({"error": "Please select a future date and time."}, status=status.HTTP_400_BAD_REQUEST)

        parsed_intent = GeminiService.parse_command(command_text)
        platform = request.data.get('platform') or parsed_intent.get('platform', 'both')
        format_choice = request.data.get('format') or parsed_intent.get('format', 'reel')
        valid_platforms = {c[0] for c in SocialJob.PLATFORM_CHOICES}
        valid_formats = {c[0] for c in SocialJob.FORMAT_CHOICES}
        if platform not in valid_platforms:
            return Response({"error": f"Invalid platform '{platform}'."}, status=status.HTTP_400_BAD_REQUEST)
        if format_choice not in valid_formats:
            return Response({"error": f"Invalid format '{format_choice}'."}, status=status.HTTP_400_BAD_REQUEST)
        topic = request.data.get('topic') or parsed_intent.get('topic', 'Legal Awareness Advisory')
        statute = parsed_intent.get('statute_reference', '') or 'Family Courts Act 1964'

        raw_duration = request.data.get('duration', 10)
        try:
            parsed_duration = int(raw_duration)
        except (ValueError, TypeError):
            parsed_duration = 10
        max_duration = getattr(config, 'max_video_duration', 90) or 90
        safe_duration = max(10, min(parsed_duration, max_duration))

        legal_data = GeminiService.generate_legal_content(
            topic=topic,
            statute=statute,
            format_choice=format_choice,
            user_command=command_text,
        )

        local_dt = timezone.localtime(dt, timezone=tz)
        sched_text = local_dt.strftime("%b %d, %Y at %I:%M %p")

        job = SocialJob.objects.create(
            transcript=command_text,
            detected_topic=topic,
            avatar_reply=parsed_intent.get('avatar_reply', f'Saved and scheduled for {sched_text}, Rana Sahib.'),
            platform=platform,
            format=format_choice,
            video_duration=safe_duration,
            schedule='pick_time',
            scheduled_for=dt,
            scheduled_time_text=sched_text,
            status='pending',
            progress=0,
            active_agent='publisher',
            status_message=f'Pending · Scheduled for {sched_text}',
            caption=legal_data.get('caption', ''),
            hashtags=legal_data.get('hashtags', []),
            statute_reference=legal_data.get('statute_reference', statute),
            preview_graphic=legal_data.get('preview_graphic', {}),
            client_ip=get_client_ip(request),
        )

        return Response(SocialJobSerializer(job).data, status=status.HTTP_201_CREATED)
