from unittest.mock import patch
from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework import status
from automation.models import GlobalRateLimitConfig, SocialJob, PasswordResetOTP
from automation.services.video_service import VideoService
from automation.services.quota_service import QuotaService


class AutomationIntegrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="test_advocate",
            email="test@chambers.pk",
            password="testpassword123",
        )
        self.client.force_authenticate(user=self.user)
        self.config = GlobalRateLimitConfig.get_config()
        self.config.daily_video_limit = 1
        self.config.daily_post_limit = 1
        self.config.allow_parallel_jobs = False
        self.config.save()

    def test_parse_command_endpoint(self):
        """Tests parsing a typed or spoken legal command."""
        payload = {"command": "Instagram aur Facebook dono pe aik reel banao khula pe"}
        response = self.client.post("/api/commands/parse/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertIn("id", data)
        self.assertEqual(data["platform"], "both")
        self.assertEqual(data["format"], "reel")
        self.assertIn("Khula", data["detectedTopic"])
        self.assertIn("Rana Sahib", data["avatarReply"])

    def test_concurrency_lock_guard(self):
        """Tests that initiating a new job while one is PROCESSING returns HTTP 409 Conflict."""
        # Create an in-progress job
        active_job = SocialJob.objects.create(
            job_code="JOB-ACTIVE1",
            transcript="Existing generation",
            detected_topic="Child Custody Guardian Court Guidelines",
            status="processing",
            format="reel",
        )

        payload = {"command": "Bail jurisprudence post banao Facebook pe"}
        response = self.client.post("/api/commands/parse/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        data = response.json()
        self.assertEqual(data["code"], "GENERATION_IN_PROGRESS")
        self.assertIn("already have a Awareness Reel (10-Second Video) generation in progress", data["message"])
        self.assertEqual(data["active_job"]["id"], "JOB-ACTIVE1")

    def test_daily_rate_limiting_enforcement(self):
        """Tests that exceeding the 1 video per day limit returns HTTP 429."""
        # Mark 1 video as completed today
        SocialJob.objects.create(
            job_code="JOB-TODAY1",
            transcript="Khula reel",
            detected_topic="Khula decrees",
            status="completed",
            format="reel",
        )

        payload = {"command": "Instagram pe doosri video reel banao"}
        response = self.client.post("/api/commands/parse/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        data = response.json()
        self.assertEqual(data["code"], "DAILY_QUOTA_EXCEEDED")
        self.assertIn("Daily video generation limit reached", data["message"])

    def test_approve_and_status_pipeline(self):
        """Tests advocate approval and status polling pipeline."""
        # Create draft job
        job = SocialJob.objects.create(
            job_code="JOB-APPROVE1",
            transcript="Talaq-e-Tafweez awareness post",
            detected_topic="Talaq-e-Tafweez",
            status="draft",
            format="post",
            platform="both",
        )

        approve_payload = {
            "topic": "Talaq-e-Tafweez Clause 18 Explained",
            "platform": "both",
            "format": "post",
            "schedule": "now"
        }
        resp = self.client.post(f"/api/jobs/{job.job_code}/approve/", approve_payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, "completed")
        self.assertIsNotNone(job.media_url)
        self.assertIn("Muslim Family Laws Ordinance", job.caption)

        # Status endpoint
        status_resp = self.client.get(f"/api/jobs/{job.job_code}/status/")
        self.assertEqual(status_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(status_resp.json()["status"], "completed")

    @override_settings(META_PAGE_ID='', META_PAGE_ACCESS_TOKEN='', META_INSTAGRAM_ACCOUNT_ID='')
    def test_publish_endpoint(self):
        """Tests publishing to Meta social channels."""
        job = SocialJob.objects.create(
            job_code="JOB-PUB1",
            transcript="Pre-arrest bail post",
            detected_topic="Pre-arrest bail Section 498 CrPC",
            status="completed",
            format="post",
            platform="facebook",
            caption="Section 498 CrPC Pre-Arrest Bail Jurisprudence Explained.",
            media_type="image",
            media_url="/media/test_bail.png",
        )

        with patch.dict('os.environ', {'META_PAGE_ID': '', 'META_PAGE_ACCESS_TOKEN': '', 'META_INSTAGRAM_ACCOUNT_ID': ''}):
            pub_resp = self.client.post(f"/api/jobs/{job.job_code}/publish/", {}, format="json")
        self.assertEqual(pub_resp.status_code, status.HTTP_200_OK)
        data = pub_resp.json()
        self.assertTrue(data["success"])
        job.refresh_from_db()
        self.assertEqual(job.status, "published")
        self.assertIsNotNone(job.post_url)

    def test_history_list_endpoint(self):
        """Tests GET /api/history/ endpoint."""
        SocialJob.objects.create(
            job_code="JOB-HIST1",
            transcript="Child custody post",
            detected_topic="Child Custody Interim Visitation",
            status="published",
            format="post",
            platform="both",
            caption="Guardians and Wards Act Section 12 interim visitation guidelines.",
            likes=50,
            shares=12,
        )

        resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        payload = resp.json()
        records = payload["records"]
        self.assertGreaterEqual(len(records), 1)
        first = records[0]
        self.assertIn("title", first)
        self.assertIn("engagement", first)
        self.assertIn("totals", payload)
        self.assertIn("sync_errors", payload)
        self.assertIn("synced_at", payload)

    def test_custom_video_duration_bounds(self):
        """Tests that custom reel duration is enforced between 10s and 90s."""
        self.config.daily_video_limit = 10
        self.config.save()

        job1 = SocialJob.objects.create(
            job_code="JOB-DUR1",
            transcript="Khula reel 30s",
            detected_topic="Khula timeline",
            status="draft",
            format="reel",
        )
        self.client.post(f"/api/jobs/{job1.job_code}/approve/", {"duration": 30}, format="json")
        job1.refresh_from_db()
        self.assertEqual(job1.video_duration, 30)

        # 2. Exceeding max (e.g. 150s) gets safely clamped to 90s for cost management
        job2 = SocialJob.objects.create(
            job_code="JOB-DUR2",
            transcript="Khula reel 150s",
            detected_topic="Khula timeline",
            status="draft",
            format="reel",
        )
        self.client.post(f"/api/jobs/{job2.job_code}/approve/", {"duration": 150}, format="json")
        job2.refresh_from_db()
        self.assertEqual(job2.video_duration, 90)

        # 3. Below minimum (e.g. 4s) gets safely clamped to 10s
        job3 = SocialJob.objects.create(
            job_code="JOB-DUR3",
            transcript="Khula reel 4s",
            detected_topic="Khula timeline",
            status="draft",
            format="reel",
        )
        self.client.post(f"/api/jobs/{job3.job_code}/approve/", {"duration": 4}, format="json")
        job3.refresh_from_db()
        self.assertEqual(job3.video_duration, 10)

    def test_video_service_bumper_card(self):
        """Tests that the 3-second Chambers Outro Bumper Card generates valid PNG bytes."""
        card_bytes = VideoService.generate_outro_bumper_card()
        self.assertIsInstance(card_bytes, bytes)
        self.assertGreater(len(card_bytes), 5000)

    def test_custom_outro_card_studio_ai_and_upload(self):
        """Tests the Outro Card Studio: generating via AI prompt and direct upload."""
        # 1. Generate via AI Prompt
        prompt = "Modern high court navy blue and gold seal card"
        ai_url = VideoService.generate_outro_from_prompt(prompt)
        self.assertTrue(ai_url.endswith('.png'))
        self.config.refresh_from_db()
        self.assertEqual(self.config.active_outro_card_url, ai_url)

        # 2. Simulate user uploading a custom image from PC
        from django.core.files.uploadedfile import SimpleUploadedFile
        dummy_png = VideoService.generate_outro_bumper_card()
        upload = SimpleUploadedFile("my_chambers_card.png", dummy_png, content_type="image/png")
        self.config.custom_outro_image = upload
        self.config.save()
        self.config.refresh_from_db()

        # Check active outro card was replaced
        self.assertIn("my_chambers_card", self.config.active_outro_card_url)
        active_url = VideoService.get_or_create_outro_bumper_url()
        self.assertEqual(active_url, self.config.active_outro_card_url)

        # Verify get_active_outro_card_bytes returns the pre-uploaded bytes
        active_bytes = VideoService.get_active_outro_card_bytes()
        self.assertEqual(active_bytes, dummy_png)

    def test_omni_status_failure_marks_job_failed(self):
        """Tests that a completed-without-video or failed Gemini Omni interaction marks the job failed."""
        job = SocialJob.objects.create(
            job_code="JOB-OMNI-FAIL",
            transcript="Khula reel",
            detected_topic="Khula Decrees",
            status="processing",
            format="reel",
            operation_id="interaction_123",
        )
        with patch("automation.services.gemini_service.GeminiService.check_veo_operation_status", return_value=(True, None)):
            resp = self.client.get(f"/api/jobs/{job.job_code}/status/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, "failed")
        self.assertIsNotNone(job.error_message)

    def test_outro_card_settings_endpoint(self):
        """Tests uploading and resetting the 3-second outro card via /api/settings/outro-card/."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        png_bytes = VideoService.generate_outro_bumper_card()
        upload = SimpleUploadedFile("gallery_card.png", png_bytes, content_type="image/png")

        resp = self.client.post("/api/settings/outro-card/", {"image": upload}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        data = resp.json()
        self.assertTrue(data["success"])
        self.assertIn("gallery_card", data["active_outro_card_url"])
        self.assertEqual(VideoService.get_active_outro_card_bytes(), png_bytes)

        del_resp = self.client.delete("/api/settings/outro-card/")
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(del_resp.json()["success"])

    def test_meta_credentials_settings_endpoint(self):
        """Tests saving and masking Meta Graph API credentials via /api/settings/meta/."""
        post_resp = self.client.post(
            "/api/settings/meta/",
            {
                "meta_page_id": "9988776655",
                "meta_instagram_account_id": "17841400998877",
                "meta_page_access_token": "EAAGTestToken1234567890XYZ",
            },
            format="json",
        )
        self.assertEqual(post_resp.status_code, status.HTTP_200_OK)
        data = post_resp.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["meta_page_id"], "9988776655")
        self.assertEqual(data["meta_instagram_account_id"], "17841400998877")
        self.assertTrue(data["has_access_token"])
        self.assertNotIn("EAAGTestToken1234567890XYZ", data["access_token_masked"])
        self.assertTrue(data["access_token_masked"].startswith("EAAGTe"))

        # Subsequent GET returns masked token, never raw secret
        get_resp = self.client.get("/api/settings/meta/")
        self.assertEqual(get_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(get_resp.json()["meta_page_id"], "9988776655")
        self.assertTrue(get_resp.json()["has_access_token"])

    def test_three_day_reel_cleanup_preserves_history_and_likes(self):
        """Tests that published reel videos older than 3 days are deleted while history & likes remain."""
        from datetime import timedelta
        from django.utils import timezone
        from automation.services.meta_service import MetaService
        from automation.services.storage_service import StorageService

        old_url = StorageService.upload_file(b"fake-mp4-bytes", "old_reel.mp4", "video/mp4")
        old_job = SocialJob.objects.create(
            job_code="JOB-OLD3D",
            transcript="Khula reel 4 days ago",
            detected_topic="Khula Decrees",
            status="published",
            format="reel",
            platform="both",
            media_type="video",
            media_url=old_url,
            published_at=timezone.now() - timedelta(days=4),
            likes=340,
            comments=28,
            shares=52,
            reach="4,200",
        )

        cleaned = MetaService.cleanup_expired_published_reels(retention_days=3)
        self.assertEqual(cleaned, 1)

        old_job.refresh_from_db()
        self.assertIsNone(old_job.media_url)
        self.assertIsNotNone(old_job.media_deleted_at)
        self.assertEqual(old_job.status, "published")
        self.assertEqual(old_job.likes, 340)
        self.assertEqual(old_job.comments, 28)
        self.assertEqual(old_job.shares, 52)
        self.assertEqual(old_job.reach, "4,200")

        with patch.object(MetaService, "get_history_start_date", return_value=timezone.now() - timedelta(days=10)):
            hist_resp = self.client.get("/api/history/")
        self.assertEqual(hist_resp.status_code, status.HTTP_200_OK)
        matching = [r for r in hist_resp.json()["records"] if r["id"] == "JOB-OLD3D"]
        self.assertEqual(len(matching), 1)
        self.assertTrue(matching[0]["mediaExpired"])
        self.assertEqual(matching[0]["likes"], 340)

    def test_non_uuid_missing_job_returns_404_not_500(self):
        """Tests that a missing non-UUID job_code like JOB-1831 returns 404 instead of UUID ValidationError."""
        resp = self.client.post("/api/jobs/JOB-1831/publish/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
        status_resp = self.client.get("/api/jobs/JOB-1831/status/")
        self.assertEqual(status_resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_backfill_and_exact_history_platform_urls(self):
        """Tests backfilling exact FB & IG reel links onto older published records."""
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService

        job = SocialJob.objects.create(
            job_code="JOB-BACKFILL1",
            transcript="Khula reel",
            detected_topic="Khula Decrees",
            status="published",
            format="reel",
            platform="both",
            media_type="video",
            post_url="https://instagram.com/rana_shujaa_farooq_adv",
        )
        fb_log = PublishingLog.objects.create(
            job=job,
            platform="facebook",
            meta_post_id="1122334455",
            status="success",
            response_payload={"id": "1122334455"},
        )
        ig_log = PublishingLog.objects.create(
            job=job,
            platform="instagram",
            meta_post_id="179999999999",
            status="success",
            response_payload={"url": "https://instagram.com/p/179999999999/"},
        )

        def fake_resolve(platform, meta_post_id, is_video=False):
            if platform == "facebook":
                return "https://www.facebook.com/page/videos/1122334455/"
            return "https://www.instagram.com/reel/Cxyz123/"

        with patch.object(MetaService, "resolve_post_permalink", side_effect=fake_resolve):
            updated = MetaService.backfill_published_urls()

        self.assertEqual(updated, 2)
        fb_log.refresh_from_db()
        ig_log.refresh_from_db()
        self.assertEqual(fb_log.response_payload["url"], "https://www.facebook.com/page/videos/1122334455/")
        self.assertEqual(ig_log.response_payload["url"], "https://www.instagram.com/reel/Cxyz123/")

        hist_resp = self.client.get("/api/history/")
        self.assertEqual(hist_resp.status_code, status.HTTP_200_OK)
        rec = next(r for r in hist_resp.json()["records"] if r["id"] == "JOB-BACKFILL1")
        self.assertEqual(rec["facebookUrl"], "https://www.facebook.com/page/videos/1122334455/")
        self.assertEqual(rec["instagramUrl"], "https://www.instagram.com/reel/Cxyz123/")

    def test_dummy_history_removed_on_history_fetch(self):
        """Tests that legacy dummy HIST-101..104 rows are purged and real jobs remain."""
        SocialJob.objects.create(
            job_code="HIST-104",
            transcript="Dummy",
            detected_topic="Dummy Topic",
            status="published",
            format="post",
        )
        SocialJob.objects.create(
            job_code="JOB-REAL1",
            transcript="Real command",
            detected_topic="Real Topic",
            status="published",
            format="reel",
        )
        resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ids = [r["id"] for r in resp.json()["records"]]
        self.assertNotIn("HIST-104", ids)
        self.assertIn("JOB-REAL1", ids)

    def test_pre_dec_4_history_is_removed(self):
        """Tests that SocialJob records created before 4 Dec 2026 are purged on history fetch."""
        from datetime import datetime
        from zoneinfo import ZoneInfo

        old_job = SocialJob.objects.create(
            job_code="JOB-NOV",
            transcript="Old post",
            detected_topic="Old Topic",
            status="published",
            format="post",
        )
        SocialJob.objects.filter(pk=old_job.pk).update(
            created_at=datetime(2026, 12, 3, 23, 59, 0, tzinfo=ZoneInfo("Asia/Karachi"))
        )

        resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ids = [r["id"] for r in resp.json()["records"]]
        self.assertNotIn("JOB-NOV", ids)

    def test_history_timestamp_uses_local_pakistan_timezone(self):
        """Tests that HistoryRecordSerializer formats UTC timestamps in Asia/Karachi (UTC+5)."""
        from datetime import datetime, timezone as dt_tz
        from automation.serializers import HistoryRecordSerializer

        utc_dt = datetime(2026, 12, 4, 17, 30, 0, tzinfo=dt_tz.utc)  # 10:30 PM PKT
        job = SocialJob.objects.create(
            job_code="JOB-TZ1",
            transcript="Timezone test",
            detected_topic="TZ Test",
            status="published",
            format="reel",
            published_at=utc_dt,
        )
        data = HistoryRecordSerializer(job).data
        self.assertEqual(data["timestamp"], "Dec 04 at 10:30 PM")

    def test_schedule_pending_job_when_quota_reached(self):
        """Tests saving a prompt for a future date with status='pending' and viewing it in History."""
        from datetime import timedelta
        from django.utils import timezone

        future_dt = (timezone.now() + timedelta(days=1)).replace(microsecond=0).isoformat()
        resp = self.client.post(
            "/api/jobs/schedule-pending/",
            {
                "command": "Instagram aur Facebook pe Khula ke baare mein reel banao",
                "scheduled_for": future_dt,
                "platform": "both",
                "format": "reel",
                "duration": 20,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        data = resp.json()
        self.assertEqual(data["status"], "pending")
        self.assertIn("caption", data)

        hist_resp = self.client.get("/api/history/")
        self.assertEqual(hist_resp.status_code, status.HTTP_200_OK)
        rec = next(r for r in hist_resp.json()["records"] if r["id"] == data["id"])
        self.assertEqual(rec["status"], "Scheduled")
        self.assertTrue(bool(rec["scheduledFor"]))
        self.assertTrue(bool(rec["caption"]))

    def test_video_quality_settings_endpoint_and_gemini_usage(self):
        """Tests default 360p video quality and that it is only editable from Django Admin/backend."""
        get_resp = self.client.get("/api/settings/video-quality/")
        self.assertEqual(get_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(get_resp.json()["video_resolution"], "360p")

        # Frontend POST is disabled (admin-only in backend dashboard)
        post_resp = self.client.post(
            "/api/settings/video-quality/",
            {"video_resolution": "720p"},
            format="json",
        )
        self.assertEqual(post_resp.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        # Updating via backend model / Django Admin works
        self.config.video_resolution = "720p"
        self.config.save()
        get_resp2 = self.client.get("/api/settings/video-quality/")
        self.assertEqual(get_resp2.json()["video_resolution"], "720p")

    def test_admin_outro_duration_mode_10_plus_3_vs_7_plus_3(self):
        """Tests admin checkbox toggling between 10+3s (13s total) and 7+3s (10s total)."""
        self.config.daily_video_limit = 5
        self.config.outro_adds_extra_duration = True
        self.config.save()

        job1 = SocialJob.objects.create(
            job_code="JOB-MODE13",
            transcript="Khula reel",
            detected_topic="Khula Decrees",
            status="draft",
            format="reel",
        )
        with patch("automation.services.gemini_service.GeminiService.start_veo_video_operation", return_value=("op_13", None)) as mock_start:
            self.client.post(f"/api/jobs/{job1.job_code}/approve/", {"duration": 10}, format="json")
            mock_start.assert_called_once()
            self.assertEqual(mock_start.call_args.kwargs["duration"], 10)
        job1.refresh_from_db()
        self.assertIn("13-second reel (10s AI scene + 3s", job1.status_message)

        self.config.outro_adds_extra_duration = False
        self.config.save()
        job2 = SocialJob.objects.create(
            job_code="JOB-MODE10",
            transcript="Khula reel",
            detected_topic="Khula Decrees",
            status="draft",
            format="reel",
        )
        with patch("automation.services.gemini_service.GeminiService.start_veo_video_operation", return_value=("op_10", None)) as mock_start:
            self.client.post(f"/api/jobs/{job2.job_code}/approve/", {"duration": 10}, format="json")
            mock_start.assert_called_once()
            self.assertEqual(mock_start.call_args.kwargs["duration"], 7)
        job2.refresh_from_db()
        self.assertIn("10-second reel (7s AI scene + 3s", job2.status_message)

    def test_watermark_default_and_dynamic_config(self):
        """Tests default ('Rana Shujaa Farooq') and dynamic advocate watermark configuration."""
        default_cfg = VideoService.get_watermark_config()
        self.assertEqual(default_cfg["watermark_text"], "Rana Shujaa Farooq")
        self.assertEqual(default_cfg["opacity"], 0.12)
        self.assertEqual(default_cfg["position"], "center")

        # Dynamic advocate configuration via GlobalRateLimitConfig
        self.config.advocate_name = "Advocate Ayesha Khan"
        self.config.save()
        dynamic_cfg = VideoService.get_watermark_config()
        self.assertEqual(dynamic_cfg["watermark_text"], "Advocate Ayesha Khan")

        # Explicit advocate override
        explicit_cfg = VideoService.get_watermark_config(advocate_name="Barrister Ali Raza")
        self.assertEqual(explicit_cfg["watermark_text"], "Barrister Ali Raza")

    def test_watermark_responsive_fontsize_bounds(self):
        """Tests responsive font sizing across portrait, landscape, square, and long names."""
        f_portrait = VideoService._compute_responsive_fontsize(1080, 1920, "Rana Shuja Farooq")
        f_small_portrait = VideoService._compute_responsive_fontsize(360, 640, "Rana Shuja Farooq")
        f_landscape = VideoService._compute_responsive_fontsize(1920, 1080, "Rana Shuja Farooq")
        f_square = VideoService._compute_responsive_fontsize(1080, 1080, "Rana Shuja Farooq")
        f_long_name = VideoService._compute_responsive_fontsize(360, 640, "Advocate Muhammad Aurangzeb Qureshi Khan")

        self.assertGreater(f_portrait, f_small_portrait)
        self.assertGreaterEqual(f_portrait, 85)
        self.assertGreaterEqual(f_landscape, 85)
        self.assertGreaterEqual(f_square, 85)
        self.assertLess(f_long_name, f_small_portrait)
        self.assertGreaterEqual(f_long_name, 14)

    def _generate_synthetic_mp4(self, width: int, height: int, duration: float, with_audio: bool = True) -> bytes:
        import subprocess
        import tempfile
        import os

        ffmpeg_bin = VideoService._find_ffmpeg()
        self.assertIsNotNone(ffmpeg_bin, "FFmpeg must be installed to run video watermarking tests.")
        with tempfile.TemporaryDirectory() as tmpdir:
            out_path = os.path.join(tmpdir, "synth.mp4")
            cmd = [
                ffmpeg_bin, "-y",
                "-f", "lavfi", "-i", f"color=c=0x102030:s={width}x{height}:d={duration}:r=24",
            ]
            if with_audio:
                cmd.extend(["-f", "lavfi", "-i", f"sine=frequency=440:duration={duration}"])
            cmd.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
            if with_audio:
                cmd.extend(["-c:a", "aac", "-shortest"])
            cmd.append(out_path)
            subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
            with open(out_path, "rb") as f:
                return f.read()

    def _extract_frame_bytes(self, video_bytes: bytes, timestamp: float) -> bytes:
        import subprocess
        import tempfile
        import os

        ffmpeg_bin = VideoService._find_ffmpeg()
        with tempfile.TemporaryDirectory() as tmpdir:
            vid_path = os.path.join(tmpdir, "v.mp4")
            png_path = os.path.join(tmpdir, "frame.png")
            with open(vid_path, "wb") as f:
                f.write(video_bytes)
            subprocess.run(
                [ffmpeg_bin, "-y", "-ss", str(timestamp), "-i", vid_path, "-frames:v", "1", png_path],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                check=True,
            )
            with open(png_path, "rb") as f:
                return f.read()

    def test_ffmpeg_watermark_formats_audio_and_full_duration(self):
        """
        Tests FFmpeg watermarking across 9:16, 16:9, and 1:1 aspect ratios,
        verifying original dimensions, audio preservation, and first-to-last frame visibility.
        """
        import tempfile
        import os

        ffmpeg_bin = VideoService._find_ffmpeg()
        ffprobe_bin = VideoService._find_ffprobe(ffmpeg_bin)
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        cases = [
            (360, 640, 2.0, None),             # 9:16 portrait, default 'Rana Shuja Farooq'
            (640, 360, 2.0, "Advocate Ali"),   # 16:9 landscape, dynamic advocate
            (480, 480, 4.0, "Rana Shuja Farooq"),  # 1:1 square, longer duration
        ]

        for width, height, duration, adv_name in cases:
            raw_bytes = self._generate_synthetic_mp4(width, height, duration, with_audio=True)
            wm_bytes = VideoService.apply_advocate_watermark(raw_bytes, advocate_name=adv_name)
            self.assertGreater(len(wm_bytes), 0)

            with tempfile.TemporaryDirectory() as tmpdir:
                wm_path = os.path.join(tmpdir, "wm.mp4")
                with open(wm_path, "wb") as f:
                    f.write(wm_bytes)
                meta = VideoService.probe_video_metadata(wm_path, ffprobe_bin, ffmpeg_bin=ffmpeg_bin)

            self.assertEqual(meta["width"], width)
            self.assertEqual(meta["height"], height)
            self.assertTrue(meta["has_audio"])
            self.assertAlmostEqual(meta["duration"], duration, delta=0.35)

            # Verify watermark pixels exist at both start (first frame) and near end (last frame)
            self.assertNotEqual(
                self._extract_frame_bytes(raw_bytes, 0.0),
                self._extract_frame_bytes(wm_bytes, 0.0),
            )
            self.assertNotEqual(
                self._extract_frame_bytes(raw_bytes, max(0.1, duration - 0.25)),
                self._extract_frame_bytes(wm_bytes, max(0.1, duration - 0.25)),
            )

    def test_job_status_auto_watermarks_and_fails_closed_on_error(self):
        """
        Tests that JobStatusView automatically watermarks Gemini video output
        and never silently returns an unwatermarked video if watermarking fails.
        """
        ffmpeg_bin = VideoService._find_ffmpeg()
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        raw_bytes = self._generate_synthetic_mp4(360, 640, 2.0, with_audio=True)
        job = SocialJob.objects.create(
            job_code="JOB-WM-OK",
            transcript="Khula awareness reel",
            detected_topic="Khula Decrees",
            status="processing",
            format="reel",
            video_duration=10,
            operation_id="op_wm_ok",
        )

        with patch(
            "automation.services.gemini_service.GeminiService.check_veo_operation_status",
            return_value=(True, raw_bytes),
        ):
            resp = self.client.get(f"/api/jobs/{job.job_code}/status/")

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, "completed")
        self.assertTrue(job.media_url)

        # Verify fail-closed: if watermarking fails, job is marked failed and no media_url is saved
        job_fail = SocialJob.objects.create(
            job_code="JOB-WM-FAIL",
            transcript="Bail reel",
            detected_topic="Bail Jurisprudence",
            status="processing",
            format="reel",
            video_duration=10,
            operation_id="op_wm_fail",
        )
        with patch(
            "automation.services.gemini_service.GeminiService.check_veo_operation_status",
            return_value=(True, raw_bytes),
        ), patch(
            "automation.services.video_service.VideoService.assemble_reel",
            side_effect=RuntimeError("Simulated FFmpeg failure"),
        ):
            resp_fail = self.client.get(f"/api/jobs/{job_fail.job_code}/status/")

        self.assertEqual(resp_fail.status_code, status.HTTP_200_OK)
        job_fail.refresh_from_db()
        self.assertEqual(job_fail.status, "failed")
        self.assertIn("Simulated FFmpeg failure", job_fail.error_message)
        self.assertFalse(job_fail.media_url)

    def test_content_only_watermark_leaves_outro_untouched(self):
        """
        Tests that assemble_reel and exclude_tail_seconds=3.0 watermark AI content
        while leaving the final 3-second outro completely untouched.
        """
        ffmpeg_bin = VideoService._find_ffmpeg()
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        # Test 1: assemble_reel with 2s AI content + 3s outro = 5s total
        ai_content = self._generate_synthetic_mp4(360, 640, 2.0, with_audio=True)
        master_bytes, _ = VideoService.assemble_reel(ai_content, total_duration=5)
        master_meta = VideoService.probe_video_metadata(
            self._write_temp_mp4(master_bytes), None, ffmpeg_bin=ffmpeg_bin
        )
        self.assertAlmostEqual(master_meta["duration"], 5.0, delta=0.4)

        # Outro frames at t=3.5s and t=4.5s should match pure outro card pixels (no watermark text)
        # while content frame at t=0.5s differs from unwatermarked outro
        from PIL import Image
        import io
        outro_card = Image.open(io.BytesIO(VideoService.get_active_outro_card_bytes())).convert("RGB")
        frame_outro = Image.open(io.BytesIO(self._extract_frame_bytes(master_bytes, 4.0))).convert("RGB")
        # Mean pixel difference in center region of outro should be negligible (just H.264 compression)
        cx, cy = frame_outro.width // 2, frame_outro.height // 2
        crop_box = (cx - 120, cy - 40, cx + 120, cy + 40)
        diff = sum(
            abs(a - b)
            for p1, p2 in zip(outro_card.crop(crop_box).getdata(), frame_outro.crop(crop_box).getdata())
            for a, b in zip(p1, p2)
        ) / (240 * 80 * 3)
        self.assertLess(diff, 4.0)

        # Test 2: exclude_tail_seconds=3.0 on a 6s pre-stitched video
        pre_stitched = self._generate_synthetic_mp4(360, 640, 6.0, with_audio=True)
        wm_content_only = VideoService.apply_advocate_watermark(pre_stitched, exclude_tail_seconds=3.0)
        # Content at t=1.0s is watermarked
        self.assertNotEqual(
            self._extract_frame_bytes(pre_stitched, 1.0),
            self._extract_frame_bytes(wm_content_only, 1.0),
        )
        # Outro at t=4.5s has zero watermark (center crop matches original)
        f_orig = Image.open(io.BytesIO(self._extract_frame_bytes(pre_stitched, 4.5))).convert("RGB")
        f_wm = Image.open(io.BytesIO(self._extract_frame_bytes(wm_content_only, 4.5))).convert("RGB")
        outro_diff = sum(
            abs(a - b)
            for p1, p2 in zip(f_orig.crop((60, 280, 300, 360)).getdata(), f_wm.crop((60, 280, 300, 360)).getdata())
            for a, b in zip(p1, p2)
        ) / (240 * 80 * 3)
        self.assertLess(outro_diff, 3.0)

    def _write_temp_mp4(self, data: bytes) -> str:
        import tempfile
        f = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)
        f.write(data)
        f.close()
        self.addCleanup(lambda: __import__("os").unlink(f.name) if __import__("os").path.exists(f.name) else None)
        return f.name

    def test_storage_service_supabase_upload_success(self):
        """Tests that StorageService.upload_file returns the Supabase public URL on success."""
        from automation.services.storage_service import StorageService
        from unittest.mock import MagicMock

        mock_bucket = MagicMock()
        mock_bucket.get_public_url.return_value = "https://example.supabase.co/storage/v1/object/public/lawyer-media/abc_reel.mp4"
        mock_client = MagicMock()
        mock_client.storage.from_.return_value = mock_bucket

        with patch.object(StorageService, "get_supabase_client", return_value=mock_client):
            url = StorageService.upload_file(b"mp4bytes", "reel.mp4", "video/mp4")

        self.assertEqual(url, "https://example.supabase.co/storage/v1/object/public/lawyer-media/abc_reel.mp4")
        mock_bucket.upload.assert_called_once()

    def test_storage_service_vercel_upload_failure_no_local_fallback(self):
        """Tests that on Vercel, Supabase upload failure raises RuntimeError and never writes to MEDIA_ROOT."""
        from automation.services.storage_service import StorageService
        from unittest.mock import MagicMock

        mock_bucket = MagicMock()
        mock_bucket.upload.side_effect = RuntimeError("Bucket quota exceeded")
        mock_client = MagicMock()
        mock_client.storage.from_.return_value = mock_bucket

        with patch.dict("os.environ", {"VERCEL": "1"}), \
             patch.object(StorageService, "get_supabase_client", return_value=mock_client), \
             patch("pathlib.Path.mkdir") as mock_mkdir:
            with self.assertRaises(RuntimeError) as ctx:
                StorageService.upload_file(b"mp4bytes", "reel.mp4", "video/mp4")

        self.assertIn("Bucket quota exceeded", str(ctx.exception))
        mock_mkdir.assert_not_called()

    def test_job_status_upload_failure_marks_failed_and_no_completed_without_url(self):
        """Tests that upload failure or empty URL in JobStatusView marks job failed instead of 500 or completed."""
        job = SocialJob.objects.create(
            job_code="JOB-UPFAIL",
            transcript="Child custody reel",
            detected_topic="Child Custody",
            status="processing",
            format="reel",
            video_duration=10,
            operation_id="op_upfail",
        )
        with patch("automation.services.gemini_service.GeminiService.check_veo_operation_status", return_value=(True, b"raw")), \
             patch("automation.services.video_service.VideoService.assemble_reel", return_value=(b"master", "https://outro.png")), \
             patch("automation.services.storage_service.StorageService.upload_file", side_effect=RuntimeError("Supabase 502")):
            resp = self.client.get(f"/api/jobs/{job.job_code}/status/")

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, "failed")
        self.assertIn("Supabase 502", job.error_message)
        self.assertFalse(job.media_url)

        # Also verify empty URL cannot mark job completed
        job_empty = SocialJob.objects.create(
            job_code="JOB-EMPTYURL",
            transcript="Child custody reel",
            detected_topic="Child Custody",
            status="processing",
            format="reel",
            video_duration=10,
            operation_id="op_emptyurl",
        )
        with patch("automation.services.gemini_service.GeminiService.check_veo_operation_status", return_value=(True, b"raw")), \
             patch("automation.services.video_service.VideoService.assemble_reel", return_value=(b"master", "https://outro.png")), \
             patch("automation.services.storage_service.StorageService.upload_file", return_value=""):
            resp2 = self.client.get(f"/api/jobs/{job_empty.job_code}/status/")

        self.assertEqual(resp2.status_code, status.HTTP_200_OK)
        job_empty.refresh_from_db()
        self.assertEqual(job_empty.status, "failed")
        self.assertIn("empty URL", job_empty.error_message)

    def test_default_watermark_png_asset_specs(self):
        """Verifies default_watermark.png is 1080x1920 RGBA with transparent background and ~12% opacity."""
        import io
        from PIL import Image

        wm_bytes = VideoService.get_active_watermark_bytes('')
        img = Image.open(io.BytesIO(wm_bytes))
        self.assertEqual(img.size, (1080, 1920))
        self.assertEqual(img.mode, "RGBA")
        self.assertEqual(img.getpixel((0, 0)), (0, 0, 0, 0))
        min_a, max_a = img.getchannel("A").getextrema()
        self.assertEqual(min_a, 0)
        self.assertGreaterEqual(max_a, 25)
        self.assertLessEqual(max_a, 40)
        bbox = img.getbbox()
        self.assertIsNotNone(bbox)
        width_ratio = (bbox[2] - bbox[0]) / 1080.0
        self.assertGreaterEqual(width_ratio, 0.80)
        self.assertLessEqual(width_ratio, 0.92)

    def test_watermark_settings_endpoint_validation_replace_and_reset(self):
        """Tests GET/POST/DELETE /api/settings/watermark/ validation, replacement, and reset."""
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        # 1. GET default
        get_resp = self.client.get("/api/settings/watermark/")
        self.assertEqual(get_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(get_resp.json()["has_custom_watermark"])

        default_png_resp = self.client.get("/api/settings/watermark/?asset=default")
        self.assertEqual(default_png_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(default_png_resp["Content-Type"], "image/png")

        # 2. Reject opaque PNG (no alpha channel)
        opaque_buf = io.BytesIO()
        Image.new("RGB", (1080, 1920), (0, 0, 0)).save(opaque_buf, format="PNG")
        bad_opaque = SimpleUploadedFile("opaque.png", opaque_buf.getvalue(), content_type="image/png")
        resp_opaque = self.client.post("/api/settings/watermark/", {"image": bad_opaque}, format="multipart")
        self.assertEqual(resp_opaque.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Reject wrong aspect ratio (1:1 square)
        square_buf = io.BytesIO()
        Image.new("RGBA", (1080, 1080), (0, 0, 0, 0)).save(square_buf, format="PNG")
        bad_square = SimpleUploadedFile("square.png", square_buf.getvalue(), content_type="image/png")
        resp_sq = self.client.post("/api/settings/watermark/", {"image": bad_square}, format="multipart")
        self.assertEqual(resp_sq.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Upload valid 1080x1920 transparent PNG
        valid_bytes = VideoService.get_active_watermark_bytes('')
        upload1 = SimpleUploadedFile("custom_wm.png", valid_bytes, content_type="image/png")
        post_resp = self.client.post("/api/settings/watermark/", {"image": upload1}, format="multipart")
        self.assertEqual(post_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(post_resp.json()["has_custom_watermark"])
        self.assertIn("watermarks/advocate_watermark.png", post_resp.json()["active_watermark_url"])

        # 5. Reset to default
        del_resp = self.client.delete("/api/settings/watermark/")
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(del_resp.json()["has_custom_watermark"])

    def test_watermark_caching_and_missing_asset_handling(self):
        """Tests /tmp watermark caching on HTTP URLs and explicit failure on missing/broken storage."""
        from unittest.mock import MagicMock

        VideoService.clear_watermark_cache()
        valid_png = VideoService.get_active_watermark_bytes('')
        mock_resp = MagicMock(content=valid_png)
        mock_resp.raise_for_status.return_value = None

        test_url = "https://example.supabase.co/storage/v1/object/public/lawyer-media/watermarks/advocate_watermark.png"
        with patch("automation.services.video_service.requests.get", return_value=mock_resp) as mock_get:
            b1 = VideoService.get_active_watermark_bytes(test_url)
            b2 = VideoService.get_active_watermark_bytes(test_url)
            self.assertEqual(b1, valid_png)
            self.assertEqual(b2, valid_png)
            mock_get.assert_called_once()

        # Missing / unreachable custom watermark must raise RuntimeError (never silent fail)
        VideoService.clear_watermark_cache()
        with patch("automation.services.video_service.requests.get", side_effect=RuntimeError("404 Not Found")):
            with self.assertRaises(RuntimeError):
                VideoService.get_active_watermark_bytes("https://example.supabase.co/missing.png")

    def test_assemble_reel_png_overlay_multiple_durations_and_untouched_outro(self):
        """Tests PNG overlay across different generated durations while preserving audio and untouched 3s outro."""
        ffmpeg_bin = VideoService._find_ffmpeg()
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        from PIL import Image
        import io

        outro_card = Image.open(io.BytesIO(VideoService.get_active_outro_card_bytes())).convert("RGB")
        for ai_dur in (2.0, 5.0):
            total_dur = int(ai_dur) + 3
            ai_content = self._generate_synthetic_mp4(360, 640, ai_dur, with_audio=True)
            master_bytes, _ = VideoService.assemble_reel(ai_content, total_duration=total_dur)
            meta = VideoService.probe_video_metadata(self._write_temp_mp4(master_bytes), None, ffmpeg_bin=ffmpeg_bin)
            self.assertTrue(meta["has_audio"])
            self.assertAlmostEqual(meta["duration"], float(total_dur), delta=0.45)

            # Verify outro center region at (total_dur - 1.0s) has zero watermark overlay
            frame_outro = Image.open(io.BytesIO(self._extract_frame_bytes(master_bytes, total_dur - 1.0))).convert("RGB")
            cx, cy = frame_outro.width // 2, frame_outro.height // 2
            crop_box = (cx - 120, cy - 40, cx + 120, cy + 40)
            diff = sum(
                abs(a - b)
                for p1, p2 in zip(outro_card.crop(crop_box).getdata(), frame_outro.crop(crop_box).getdata())
                for a, b in zip(p1, p2)
            ) / (240 * 80 * 3)
            self.assertLess(diff, 4.0)

    def test_mp4_outro_upload_validation_and_replace(self):
        """Tests uploading, validating, and replacing a 3-second 9:16 MP4 outro via /api/settings/outro-card/."""
        ffmpeg_bin = VideoService._find_ffmpeg()
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        from django.core.files.uploadedfile import SimpleUploadedFile

        # Valid 3s 9:16 MP4 outro
        outro_mp4 = self._generate_synthetic_mp4(360, 640, 3.0, with_audio=True)
        upload = SimpleUploadedFile("chambers_outro.mp4", outro_mp4, content_type="video/mp4")
        resp = self.client.post("/api/settings/outro-card/", {"image": upload}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.json()["success"])
        self.assertTrue(resp.json()["active_outro_card_url"].endswith(".mp4"))
        self.assertEqual(VideoService.get_active_outro_card_bytes(), outro_mp4)

        # Reject invalid aspect ratio MP4 (16:9 landscape)
        bad_mp4 = self._generate_synthetic_mp4(640, 360, 3.0, with_audio=False)
        bad_upload = SimpleUploadedFile("landscape.mp4", bad_mp4, content_type="video/mp4")
        bad_resp = self.client.post("/api/settings/outro-card/", {"image": bad_upload}, format="multipart")
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_mp4_outro_concatenation_10s_20s_30s_watermark_free_outro_and_audio(self):
        """
        Tests 10s+3s=13s, 20s+3s=23s, and 30s+3s=33s with a 3s MP4 outro:
        - Main video receives watermark
        - Trailing 3s MP4 outro has ZERO watermark
        - Original audio and outro audio are preserved
        """
        ffmpeg_bin = VideoService._find_ffmpeg()
        if not ffmpeg_bin:
            self.skipTest("FFmpeg binary not available in test environment.")

        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        # Create a 3s 9:16 MP4 outro with distinct solid color (0x331122) + audio
        import subprocess, tempfile, os
        with tempfile.TemporaryDirectory() as tmpdir:
            outro_path = os.path.join(tmpdir, "outro3s.mp4")
            subprocess.run([
                ffmpeg_bin, "-y",
                "-f", "lavfi", "-i", "color=c=0x331122:s=360x640:d=3.0:r=30",
                "-f", "lavfi", "-i", "sine=frequency=660:duration=3.0",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
                outro_path,
            ], stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
            with open(outro_path, "rb") as f:
                outro_bytes = f.read()

        upload = SimpleUploadedFile("outro3s.mp4", outro_bytes, content_type="video/mp4")
        resp = self.client.post("/api/settings/outro-card/", {"image": upload}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        outro_url = resp.json()["active_outro_card_url"]
        pure_outro_frame = Image.open(io.BytesIO(self._extract_frame_bytes(outro_bytes, 1.5))).convert("RGB").resize((1080, 1920))

        for ai_dur in (10.0, 20.0, 30.0):
            expected_total = int(ai_dur) + 3
            main_bytes = self._generate_synthetic_mp4(360, 640, ai_dur, with_audio=True)
            master_bytes, _ = VideoService.assemble_reel(main_bytes, total_duration=expected_total, outro_bumper_url=outro_url)
            meta = VideoService.probe_video_metadata(self._write_temp_mp4(master_bytes), None, ffmpeg_bin=ffmpeg_bin)
            self.assertTrue(meta["has_audio"])
            self.assertAlmostEqual(meta["duration"], float(expected_total), delta=0.5)

            # Verify outro segment at (expected_total - 1.5s) matches pure MP4 outro (no watermark)
            outro_frame = Image.open(io.BytesIO(self._extract_frame_bytes(master_bytes, expected_total - 1.5))).convert("RGB")
            cx, cy = outro_frame.width // 2, outro_frame.height // 2
            crop_box = (cx - 150, cy - 50, cx + 150, cy + 50)
            diff = sum(
                abs(a - b)
                for p1, p2 in zip(pure_outro_frame.crop(crop_box).getdata(), outro_frame.crop(crop_box).getdata())
                for a, b in zip(p1, p2)
            ) / (300 * 100 * 3)
            self.assertLess(diff, 3.0)

    def test_history_syncs_when_no_published_jobs_and_reports_meta_errors(self):
        """
        Tests that GET /api/history/ triggers Meta sync even when DB has 0 published records,
        returns scheduled + published records with totals, and surfaces Meta import errors.
        """
        from unittest.mock import MagicMock

        # 1. Create a scheduled (pending) job and zero published jobs
        SocialJob.objects.create(
            job_code="JOB-SCHED-HIST",
            transcript="Scheduled bail post",
            detected_topic="Pre-Arrest Bail",
            status="pending",
            format="post",
            platform="facebook",
            schedule="evening",
        )

        ig_resp = MagicMock(ok=True, status_code=200)
        ig_resp.json.return_value = {
            "data": [
                {
                    "id": "ig_media_999",
                    "caption": "Child Custody Rights under Guardians Act",
                    "media_type": "IMAGE",
                    "permalink": "https://www.instagram.com/p/test999/",
                    "timestamp": "2026-12-10T10:00:00+00:00",
                    "like_count": 42,
                    "comments_count": 7,
                }
            ]
        }
        fb_resp = MagicMock(ok=False, status_code=401, text='{"error":{"message":"Expired token"}}')

        with patch("automation.services.meta_service.MetaService._get_credentials", return_value=("page_1", "tok_1", "ig_1")), \
             patch("automation.services.meta_service.MetaService._resolve_page_access_token", return_value="tok_1"), \
             patch("automation.services.meta_service.MetaService.sync_job_engagement", return_value={"insights_status": "ok", "errors": []}), \
             patch("automation.services.meta_service.requests.get", side_effect=[ig_resp, fb_resp]):
            resp = self.client.get("/api/history/")

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        data = resp.json()
        self.assertEqual(len(data["records"]), 2)
        self.assertEqual(data["totals"]["all"]["likes"], 42)
        self.assertEqual(data["totals"]["all"]["comments"], 7)
        self.assertEqual(len(data["sync_errors"]), 1)
        self.assertEqual(data["sync_errors"][0]["platform"], "facebook")

    def test_global_config_fallback_and_history_unhandled_error_json(self):
        """Tests GlobalRateLimitConfig fallback on unmigrated column and HistoryListView sanitized 500 JSON."""
        from django.db.utils import ProgrammingError

        with patch.object(GlobalRateLimitConfig.objects, "get_or_create", side_effect=ProgrammingError("column active_watermark_url does not exist")):
            cfg = GlobalRateLimitConfig.get_config()
            self.assertEqual(cfg.active_watermark_url, "")

        # Verify HistoryListView returns sanitized JSON (not HTML 500) on unexpected DB exception
        with patch("automation.views.SocialJob.objects.exclude", side_effect=RuntimeError("DB connection lost")):
            resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        data = resp.json()
        self.assertIn("RuntimeError: DB connection lost", data["error"])
        self.assertEqual(data["sync_errors"][0]["code"], 500)

    def test_individual_instagram_and_facebook_post_views_sync(self):
        """
        Tests individual post Views sync for Instagram (views/plays/impressions + saves)
        and Facebook (post_video_views + total_video_views), plus per-platform serializer metrics.
        """
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService
        from automation.serializers import HistoryRecordSerializer

        job = SocialJob.objects.create(
            job_code="JOB-VIEWS-BOTH",
            transcript="Bail jurisprudence reel",
            detected_topic="Pre-Arrest Bail",
            status="published",
            format="reel",
            platform="both",
        )
        fb_log = PublishingLog.objects.create(
            job=job, platform="facebook", meta_post_id="12345_67890", status="success", response_payload={}
        )
        ig_log = PublishingLog.objects.create(
            job=job, platform="instagram", meta_post_id="ig_98765", status="success", response_payload={}
        )

        def fake_graph_get(path, params, token, job_id="", quiet_unsupported=False):
            metric = params.get("metric", "")
            fields = params.get("fields", "")
            # Facebook Page Post node
            if path == "12345_67890":
                if "reactions" in fields:
                    return True, {"reactions": {"summary": {"total_count": 15}}}, None
                if "comments" in fields:
                    return True, {"comments": {"summary": {"total_count": 3}}}, None
                if "shares" in fields:
                    return True, {"shares": {"count": 2}}, None
            if path == "12345_67890/insights":
                if metric == "post_media_view":
                    return False, {}, {"code": 100, "message": "Unsupported"}
                if metric == "post_video_views":
                    return True, {"data": [{"values": [{"value": 240}]}]}, None
                if metric == "post_total_media_view_unique":
                    return True, {"data": [{"values": [{"value": 180}]}]}, None
            # Instagram Media node
            if path == "ig_98765":
                return True, {"like_count": 30, "comments_count": 5}, None
            if path == "ig_98765/insights":
                if metric == "views":
                    return False, {}, {"code": 100, "message": "Unsupported"}
                if metric == "plays":
                    return True, {"data": [{"values": [{"value": 510}]}]}, None
                if metric == "reach":
                    return True, {"data": [{"values": [{"value": 400}]}]}, None
                if metric == "saved":
                    return True, {"data": [{"values": [{"value": 9}]}]}, None
                return False, {}, {"code": 100, "message": "Unsupported"}
            return False, {}, None

        with patch("automation.services.meta_service.MetaService._get_credentials", return_value=("12345", "tok", "ig_1")), \
             patch("automation.services.meta_service.MetaService._resolve_page_access_token", return_value="tok"), \
             patch("automation.services.meta_service.MetaService._graph_get", side_effect=fake_graph_get):
            res = MetaService.sync_job_engagement(job)

        self.assertTrue(res["updated"])
        self.assertEqual(res["insights_status"], "ok")
        job.refresh_from_db()
        self.assertEqual(job.views, "750")  # 240 FB + 510 IG
        self.assertEqual(job.likes, 45)     # 15 FB + 30 IG

        serialized = HistoryRecordSerializer(job).data
        self.assertEqual(serialized["platformMetrics"]["facebook"]["views"], 240)
        self.assertEqual(serialized["platformMetrics"]["instagram"]["views"], 510)
        self.assertEqual(serialized["platformMetrics"]["instagram"]["plays"], 510)
        self.assertEqual(serialized["platformMetrics"]["instagram"]["saves"], 9)

class JWTAuthenticationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="rana_test",
            email="rana@chambers.pk",
            password="oldpassword123",
            first_name="Rana Shujaa",
        )

    def test_protected_endpoint_requires_jwt(self):
        resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    @override_settings(
        EMAILJS_HOST_EMAIL="host@chambers.pk",
        EMAILJS_SERVICE_ID="service_test",
        EMAILJS_TEMPLATE_ID="template_test",
        EMAILJS_PUBLIC_KEY="pub_test",
        EMAILJS_PRIVATE_KEY="priv_test",
    )
    def test_register_and_login_flow(self):
        with patch("automation.auth_views.requests.post") as mock_post:
            mock_post.return_value.status_code = 200
            mock_post.return_value.text = "OK"
            reg_resp = self.client.post(
                "/api/auth/register/",
                {
                    "username": "new_advocate",
                    "email": "new@chambers.pk",
                    "password": "securepass123",
                    "full_name": "Advocate Ali",
                },
                format="json",
            )
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        reg_data = reg_resp.json()
        self.assertTrue(reg_data["requires_otp"])
        self.assertEqual(reg_data["email"], "new@chambers.pk")

        # Login before OTP verification is blocked with 403 requires_otp
        pre_login = self.client.post(
            "/api/auth/login/",
            {"username": "new@chambers.pk", "password": "securepass123"},
            format="json",
        )
        self.assertEqual(pre_login.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(pre_login.json()["requires_otp"])

        # Verify signup OTP activates user and issues JWT
        otp_record = PasswordResetOTP.objects.filter(email="new@chambers.pk", purpose="signup", is_used=False).latest("created_at")
        verify_resp = self.client.post(
            "/api/auth/register/verify-otp/",
            {"email": "new@chambers.pk", "otp_code": otp_record.otp_code},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        verify_data = verify_resp.json()
        self.assertIn("access", verify_data)
        self.assertIn("refresh", verify_data)
        self.assertEqual(verify_data["user"]["username"], "new_advocate")

        # Login with email now works
        login_resp = self.client.post(
            "/api/auth/login/",
            {"username": "new@chambers.pk", "password": "securepass123"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_resp.json())

    def test_refresh_rotation_and_logout_blacklisting(self):
        login_resp = self.client.post(
            "/api/auth/login/",
            {"username": "rana_test", "password": "oldpassword123"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        tokens = login_resp.json()

        # Authenticated request succeeds
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        me_resp = self.client.get("/api/auth/me/")
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.json()["username"], "rana_test")

        # Refresh rotates token and blacklists old refresh token
        refresh_resp = self.client.post(
            "/api/auth/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        new_refresh = refresh_resp.json()["refresh"]

        # Reusing old refresh token must fail (blacklisted)
        reuse_resp = self.client.post(
            "/api/auth/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(reuse_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout blacklists new refresh token
        logout_resp = self.client.post(
            "/api/auth/logout/",
            {"refresh": new_refresh},
            format="json",
        )
        self.assertEqual(logout_resp.status_code, status.HTTP_200_OK)

        after_logout_refresh = self.client.post(
            "/api/auth/refresh/",
            {"refresh": new_refresh},
            format="json",
        )
        self.assertEqual(after_logout_refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_change_password_with_old_password(self):
        login_resp = self.client.post(
            "/api/auth/login/",
            {"username": "rana_test", "password": "oldpassword123"},
            format="json",
        )
        access = login_resp.json()["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        bad_resp = self.client.post(
            "/api/auth/change-password/",
            {"old_password": "wrongpassword", "new_password": "newpassword123"},
            format="json",
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        ok_resp = self.client.post(
            "/api/auth/change-password/",
            {"old_password": "oldpassword123", "new_password": "newpassword123"},
            format="json",
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)

        # New password works for login
        relogin = self.client.post(
            "/api/auth/login/",
            {"username": "rana_test", "password": "newpassword123"},
            format="json",
        )
        self.assertEqual(relogin.status_code, status.HTTP_200_OK)

    @override_settings(
        EMAILJS_HOST_EMAIL="host@chambers.pk",
        EMAILJS_SERVICE_ID="service_test",
        EMAILJS_TEMPLATE_ID="template_test",
        EMAILJS_PUBLIC_KEY="pub_test",
        EMAILJS_PRIVATE_KEY="priv_test",
    )
    def test_otp_password_reset_flow(self):
        with patch("automation.auth_views.requests.post") as mock_post:
            mock_post.return_value.status_code = 200
            mock_post.return_value.text = "OK"

            req_resp = self.client.post(
                "/api/auth/password-reset/request-otp/",
                {"email": "rana@chambers.pk"},
                format="json",
            )
            self.assertEqual(req_resp.status_code, status.HTTP_200_OK)
            self.assertTrue(req_resp.json()["sent"])
            self.assertTrue(mock_post.called)

        otp_record = PasswordResetOTP.objects.filter(user=self.user, is_used=False).latest("created_at")
        verify_resp = self.client.post(
            "/api/auth/password-reset/verify-otp/",
            {
                "email": "rana@chambers.pk",
                "otp_code": otp_record.otp_code,
                "new_password": "otpnewpassword123",
            },
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)

        relogin = self.client.post(
            "/api/auth/login/",
            {"username": "rana_test", "password": "otpnewpassword123"},
            format="json",
        )
        self.assertEqual(relogin.status_code, status.HTTP_200_OK)


class MetaViewsAndEngagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="meta_views_tester",
            email="views@chambers.pk",
            password="testpassword123",
        )
        self.client.force_authenticate(user=self.user)
        self.config = GlobalRateLimitConfig.get_config()
        self.config.meta_page_id = "111222333"
        self.config.meta_page_access_token = "EAAG_TEST_TOKEN"
        self.config.meta_instagram_account_id = "17841400999"
        self.config.save()

    @staticmethod
    def _mock_resp(ok=True, status_code=200, json_data=None):
        from unittest.mock import MagicMock
        r = MagicMock(ok=ok, status_code=status_code)
        r.content = b"{}"
        r.text = ""
        r.json.return_value = json_data if json_data is not None else {}
        return r

    def test_facebook_page_post_views_impressions_separated(self):
        """Tests FB Page Post fetches views via post_media_view and stores post_impressions separately."""
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService

        job = SocialJob.objects.create(
            job_code="JOB-FBPOST-V",
            transcript="Bail guidelines",
            detected_topic="Bail",
            status="published",
            format="post",
            platform="facebook",
        )
        fb_log = PublishingLog.objects.create(
            job=job,
            platform="facebook",
            meta_post_id="111222333_444555",
            status="success",
            response_payload={"id": "111222333_444555"},
        )

        def fake_get(url, params=None, timeout=10):
            params = params or {}
            fields = params.get("fields", "")
            metric = params.get("metric", "")
            if url.endswith("/111222333"):
                return self._mock_resp(True, 200, {"access_token": "PAGE_TOK"})
            if "reactions.summary" in fields:
                return self._mock_resp(True, 200, {"reactions": {"summary": {"total_count": 42}}})
            if "comments.summary" in fields:
                return self._mock_resp(True, 200, {"comments": {"summary": {"total_count": 7}}})
            if fields == "shares":
                return self._mock_resp(True, 200, {"shares": {"count": 5}})
            if url.endswith("/111222333_444555/insights"):
                if metric == "post_media_view":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 1250}]}]})
                if metric == "post_impressions":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 1600}]}]})
                if metric == "post_total_media_view_unique":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 980}]}]})
            return self._mock_resp(False, 400, {"error": {"code": 100, "message": "Unsupported"}})

        with patch("automation.services.meta_service.requests.get", side_effect=fake_get):
            res = MetaService.sync_job_engagement(job)

        self.assertTrue(res["updated"])
        job.refresh_from_db()
        fb_log.refresh_from_db()
        self.assertEqual(job.likes, 42)
        self.assertEqual(job.comments, 7)
        self.assertEqual(job.shares, 5)
        self.assertEqual(job.views, "1250")
        self.assertEqual(job.reach, "980")
        self.assertEqual(fb_log.response_payload["metrics"]["views"], 1250)
        self.assertEqual(fb_log.response_payload["metrics"]["impressions"], 1600)
        self.assertEqual(fb_log.response_payload["metrics_status"], "available")

    def test_facebook_video_views_fallback_and_impressions(self):
        """Tests FB Video/Reel node uses total_video_views (and fields=views fallback) without post_id errors."""
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService

        job = SocialJob.objects.create(
            job_code="JOB-FBVID-V",
            transcript="Khula reel",
            detected_topic="Khula",
            status="published",
            format="reel",
            platform="facebook",
            media_type="video",
        )
        fb_log = PublishingLog.objects.create(
            job=job,
            platform="facebook",
            meta_post_id="999888777",
            status="success",
            response_payload={"id": "999888777"},
        )

        def fake_get(url, params=None, timeout=10):
            params = params or {}
            fields = params.get("fields", "")
            metric = params.get("metric", "")
            self.assertNotIn("post_id", fields)
            if url.endswith("/111222333"):
                return self._mock_resp(True, 200, {"access_token": "PAGE_TOK"})
            if url.endswith("/999888777"):
                return self._mock_resp(True, 200, {
                    "likes": {"summary": {"total_count": 88}},
                    "comments": {"summary": {"total_count": 12}},
                    "views": 2800,
                    "permalink_url": "https://www.facebook.com/111222333/videos/999888777/",
                })
            if url.endswith("/999888777/video_insights"):
                if metric == "total_video_views":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 2950}]}]})
                if metric == "total_video_impressions":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 3400}]}]})
                if metric == "total_video_impressions_unique":
                    return self._mock_resp(True, 200, {"data": [{"values": [{"value": 2100}]}]})
            return self._mock_resp(True, 200, {})

        with patch("automation.services.meta_service.requests.get", side_effect=fake_get):
            res = MetaService.sync_job_engagement(job)

        self.assertTrue(res["updated"])
        job.refresh_from_db()
        fb_log.refresh_from_db()
        self.assertEqual(job.views, "2950")
        self.assertEqual(job.reach, "2100")
        self.assertEqual(fb_log.response_payload["metrics"]["impressions"], 3400)

    def test_instagram_views_saves_and_permission_isolation(self):
        """Tests IG keeps likes/comments when /insights returns code 10, and records permission_missing."""
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService

        job = SocialJob.objects.create(
            job_code="JOB-IG-PERM",
            transcript="IG reel",
            detected_topic="IG Topic",
            status="published",
            format="reel",
            platform="instagram",
            media_type="video",
        )
        ig_log = PublishingLog.objects.create(
            job=job,
            platform="instagram",
            meta_post_id="179000111",
            status="success",
            response_payload={"id": "179000111"},
        )

        def fake_get(url, params=None, timeout=10):
            if url.endswith("/179000111"):
                return self._mock_resp(True, 200, {"like_count": 310, "comments_count": 19})
            if url.endswith("/179000111/insights"):
                return self._mock_resp(False, 403, {"error": {"code": 10, "message": "Permission missing"}})
            return self._mock_resp(False, 400, {})

        with patch("automation.services.meta_service.requests.get", side_effect=fake_get):
            res = MetaService.sync_job_engagement(job)

        job.refresh_from_db()
        ig_log.refresh_from_db()
        self.assertEqual(job.likes, 310)
        self.assertEqual(job.comments, 19)
        self.assertEqual(res["insights_status"], "permission_missing")
        self.assertEqual(res["needs"], "instagram_manage_insights")
        self.assertEqual(ig_log.response_payload["metrics_status"], "permission_missing")

    def test_dual_platform_totals_reconciliation_no_double_counting(self):
        """Tests /api/history/ totals keep FB and IG separate and totals.all == FB + IG."""
        from automation.models import PublishingLog

        job = SocialJob.objects.create(
            job_code="JOB-BOTH-REC",
            transcript="Cross posted reel",
            detected_topic="Cross Posted",
            status="published",
            format="reel",
            platform="both",
            media_type="video",
            likes=30,
            comments=5,
            shares=4,
            views="1500",
            reach="1100",
        )
        PublishingLog.objects.create(
            job=job,
            platform="facebook",
            meta_post_id="111222333_777",
            status="success",
            response_payload={"metrics": {"views": 1000, "likes": 20, "comments": 3, "shares": 2, "reach": 700, "impressions": 1200}},
        )
        PublishingLog.objects.create(
            job=job,
            platform="instagram",
            meta_post_id="179111222",
            status="success",
            response_payload={"metrics": {"views": 500, "likes": 10, "comments": 2, "shares": 2, "reach": 400, "impressions": 600, "saves": 9}},
        )

        resp = self.client.get("/api/history/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        totals = resp.json()["totals"]
        self.assertEqual(totals["facebook"]["views"], 1000)
        self.assertEqual(totals["instagram"]["views"], 500)
        self.assertEqual(totals["all"]["views"], 1500)
        self.assertEqual(totals["facebook"]["likes"], 20)
        self.assertEqual(totals["instagram"]["likes"], 10)
        self.assertEqual(totals["all"]["likes"], 30)
        self.assertEqual(totals["all"]["saves"], 9)
        self.assertEqual(totals["all"]["reel_count"], 1)

    def test_historical_backfill_pagination_and_duplicate_prevention(self):
        """Tests sync_recent_meta_posts follows paging.next and skips deleted/existing records."""
        from automation.models import PublishingLog
        from automation.services.meta_service import MetaService

        deleted_job = SocialJob.objects.create(
            job_code="JOB-DEL-SKIP",
            transcript="Deleted IG post",
            detected_topic="Deleted",
            status="deleted",
            format="post",
            platform="instagram",
        )
        PublishingLog.objects.create(
            job=deleted_job,
            platform="instagram",
            meta_post_id="ig_deleted_1",
            status="success",
            response_payload={"id": "ig_deleted_1"},
        )

        def fake_get(url, params=None, timeout=15):
            if url.endswith("/17841400999/media"):
                return self._mock_resp(True, 200, {
                    "data": [
                        {"id": "ig_deleted_1", "caption": "Old", "media_type": "IMAGE", "timestamp": "2026-12-10T10:00:00Z", "like_count": 5, "comments_count": 1},
                        {"id": "ig_page1_1", "caption": "Page 1 IG", "media_type": "VIDEO", "media_product_type": "REELS", "timestamp": "2026-12-11T10:00:00Z", "like_count": 15, "comments_count": 2},
                    ],
                    "paging": {"next": "https://graph.facebook.com/v22.0/17841400999/media?after=PAGE2"},
                })
            if "after=PAGE2" in url:
                return self._mock_resp(True, 200, {
                    "data": [
                        {"id": "ig_page2_1", "caption": "Page 2 IG", "media_type": "IMAGE", "timestamp": "2026-12-08T10:00:00Z", "like_count": 25, "comments_count": 3},
                    ],
                })
            if url.endswith("/111222333"):
                return self._mock_resp(True, 200, {"access_token": "PAGE_TOK"})
            if url.endswith("/111222333/published_posts"):
                return self._mock_resp(True, 200, {"data": []})
            if url.endswith("/insights"):
                return self._mock_resp(True, 200, {"data": [{"values": [{"value": 450}]}]})
            return self._mock_resp(True, 200, {"like_count": 15, "comments_count": 2})

        with patch("automation.services.meta_service.requests.get", side_effect=fake_get):
            imported = MetaService.sync_recent_meta_posts(limit=10, max_pages=3)

        self.assertEqual(imported, 2)
        self.assertEqual(PublishingLog.objects.filter(meta_post_id="ig_deleted_1").count(), 1)
        deleted_job.refresh_from_db()
        self.assertEqual(deleted_job.status, "deleted")
        self.assertTrue(PublishingLog.objects.filter(meta_post_id="ig_page2_1").exists())
