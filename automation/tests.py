from unittest.mock import patch
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework import status
from automation.models import GlobalRateLimitConfig, SocialJob
from automation.services.video_service import VideoService
from automation.services.quota_service import QuotaService


class AutomationIntegrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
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
        records = resp.json()
        self.assertGreaterEqual(len(records), 1)
        first = records[0]
        self.assertIn("title", first)
        self.assertIn("engagement", first)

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
        matching = [r for r in hist_resp.json() if r["id"] == "JOB-OLD3D"]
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
        rec = next(r for r in hist_resp.json() if r["id"] == "JOB-BACKFILL1")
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
        ids = [r["id"] for r in resp.json()]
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
        ids = [r["id"] for r in resp.json()]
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
        rec = next(r for r in hist_resp.json() if r["id"] == data["id"])
        self.assertEqual(rec["status"], "Pending")
        self.assertTrue(bool(rec["scheduledFor"]))
        self.assertTrue(bool(rec["caption"]))

    def test_approve_invalid_state_choices_and_concurrency_guard(self):
        """Tests that ApproveJobView validates job state, choices, and active generation lock."""
        completed_job = SocialJob.objects.create(
            job_code="JOB-COMP1",
            transcript="Done",
            detected_topic="Done Topic",
            status="completed",
            format="post",
        )
        resp = self.client.post(f"/api/jobs/{completed_job.job_code}/approve/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_409_CONFLICT)

        draft_job = SocialJob.objects.create(
            job_code="JOB-DRAFT1",
            transcript="Draft",
            detected_topic="Draft Topic",
            status="draft",
            format="post",
        )
        bad_plat = self.client.post(
            f"/api/jobs/{draft_job.job_code}/approve/",
            {"platform": "tiktok"},
            format="json",
        )
        self.assertEqual(bad_plat.status_code, status.HTTP_400_BAD_REQUEST)

        # Active processing job blocks approving another draft
        SocialJob.objects.create(
            job_code="JOB-BUSY1",
            transcript="Busy",
            detected_topic="Busy Topic",
            status="processing",
            format="reel",
        )
        blocked = self.client.post(f"/api/jobs/{draft_job.job_code}/approve/", {}, format="json")
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(blocked.json()["code"], "GENERATION_IN_PROGRESS")

    def test_publish_rejects_duplicate_and_non_completed_jobs(self):
        """Tests that PublishJobView prevents duplicate publishing and non-completed publishing."""
        draft_job = SocialJob.objects.create(
            job_code="JOB-PUB-DRAFT",
            transcript="Draft",
            detected_topic="Draft",
            status="draft",
            format="post",
        )
        resp_draft = self.client.post(f"/api/jobs/{draft_job.job_code}/publish/", {}, format="json")
        self.assertEqual(resp_draft.status_code, status.HTTP_400_BAD_REQUEST)

        pub_job = SocialJob.objects.create(
            job_code="JOB-PUB-DONE",
            transcript="Published",
            detected_topic="Published",
            status="published",
            format="post",
        )
        resp_dup = self.client.post(f"/api/jobs/{pub_job.job_code}/publish/", {}, format="json")
        self.assertEqual(resp_dup.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(resp_dup.json()["code"], "ALREADY_PUBLISHED")

    def test_quota_counts_yesterday_draft_approved_today_not_old_published_sync(self):
        """Tests that drafts from yesterday approved today count toward quota, while old published syncs do not."""
        from datetime import timedelta
        from django.utils import timezone

        yesterday = timezone.now() - timedelta(days=1)

        # Old published post updated today (e.g. engagement sync) should NOT consume today's quota
        old_pub = SocialJob.objects.create(
            job_code="JOB-OLD-PUB",
            transcript="Old",
            detected_topic="Old",
            status="published",
            format="reel",
            published_at=yesterday,
        )
        SocialJob.objects.filter(pk=old_pub.pk).update(created_at=yesterday)
        allowed, _, usage = QuotaService.check_daily_limits(requested_format="reel")
        self.assertTrue(allowed)
        self.assertEqual(usage["videos_used_today"], 0)

        # Yesterday's draft approved today (updated_at=now, status='processing') SHOULD consume today's quota
        yest_draft = SocialJob.objects.create(
            job_code="JOB-YEST-DRAFT",
            transcript="Yesterday draft",
            detected_topic="Yesterday draft",
            status="processing",
            format="reel",
        )
        SocialJob.objects.filter(pk=yest_draft.pk).update(created_at=yesterday)
        allowed_after, _, usage_after = QuotaService.check_daily_limits(requested_format="reel")
        self.assertFalse(allowed_after)
        self.assertEqual(usage_after["videos_used_today"], 1)

    def test_outro_card_rejects_corrupt_and_unsupported_formats(self):
        """Tests that OutroCardSettingsView rejects corrupt bytes and non-PNG/JPEG/WEBP images."""
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        bad_upload = SimpleUploadedFile("bad.png", b"not-an-image", content_type="image/png")
        resp_bad = self.client.post("/api/settings/outro-card/", {"image": bad_upload}, format="multipart")
        self.assertEqual(resp_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid GIF disguised with image/png content_type must be rejected
        gif_buf = io.BytesIO()
        Image.new("RGB", (10, 10), color=(0, 0, 0)).save(gif_buf, format="GIF")
        gif_upload = SimpleUploadedFile("fake.png", gif_buf.getvalue(), content_type="image/png")
        resp_gif = self.client.post("/api/settings/outro-card/", {"image": gif_upload}, format="multipart")
        self.assertEqual(resp_gif.status_code, status.HTTP_400_BAD_REQUEST)

    def test_schedule_pending_rejects_past_date_and_invalid_platform(self):
        """Tests that SchedulePendingJobView rejects past dates and invalid platforms."""
        from datetime import timedelta
        from django.utils import timezone

        past_dt = (timezone.now() - timedelta(hours=1)).replace(microsecond=0).isoformat()
        resp_past = self.client.post(
            "/api/jobs/schedule-pending/",
            {"command": "Khula reel", "scheduled_for": past_dt},
            format="json",
        )
        self.assertEqual(resp_past.status_code, status.HTTP_400_BAD_REQUEST)

        future_dt = (timezone.now() + timedelta(days=1)).replace(microsecond=0).isoformat()
        resp_bad_plat = self.client.post(
            "/api/jobs/schedule-pending/",
            {"command": "Khula reel", "scheduled_for": future_dt, "platform": "youtube"},
            format="json",
        )
        self.assertEqual(resp_bad_plat.status_code, status.HTTP_400_BAD_REQUEST)
