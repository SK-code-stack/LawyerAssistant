import logging
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.db import connection
from django.http import HttpResponse, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

logger = logging.getLogger(__name__)

from automation.models import SocialJob, GlobalRateLimitConfig
from automation.serializers import SocialJobSerializer, HistoryRecordSerializer, QuotaConfigSerializer
from automation.services.quota_service import QuotaService
from automation.services.gemini_service import GeminiService
from automation.services.video_service import VideoService
from automation.services.meta_service import MetaService

logger = logging.getLogger(__name__)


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
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def post(self, request):
        command_text = (request.data.get('command') or '').strip()
        uploaded_file = request.FILES.get('file')
        if not command_text and not uploaded_file:
            return Response(
                {"error": "Command text or media file is required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not command_text:
            command_text = "Legal awareness post for uploaded media"

        client_ip = get_client_ip(request)

        # 1. Concurrency Guard (only needed for AI generation jobs)
        if not uploaded_file:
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

        # 3. Handle custom user-uploaded media (bypasses daily AI video/post limit)
        if uploaded_file:
            from automation.services.storage_service import StorageService
            fname = (uploaded_file.name or 'upload.mp4').lower()
            ctype = (uploaded_file.content_type or '').lower()
            is_video = ctype.startswith('video/') or fname.endswith(('.mp4', '.mov', '.webm', '.m4v', '.avi'))
            media_type = 'video' if is_video else 'image'
            safe_ctype = uploaded_file.content_type or ('video/mp4' if is_video else 'image/jpeg')
            media_url = StorageService.upload_file(
                uploaded_file.read(),
                f"custom_{uuid.uuid4().hex[:8]}_{uploaded_file.name or 'media'}",
                safe_ctype,
            )
            job = SocialJob.objects.create(
                transcript=command_text,
                detected_topic=parsed_intent.get('topic', 'Legal Awareness Advisory'),
                avatar_reply=parsed_intent.get('avatar_reply', 'Media received, Rana Sahib. Confirm platform & schedule to generate caption and hashtags.'),
                platform=parsed_intent.get('platform', 'both'),
                format='reel' if is_video else 'post',
                schedule='now',
                status='draft',
                is_user_uploaded=True,
                media_type=media_type,
                media_url=media_url,
                statute_reference=parsed_intent.get('statute_reference', ''),
                client_ip=client_ip,
            )
            return Response(SocialJobSerializer(job).data, status=status.HTTP_201_CREATED)

        # 4. Check daily rate limits for AI-generated content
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

        # 5. Create Draft Job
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
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        client_ip = get_client_ip(request)

        prev_topic = job.detected_topic
        prev_format = job.format
        prev_dur = job.video_duration
        prev_lang = job.audio_language

        # Update job with approved values if provided
        job.detected_topic = request.data.get('topic', job.detected_topic)
        job.platform = request.data.get('platform', job.platform)
        job.format = request.data.get('format', job.format)
        raw_audio_lang = str(request.data.get('audioLanguage') or request.data.get('audio_language') or job.audio_language or 'english').strip().lower()
        job.audio_language = 'urdu' if raw_audio_lang == 'urdu' else 'english'
        job.schedule = request.data.get('schedule', job.schedule)
        job.scheduled_time_text = request.data.get('customTime', job.scheduled_time_text)

        # Enforce video duration bounds (min 10s, max 90s for cost management and security)
        config = GlobalRateLimitConfig.get_config()
        raw_duration = request.data.get('duration', job.video_duration or 10)
        try:
            parsed_duration = int(raw_duration)
        except (ValueError, TypeError):
            parsed_duration = 10
        max_duration = getattr(config, 'max_video_duration', 90) or 90
        job.video_duration = max(10, min(parsed_duration, max_duration))

        # If media & caption were already generated and core generation params didn't change,
        # reuse existing assets with zero extra AI API calls!
        if (
            job.schedule == 'now'
            and job.media_url
            and job.caption
            and job.detected_topic == prev_topic
            and job.format == prev_format
            and job.video_duration == prev_dur
            and job.audio_language == prev_lang
        ):
            job.status = 'completed'
            job.progress = 100
            job.save()
            return Response(SocialJobSerializer(job).data, status=status.HTTP_200_OK)

        # If scheduled for a future time ('evening' or 'pick_time'), validate slot & save as 'pending'
        if job.schedule in ('evening', 'pick_time'):
            from datetime import datetime, time as dt_time
            from zoneinfo import ZoneInfo

            tz_name = config.timezone_name or 'Asia/Karachi'
            try:
                tz = ZoneInfo(tz_name)
            except Exception:
                tz = ZoneInfo('Asia/Karachi')

            now_local = timezone.now().astimezone(tz)
            scheduled_for_raw = (request.data.get('scheduledFor') or request.data.get('scheduled_for') or '').strip()
            custom_date_raw = (request.data.get('customDate') or '').strip()
            custom_time_raw = (request.data.get('customTime') or '').strip()

            dt = None
            if scheduled_for_raw:
                try:
                    dt = datetime.fromisoformat(scheduled_for_raw.replace('Z', '+00:00'))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=tz)
                except ValueError:
                    return Response({"error": "Invalid scheduled date/time format."}, status=status.HTTP_400_BAD_REQUEST)
            elif job.schedule == 'evening':
                dt = datetime.combine(now_local.date(), dt_time(18, 0), tzinfo=tz)
            else:
                try:
                    target_date = datetime.strptime(custom_date_raw, '%Y-%m-%d').date() if custom_date_raw else now_local.date()
                    hh, mm = (custom_time_raw or '18:00').split(':')[:2]
                    dt = datetime.combine(target_date, dt_time(int(hh), int(mm)), tzinfo=tz)
                except Exception:
                    return Response({"error": "Invalid custom date or time."}, status=status.HTTP_400_BAD_REQUEST)

            if dt <= timezone.now():
                return Response(
                    {"error": "Selected schedule time has already passed. Please choose a future date/time."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            local_dt = timezone.localtime(dt, timezone=tz)
            if not job.is_user_uploaded:
                allowed, reason, usage_info = QuotaService.check_daily_limits(
                    requested_format=job.format,
                    client_ip=client_ip,
                    target_date=local_dt.date(),
                    exclude_job_id=job.id,
                )
                if not allowed:
                    return Response({
                        "code": "DAILY_QUOTA_EXCEEDED",
                        "message": reason,
                        "usage_info": usage_info,
                    }, status=status.HTTP_429_TOO_MANY_REQUESTS)

            sched_text = local_dt.strftime("%b %d, %Y at %I:%M %p")
            job.scheduled_for = dt
            job.scheduled_time_text = sched_text
            job.status = 'pending'
            job.progress = 0
            job.active_agent = 'publisher'
            job.status_message = f'Scheduled for {sched_text}'
            job.save()
            return Response(SocialJobSerializer(job).data, status=status.HTTP_200_OK)

        # Check rate limits again upon confirmation ('now') for AI-generated jobs only
        if not job.is_user_uploaded:
            allowed, reason, usage_info = QuotaService.check_daily_limits(
                requested_format=job.format,
                client_ip=client_ip,
                exclude_job_id=job.id,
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

        # Step 2: Visual Generation (skip AI media generation for user-uploaded files)
        if job.is_user_uploaded and job.media_url:
            job.progress = 100
            job.status = 'completed'
            job.active_agent = 'compliance'
            job.status_message = 'Caption & hashtags ready for your uploaded media.'
            job.save()
        elif job.format in ['post']:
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
            selected_dur = job.video_duration or 10
            if getattr(config, 'outro_adds_extra_duration', True):
                ai_duration = selected_dur
                total_duration = selected_dur + 3
            else:
                total_duration = selected_dur
                ai_duration = max(5, selected_dur - 3)
            job.status_message = f'Cutting {total_duration}-second reel ({ai_duration}s AI scene + 3s Chambers outro)...'

            # Start async Gemini Omni 1.1 Flash video generation with Gemini-refined prompt
            op_name, direct_url = GeminiService.start_veo_video_operation(
                job.detected_topic,
                duration=ai_duration,
                user_command=job.transcript,
                audio_language=job.audio_language,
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
                t_start = time.perf_counter()
                logger.info("[%s] Gemini video download completed: bytes=%d", job.job_code, len(video_bytes))
                # Video generated! Stitch with 3s Chambers Outro Bumper Card
                config = GlobalRateLimitConfig.get_config()
                selected_dur = job.video_duration or 10
                if getattr(config, 'outro_adds_extra_duration', True):
                    ai_duration = selected_dur
                    total_duration = selected_dur + 3
                else:
                    total_duration = selected_dur
                    ai_duration = max(5, selected_dur - 3)
                try:
                    master_bytes, outro_url = VideoService.assemble_reel(video_bytes, total_duration=total_duration)
                except Exception as e:
                    logger.error("[%s] Video assembly/watermarking failed: %s", job.job_code, e)
                    job.status = 'failed'
                    job.error_message = str(e)
                    job.status_message = 'Video watermarking failed.'
                    job.save()
                else:
                    from automation.services.storage_service import StorageService
                    try:
                        media_url = StorageService.upload_file(master_bytes, f"reel_{job.job_code}.mp4", "video/mp4")
                        if not media_url:
                            raise RuntimeError("Media upload returned an empty URL.")
                    except Exception as e:
                        logger.error("[%s] Media upload failed: %s", job.job_code, e)
                        job.status = 'failed'
                        job.error_message = str(e)
                        job.status_message = 'Media upload failed.'
                        job.save()
                    else:
                        job.media_url = media_url
                        job.status = 'completed'
                        job.progress = 100
                        job.active_agent = 'publisher'
                        job.status_message = f'Master {total_duration}-second reel finalized ({ai_duration}s AI + 3s chambers outro).'
                        job.save()
                        elapsed = round(time.perf_counter() - t_start, 3)
                        logger.info("[%s] Final media URL persisted; total_elapsed=%ss", job.job_code, elapsed)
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


class UploadJobMediaView(APIView):
    """
    POST /api/jobs/<job_id>/media/
    Accepts a browser-stitched MP4 (AI video + 3s Chambers Outro Card),
    uploads it to Supabase CDN, and updates job.media_url.
    """
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        uploaded = request.FILES.get('file')
        if not uploaded:
            return Response({"error": "No media file uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        from automation.services.storage_service import StorageService
        media_url = StorageService.upload_file(
            uploaded.read(),
            f"reel_{job.job_code}_stitched.mp4",
            "video/mp4",
        )
        job.media_url = media_url
        job.media_type = 'video'
        job.status = 'completed'
        job.progress = 100
        job.save()

        serializer = SocialJobSerializer(job)
        return Response(serializer.data, status=status.HTTP_200_OK)


class PublishJobView(APIView):
    """
    POST /api/jobs/<job_id>/publish/
    Publishes to Facebook Page and Instagram via Meta Graph API.
    """
    def post(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        # Allow advocate to supply updated caption from Preview modal
        new_caption = request.data.get('caption')
        if new_caption:
            job.caption = new_caption
            job.save()

        # If media_url is missing, try finalizing an in-flight Gemini Omni video before publishing
        if not job.media_url and job.operation_id:
            is_done, video_bytes = GeminiService.check_veo_operation_status(job.operation_id)
            if is_done and video_bytes:
                config = GlobalRateLimitConfig.get_config()
                selected_dur = job.video_duration or 10
                if getattr(config, 'outro_adds_extra_duration', True):
                    total_duration = selected_dur + 3
                else:
                    total_duration = selected_dur
                try:
                    master_bytes, _ = VideoService.assemble_reel(video_bytes, total_duration=total_duration)
                except Exception as e:
                    job.status = 'failed'
                    job.error_message = str(e)
                    job.status_message = 'Video watermarking failed.'
                    job.save()
                    return Response(
                        {"success": False, "error": f"Video watermarking failed: {e}"},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    )
                from automation.services.storage_service import StorageService
                job.media_url = StorageService.upload_file(master_bytes, f"reel_{job.job_code}.mp4", "video/mp4")
                job.status = 'completed'
                job.progress = 100
                job.save()

        if not job.media_url:
            return Response(
                {
                    "success": False,
                    "error": "Media is still generating or unavailable. Please wait for generation to complete before publishing.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        pub_result = MetaService.publish_job(job, async_ig=True)
        serializer = SocialJobSerializer(job)
        is_success = bool(pub_result.get('success'))
        resp_status = status.HTTP_200_OK if is_success else status.HTTP_502_BAD_GATEWAY

        return Response({
            "success": is_success,
            "pending_ig": bool(pub_result.get('pending_ig')),
            "ig_container_id": pub_result.get('ig_container_id'),
            "url": pub_result.get('post_url'),
            "facebook": pub_result.get('facebook'),
            "instagram": pub_result.get('instagram'),
            "job": serializer.data,
            "published_at": timezone.now().strftime("%I:%M %p"),
        }, status=resp_status)


class PublishStatusView(APIView):
    """
    GET /api/jobs/<job_id>/publish-status/
    Non-blocking poll endpoint for pending Instagram Reel container processing.
    """
    def get(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        res = MetaService.check_and_publish_ig_container(job)
        return Response({
            **res,
            "job": SocialJobSerializer(job).data,
            "published_at": timezone.now().strftime("%I:%M %p"),
        }, status=status.HTTP_200_OK)


def _parse_metric_number(value) -> int:
    """Robustly parses metric strings like '1.2K', '10K', '1,234', '', None into an integer."""
    if value is None:
        return 0
    if isinstance(value, (int, float)):
        return max(0, int(value))
    raw = str(value).replace(',', '').strip().upper()
    if not raw:
        return 0
    try:
        if raw.endswith('K'):
            return max(0, int(float(raw[:-1]) * 1000))
        if raw.endswith('M'):
            return max(0, int(float(raw[:-1]) * 1000000))
        return max(0, int(float(raw)))
    except (ValueError, TypeError):
        return 0


class HistoryListView(APIView):
    """
    GET /api/history/
    1. Purges published reel videos older than 3 days from Supabase (preserving DB record & stats).
    2. Syncs live engagement (likes, comments, shares, reach/views) from Meta Graph API
       for all published posts from the last 90 days (capped at 50, 5-min throttle unless ?sync=1).
    3. Returns records, server-computed totals, sync_errors, and synced_at.
    """
    def get(self, request):
        try:
            return self._get_impl(request)
        except Exception as exc:
            logger.exception("Unhandled error in HistoryListView.get: %s", exc)
            safe_msg = f"{type(exc).__name__}: {str(exc)[:180]}"
            return Response(
                {
                    'error': safe_msg,
                    'records': [],
                    'sync_errors': [
                        {
                            'platform': 'meta',
                            'kind': 'exception',
                            'code': 500,
                            'message': safe_msg,
                        }
                    ],
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def _get_impl(self, request):
        from datetime import timedelta
        from django.db.models import Q

        cutoff = MetaService.get_history_start_date()
        # Remove any legacy seeded dummy history records and any history created or published before 4 Dec 2026
        try:
            SocialJob.objects.filter(job_code__in=['HIST-101', 'HIST-102', 'HIST-103', 'HIST-104']).delete()
            SocialJob.objects.filter(Q(created_at__lt=cutoff) | Q(published_at__lt=cutoff)).delete()
        except Exception as e:
            logger.warning("History cutoff cleanup skipped: %s", e)

        force_sync = request.query_params.get('sync') == '1'
        now = timezone.now()
        sync_cutoff = now - timedelta(minutes=5)
        ninety_days_ago = now - timedelta(days=90)
        latest_pub = SocialJob.objects.filter(status='published').order_by('-updated_at').first()
        should_sync_meta = force_sync or latest_pub is None or latest_pub.updated_at <= sync_cutoff

        sync_errors: list[dict] = []
        insights_status_map: dict[str, dict] = {}

        # Finalize any in-flight Instagram Reel containers
        try:
            pending_ig_jobs = list(
                SocialJob.objects.filter(status='processing', ig_container_id__isnull=False)
                .exclude(ig_container_id='')[:3]
            )
        except Exception as e:
            logger.warning("IG container query skipped: %s", e)
            pending_ig_jobs = []
        for pending_ig_job in pending_ig_jobs:
            try:
                MetaService.check_and_publish_ig_container(pending_ig_job)
            except Exception as e:
                logger.exception("IG container check failed for %s: %s", pending_ig_job.job_code, e)

        if should_sync_meta:
            try:
                import_errors: list[dict] = []
                MetaService.sync_recent_meta_posts(limit=25, errors_out=import_errors, max_pages=5)
                sync_errors.extend(import_errors)
            except Exception as e:
                logger.exception("Meta history import failed: %s", e)
                sync_errors.append({'job_id': 'import', 'platform': 'meta', 'message': str(e)[:180]})

            try:
                MetaService.backfill_published_urls(limit=10)
            except Exception as e:
                logger.exception("History link backfill failed: %s", e)

            published_jobs = list(
                SocialJob.objects.filter(status='published')
                .filter(Q(published_at__gte=ninety_days_ago) | Q(published_at__isnull=True, created_at__gte=ninety_days_ago))
                .order_by('-published_at', '-created_at')[:50]
            )
            jobs_to_sync = [
                pub_job for pub_job in published_jobs
                if force_sync or pub_job.updated_at <= sync_cutoff
            ]

            if jobs_to_sync:
                deadline = time.monotonic() + 20.0

                def _sync_worker(pub_job: SocialJob) -> dict:
                    try:
                        return MetaService.sync_job_engagement(pub_job)
                    finally:
                        connection.close()

                with ThreadPoolExecutor(max_workers=5) as executor:
                    futures = {executor.submit(_sync_worker, pj): pj for pj in jobs_to_sync}
                    for fut, pj in futures.items():
                        remaining = max(0.5, deadline - time.monotonic())
                        if time.monotonic() >= deadline:
                            logger.warning("History sync 20s time budget reached; skipping remaining jobs.")
                            break
                        try:
                            res = fut.result(timeout=remaining)
                            if isinstance(res, dict):
                                insights_status_map[pj.job_code] = {
                                    'insights_status': res.get('insights_status', 'ok'),
                                    'needs': res.get('needs', ''),
                                }
                                if res.get('errors'):
                                    for err in res['errors']:
                                        sync_errors.append({
                                            'job_id': err.get('job_id', pj.job_code),
                                            'platform': err.get('platform', pj.platform),
                                            'code': err.get('code'),
                                            'kind': err.get('kind', 'api'),
                                            'needs': err.get('needs', ''),
                                            'message': str(err.get('message', 'Unknown Meta error'))[:180],
                                        })
                        except Exception as e:
                            logger.exception("Meta engagement sync failed for %s: %s", pj.job_code, e)
                            sync_errors.append({
                                'job_id': pj.job_code,
                                'platform': pj.platform,
                                'code': None,
                                'kind': 'exception',
                                'needs': '',
                                'message': str(e)[:180],
                            })

        # Deduplicate sync_errors by (platform, code, kind), max 5 entries
        grouped_errors: dict[tuple, dict] = {}
        for err in sync_errors:
            key = (err.get('platform', 'meta'), err.get('code'), err.get('kind', 'api'))
            if key not in grouped_errors:
                grouped_errors[key] = {
                    'platform': err.get('platform', 'meta'),
                    'code': err.get('code'),
                    'kind': err.get('kind', 'api'),
                    'needs': err.get('needs', ''),
                    'message': err.get('message', ''),
                    'count': 0,
                    'job_codes': [],
                }
            entry = grouped_errors[key]
            entry['count'] += 1
            jcode = err.get('job_id')
            if jcode and jcode not in entry['job_codes'] and len(entry['job_codes']) < 3:
                entry['job_codes'].append(jcode)
            if not entry['needs'] and err.get('needs'):
                entry['needs'] = err['needs']

        deduped_sync_errors = list(grouped_errors.values())[:5]

        try:
            MetaService.cleanup_expired_published_reels(retention_days=3)
        except Exception as e:
            logger.exception("Reel cleanup failed: %s", e)

        jobs = list(SocialJob.objects.exclude(status__in=['draft', 'deleted']).order_by('-created_at')[:50])
        serializer = HistoryRecordSerializer(jobs, many=True)
        records_data = list(serializer.data)
        for rec in records_data:
            st = insights_status_map.get(rec.get('id'))
            if st:
                rec['insights_status'] = st.get('insights_status', 'ok')
                rec['needs'] = st.get('needs', '')
            else:
                pm = rec.get('platformMetrics') or {}
                statuses = [v.get('metrics_status') for v in pm.values() if isinstance(v, dict) and v.get('metrics_status')]
                needs_list = [v.get('metrics_needs') for v in pm.values() if isinstance(v, dict) and v.get('metrics_needs')]
                if 'available' in statuses:
                    rec['insights_status'] = 'ok'
                elif 'permission_missing' in statuses:
                    rec['insights_status'] = 'permission_missing'
                elif 'error' in statuses:
                    rec['insights_status'] = 'error'
                else:
                    rec['insights_status'] = 'ok'
                rec['needs'] = ', '.join(sorted({n for n in needs_list if n}))

        def _empty_bucket():
            return {
                'views': 0,
                'likes': 0,
                'shares': 0,
                'comments': 0,
                'reach': 0,
                'impressions': 0,
                'saves': 0,
                'post_count': 0,
                'reel_count': 0,
            }

        totals = {
            'all': _empty_bucket(),
            'instagram': _empty_bucket(),
            'facebook': _empty_bucket(),
        }

        def _add_to_bucket(bucket_name: str, m: dict, is_reel: bool, count_item: bool = True):
            b = totals[bucket_name]
            b['views'] += _parse_metric_number(m.get('views')) or _parse_metric_number(m.get('plays'))
            b['likes'] += int(m.get('likes') or 0)
            b['shares'] += int(m.get('shares') or 0)
            b['comments'] += int(m.get('comments') or 0)
            b['reach'] += _parse_metric_number(m.get('reach'))
            b['impressions'] += _parse_metric_number(m.get('impressions'))
            b['saves'] += int(m.get('saves') or 0)
            if count_item:
                if is_reel:
                    b['reel_count'] += 1
                else:
                    b['post_count'] += 1

        for job, rec in zip(jobs, records_data):
            if job.status != 'published':
                continue
            is_reel = job.format in ('reel', 'both') or job.media_type == 'video'
            pm = rec.get('platformMetrics') or {}

            if job.platform == 'both' and (pm.get('facebook') or pm.get('instagram')):
                if pm.get('facebook'):
                    _add_to_bucket('facebook', pm['facebook'], is_reel, count_item=True)
                    _add_to_bucket('all', pm['facebook'], is_reel, count_item=False)
                if pm.get('instagram'):
                    _add_to_bucket('instagram', pm['instagram'], is_reel, count_item=True)
                    _add_to_bucket('all', pm['instagram'], is_reel, count_item=False)
                # Count the cross-posted campaign once in 'all'
                if is_reel:
                    totals['all']['reel_count'] += 1
                else:
                    totals['all']['post_count'] += 1
            else:
                plat_key = job.platform if job.platform in ('facebook', 'instagram') else None
                plat_metrics = pm.get(plat_key) if plat_key else None
                fallback_metrics = plat_metrics or {
                    'views': _parse_metric_number(job.views),
                    'likes': int(job.likes or 0),
                    'shares': int(job.shares or 0),
                    'comments': int(job.comments or 0),
                    'reach': _parse_metric_number(job.reach),
                }
                _add_to_bucket('all', fallback_metrics, is_reel, count_item=True)
                if plat_key:
                    _add_to_bucket(plat_key, fallback_metrics, is_reel, count_item=True)

        return Response(
            {
                'records': records_data,
                'totals': totals,
                'sync_errors': deduped_sync_errors,
                'synced_at': timezone.now().isoformat(),
            },
            status=status.HTTP_200_OK,
        )


class HistoryDebugView(APIView):
    """
    GET /api/history/debug/<job_id>/
    Authenticated diagnostic endpoint returning raw Graph API responses/errors
    for a specific job (access tokens redacted).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)

        debug_result = MetaService.sync_job_engagement(job, debug=True)
        logs = [
            {
                'platform': log.platform,
                'meta_post_id': log.meta_post_id,
                'status': log.status,
                'created_at': log.created_at.isoformat() if log.created_at else None,
            }
            for log in job.publishing_logs.order_by('-created_at')
        ]
        return Response(
            {
                'job_code': job.job_code,
                'platform': job.platform,
                'status': job.status,
                'published_at': job.published_at.isoformat() if job.published_at else None,
                'current_db_metrics': {
                    'likes': job.likes,
                    'comments': job.comments,
                    'shares': job.shares,
                    'reach': job.reach,
                    'views': job.views,
                },
                'publishing_logs': logs,
                'graph_api_version': MetaService.GRAPH_API_VERSION,
                'debug_sync': debug_result,
            },
            status=status.HTTP_200_OK,
        )


class HistoryDownloadView(APIView):
    """
    GET /api/history/<job_identifier>/download/
    Streams the media file (image or video) for a history record with Content-Disposition
    so downloads work without browser CORS issues.
    Source order: stored job.media_url (local or remote) -> Meta Graph API media URL.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, job_identifier):
        import mimetypes
        import requests as http_requests

        job = get_job_by_identifier(job_identifier)
        if not job or job.status == 'deleted':
            return Response({"error": "No downloadable media for this post."}, status=status.HTTP_404_NOT_FOUND)

        # 1. Try stored local file
        local_path = MetaService._resolve_local_media_path(job.media_url)
        if local_path and local_path.is_file():
            ctype, _ = mimetypes.guess_type(str(local_path))
            ctype = ctype or ('video/mp4' if job.media_type == 'video' else 'image/png')
            ext = local_path.suffix or ('.mp4' if 'video' in ctype else '.png')
            resp = HttpResponse(local_path.read_bytes(), content_type=ctype)
            resp['Content-Disposition'] = f'attachment; filename="{job.job_code}{ext}"'
            return resp

        # 2. Try stored remote URL, then Meta Graph API fallback
        candidate_urls = []
        if job.media_url and job.media_url.startswith(('http://', 'https://')):
            candidate_urls.append(job.media_url)

        meta_url = MetaService.resolve_download_media_url(job)
        if meta_url and meta_url not in candidate_urls:
            candidate_urls.append(meta_url)

        for url in candidate_urls:
            try:
                upstream = http_requests.get(url, stream=True, timeout=30)
                if upstream.ok:
                    ctype = (upstream.headers.get('Content-Type') or '').split(';')[0].strip()
                    if not ctype or ctype == 'application/octet-stream':
                        ctype = 'video/mp4' if (job.media_type == 'video' or '.mp4' in url.lower()) else 'image/jpeg'
                    ext = '.mp4' if 'video' in ctype else ('.png' if 'png' in ctype else '.jpg')
                    streaming_resp = StreamingHttpResponse(
                        upstream.iter_content(chunk_size=65536),
                        content_type=ctype,
                    )
                    streaming_resp['Content-Disposition'] = f'attachment; filename="{job.job_code}{ext}"'
                    content_len = upstream.headers.get('Content-Length')
                    if content_len:
                        streaming_resp['Content-Length'] = content_len
                    return streaming_resp
            except Exception as exc:
                logger.warning("Media download stream failed for %s (%s): %s", job.job_code, url, exc)

        return Response(
            {"error": "No downloadable media for this post."},
            status=status.HTTP_404_NOT_FOUND,
        )


class HistoryDeleteView(APIView):
    """
    DELETE /api/history/<job_identifier>/
    Removes a post from history (soft-deletes SocialJob with status='deleted' so
    PublishingLog.meta_post_id remains and sync_recent_meta_posts never re-imports it).
    Optionally deletes from Facebook first if delete_from_facebook=true.
    """
    permission_classes = [IsAuthenticated]

    def delete(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job or job.status == 'deleted':
            return Response({"error": "History record not found."}, status=status.HTTP_404_NOT_FOUND)

        raw_flag = request.data.get('delete_from_facebook')
        if raw_flag is None:
            raw_flag = request.query_params.get('delete_from_facebook', False)
        delete_from_fb = str(raw_flag).strip().lower() in ('true', '1', 'yes')

        fb_status = 'skipped'
        ig_status = 'not_supported' if job.platform in ('instagram', 'both') else 'skipped'

        if delete_from_fb and job.platform in ('facebook', 'both'):
            fb_ok, fb_err = MetaService.delete_facebook_post(job)
            if not fb_ok:
                return Response(
                    {
                        'removed_from_history': False,
                        'facebook': 'failed',
                        'instagram': ig_status,
                        'error': fb_err or 'Failed to delete post from Facebook.',
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            fb_status = 'deleted'

        job.status = 'deleted'
        job.save(update_fields=['status', 'updated_at'])

        return Response(
            {
                'removed_from_history': True,
                'id': job.job_code,
                'facebook': fb_status,
                'instagram': ig_status,
            },
            status=status.HTTP_200_OK,
        )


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
                {"error": "Please select a 3-second MP4 video or PNG/JPG image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = (uploaded_file.content_type or '').lower()
        orig_name = os.path.basename(uploaded_file.name or 'outro_card.png')
        is_mp4 = content_type == 'video/mp4' or orig_name.lower().endswith('.mp4')

        max_bytes = 25 * 1024 * 1024 if is_mp4 else 5 * 1024 * 1024
        if uploaded_file.size > max_bytes:
            return Response(
                {"error": "MP4 outro must be under 25 MB." if is_mp4 else "Image must be under 5 MB."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not is_mp4 and content_type and content_type not in ('image/png', 'image/jpeg', 'image/jpg', 'image/webp'):
            return Response(
                {"error": "Unsupported format. Please upload a 3-second MP4 video or PNG/JPG image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        import io
        import tempfile
        from PIL import Image
        from automation.services.storage_service import StorageService

        uploaded_file.seek(0)
        raw_bytes = uploaded_file.read()

        if is_mp4:
            if b'ftyp' not in raw_bytes[:32]:
                return Response(
                    {"error": "Invalid MP4 file. Please upload a valid 3-second 9:16 MP4 video."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            ffmpeg_bin = VideoService._find_ffmpeg()
            ffprobe_bin = VideoService._find_ffprobe(ffmpeg_bin)
            if ffmpeg_bin or ffprobe_bin:
                try:
                    with tempfile.TemporaryDirectory() as tmpdir:
                        tmp_mp4 = os.path.join(tmpdir, 'outro_check.mp4')
                        with open(tmp_mp4, 'wb') as f:
                            f.write(raw_bytes)
                        meta = VideoService.probe_video_metadata(tmp_mp4, ffprobe_bin, ffmpeg_bin=ffmpeg_bin)
                    w, h = meta['width'], meta['height']
                    if h <= 0 or abs((w / h) - (9.0 / 16.0)) > 0.05:
                        return Response(
                            {"error": f"MP4 outro must have a 9:16 portrait aspect ratio (recommended 1080×1920, got {w}×{h})."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if meta['duration'] <= 0 or meta['duration'] > 5.0:
                        return Response(
                            {"error": f"MP4 outro must be ~3 seconds long (got {meta['duration']:.1f}s, max 5.0s)."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                except Exception as e:
                    return Response(
                        {"error": f"Invalid MP4 outro video: {e}"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            mime = 'video/mp4'
            safe_name = orig_name if orig_name.lower().endswith('.mp4') else f"{orig_name}.mp4"
        else:
            try:
                img = Image.open(io.BytesIO(raw_bytes))
                img.verify()
            except Exception:
                return Response(
                    {"error": "Invalid image file. Please upload a valid PNG, JPG, or MP4."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            safe_name = orig_name
            mime = content_type if content_type in ('image/png', 'image/jpeg', 'image/jpg', 'image/webp') else 'image/png'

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


class WatermarkSettingsView(APIView):
    """
    GET /api/settings/watermark/ -> returns active transparent PNG watermark URL
    GET /api/settings/watermark/?asset=default -> serves the bundled default 1080x1920 PNG
    POST /api/settings/watermark/ -> uploads and persists a 9:16 transparent PNG watermark
    DELETE /api/settings/watermark/ -> resets to bundled default 1080x1920 transparent PNG
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if request.query_params.get('asset') == 'default':
            from django.http import HttpResponse
            default_bytes = VideoService.get_active_watermark_bytes('')
            return HttpResponse(default_bytes, content_type='image/png')

        config = GlobalRateLimitConfig.get_config()
        active_url = (config.active_watermark_url or '').strip()
        return Response({
            "active_watermark_url": active_url,
            "has_custom_watermark": bool(active_url),
            "default_preview_path": "/api/settings/watermark/?asset=default",
            "config": QuotaConfigSerializer(config).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        uploaded_file = request.FILES.get('image') or request.FILES.get('file')
        if not uploaded_file:
            return Response(
                {"error": "Please select a transparent PNG watermark image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded_file.size > 5 * 1024 * 1024:
            return Response(
                {"error": "Watermark PNG must be under 5 MB."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = (uploaded_file.content_type or '').lower()
        if content_type and content_type != 'image/png':
            return Response(
                {"error": "Unsupported format. Please upload a transparent PNG (.png) file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        import io
        from PIL import Image
        from automation.services.storage_service import StorageService

        try:
            uploaded_file.seek(0)
            raw_bytes = uploaded_file.read()
            img = Image.open(io.BytesIO(raw_bytes))
            img.verify()
            img = Image.open(io.BytesIO(raw_bytes))
        except Exception:
            return Response(
                {"error": "Invalid image file. Please upload a valid transparent PNG."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if img.format != 'PNG':
            return Response(
                {"error": "Watermark asset must be a valid PNG image."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        has_alpha = img.mode in ('RGBA', 'LA', 'PA') or ('transparency' in img.info)
        if not has_alpha:
            return Response(
                {"error": "Watermark PNG must have a transparent background (alpha channel)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        w, h = img.size
        if h <= 0 or abs((w / h) - (9.0 / 16.0)) > 0.03:
            return Response(
                {"error": f"Watermark must have a 9:16 vertical aspect ratio (recommended 1080×1920, got {w}×{h})."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            url = StorageService.upload_file(
                raw_bytes,
                "watermarks/advocate_watermark.png",
                content_type="image/png",
                preserve_path=True,
            )
        except Exception as e:
            return Response(
                {"error": f"Failed to store watermark in Supabase Storage: {e}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        version_tag = int(time.time())
        sep = '&' if '?' in url else '?'
        versioned_url = f"{url}{sep}v={version_tag}"

        config = GlobalRateLimitConfig.get_config()
        config.active_watermark_url = versioned_url
        config.save(update_fields=['active_watermark_url', 'updated_at'])
        VideoService.clear_watermark_cache()
        config.refresh_from_db()

        return Response({
            "success": True,
            "active_watermark_url": config.active_watermark_url,
            "has_custom_watermark": True,
            "default_preview_path": "/api/settings/watermark/?asset=default",
            "config": QuotaConfigSerializer(config).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request):
        config = GlobalRateLimitConfig.get_config()
        config.active_watermark_url = ''
        config.save(update_fields=['active_watermark_url', 'updated_at'])
        VideoService.clear_watermark_cache()
        config.refresh_from_db()
        return Response({
            "success": True,
            "active_watermark_url": '',
            "has_custom_watermark": False,
            "default_preview_path": "/api/settings/watermark/?asset=default",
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

        local_dt = timezone.localtime(dt, timezone=tz)
        sched_text = local_dt.strftime("%b %d, %Y at %I:%M %p")

        parsed_intent = GeminiService.parse_command(command_text)
        platform = request.data.get('platform') or parsed_intent.get('platform', 'both')
        format_choice = request.data.get('format') or parsed_intent.get('format', 'reel')
        topic = request.data.get('topic') or parsed_intent.get('topic', 'Legal Awareness Advisory')
        statute = parsed_intent.get('statute_reference', '') or 'Family Courts Act 1964'
        raw_audio_lang = str(request.data.get('audioLanguage') or request.data.get('audio_language') or 'english').strip().lower()
        audio_lang = 'urdu' if raw_audio_lang == 'urdu' else 'english'

        allowed, reason, usage_info = QuotaService.check_daily_limits(
            requested_format=format_choice,
            client_ip=get_client_ip(request),
            target_date=local_dt.date(),
        )
        if not allowed:
            return Response({
                "code": "DAILY_QUOTA_EXCEEDED",
                "message": reason,
                "usage_info": usage_info,
            }, status=status.HTTP_429_TOO_MANY_REQUESTS)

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

        job = SocialJob.objects.create(
            transcript=command_text,
            detected_topic=topic,
            avatar_reply=parsed_intent.get('avatar_reply', f'Saved and scheduled for {sched_text}, Rana Sahib.'),
            platform=platform,
            format=format_choice,
            video_duration=safe_duration,
            audio_language=audio_lang,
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


class DeleteJobView(APIView):
    """
    DELETE /api/jobs/<job_identifier>/
    Deletes a scheduled ('pending') or draft/failed job, freeing its daily slot.
    Allowed up until generation/publishing starts (even 1 minute before scheduled_for).
    """
    def delete(self, request, job_identifier):
        job = get_job_by_identifier(job_identifier)
        if not job:
            return Response({"error": "Job not found."}, status=status.HTTP_404_NOT_FOUND)
        if job.status in ('published', 'processing'):
            return Response(
                {"error": f"Cannot delete a job that is already {job.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        job_code = job.job_code
        job.delete()
        return Response({"deleted": True, "id": job_code}, status=status.HTTP_200_OK)


class ProcessScheduledJobsView(APIView):
    """
    GET or POST /api/jobs/process-scheduled/
    Automatically generates and publishes any 'pending' scheduled jobs whose
    scheduled_for <= now without requiring further approval.
    """
    permission_classes = [AllowAny]

    def _run(self):
        now = timezone.now()
        config = GlobalRateLimitConfig.get_config()
        processed = []

        # 1. Start generation for due pending scheduled jobs
        due_jobs = SocialJob.objects.filter(status='pending', scheduled_for__lte=now).order_by('scheduled_for')
        for job in due_jobs:
            try:
                job.status = 'processing'
                job.progress = 20
                job.active_agent = 'researcher'
                job.status_message = 'Scheduled time reached — generating automatically...'
                job.save()

                if not job.caption:
                    legal_data = GeminiService.generate_legal_content(
                        topic=job.detected_topic,
                        statute=job.statute_reference or 'Family Courts Act 1964',
                        format_choice=job.format,
                        user_command=job.transcript,
                    )
                    job.caption = legal_data.get('caption', '')
                    job.hashtags = legal_data.get('hashtags', [])
                    job.statute_reference = legal_data.get('statute_reference', job.statute_reference)
                    job.preview_graphic = legal_data.get('preview_graphic', {})

                if job.media_url:
                    job.progress = 95
                    job.save()
                    MetaService.publish_job(job)
                    processed.append({"id": job.job_code, "status": job.status})
                elif job.format == 'post':
                    job.media_type = 'image'
                    job.media_url = GeminiService.generate_image_graphic(job.detected_topic, job.preview_graphic)
                    job.progress = 90
                    job.save()
                    MetaService.publish_job(job)
                    processed.append({"id": job.job_code, "status": job.status})
                else:
                    job.media_type = 'video'
                    selected_dur = job.video_duration or 10
                    ai_duration = selected_dur if getattr(config, 'outro_adds_extra_duration', True) else max(5, selected_dur - 3)
                    op_name, _ = GeminiService.start_veo_video_operation(
                        job.detected_topic,
                        duration=ai_duration,
                        user_command=job.transcript,
                        audio_language=job.audio_language,
                    )
                    if op_name:
                        job.operation_id = op_name
                        job.progress = 55
                        job.save()
                        processed.append({"id": job.job_code, "status": "processing"})
                    else:
                        job.media_url = VideoService.get_or_create_outro_bumper_url()
                        job.save()
                        MetaService.publish_job(job)
                        processed.append({"id": job.job_code, "status": job.status})
            except Exception as e:
                job.status = 'failed'
                job.error_message = str(e)
                job.save()
                processed.append({"id": job.job_code, "status": "failed", "error": str(e)})

        # 2. Finalize & auto-publish any scheduled jobs still generating video
        in_flight = SocialJob.objects.filter(
            status='processing',
            scheduled_for__isnull=False,
            operation_id__isnull=False,
        ).exclude(operation_id='')
        for job in in_flight:
            try:
                is_done, video_bytes = GeminiService.check_veo_operation_status(job.operation_id)
                if is_done and video_bytes:
                    selected_dur = job.video_duration or 10
                    total_dur = selected_dur + 3 if getattr(config, 'outro_adds_extra_duration', True) else selected_dur
                    master_bytes, _ = VideoService.assemble_reel(video_bytes, total_duration=total_dur)
                    from automation.services.storage_service import StorageService
                    job.media_url = StorageService.upload_file(master_bytes, f"reel_{job.job_code}.mp4", "video/mp4")
                    job.progress = 95
                    job.save()
                    MetaService.publish_job(job)
                    processed.append({"id": job.job_code, "status": job.status})
                elif is_done:
                    job.status = 'failed'
                    job.error_message = 'Scheduled video generation returned no video output.'
                    job.save()
                    processed.append({"id": job.job_code, "status": "failed"})
            except Exception as e:
                job.status = 'failed'
                job.error_message = str(e)
                job.save()
                processed.append({"id": job.job_code, "status": "failed", "error": str(e)})

        return Response({"processed": processed, "count": len(processed)}, status=status.HTTP_200_OK)

    def get(self, request):
        return self._run()

    def post(self, request):
        return self._run()


class VideoQualitySettingsView(APIView):
    """
    GET /api/settings/video-quality/ -> returns current video_resolution ('360p' or '720p')
    Editable only via Django Admin backend dashboard.
    """
    def get(self, request):
        config = GlobalRateLimitConfig.get_config()
        return Response({
            "video_resolution": config.video_resolution or '360p',
        }, status=status.HTTP_200_OK)
