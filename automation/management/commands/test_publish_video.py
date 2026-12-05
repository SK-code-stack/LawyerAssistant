import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.conf import settings

from automation.models import SocialJob
from automation.services.gemini_service import GeminiService
from automation.services.storage_service import StorageService
from automation.services.meta_service import MetaService


class Command(BaseCommand):
    help = "Tests the social publishing automation by taking a video from the project root and posting it to Facebook & Instagram."

    def add_arguments(self, parser):
        parser.add_argument(
            "--file",
            type=str,
            default=None,
            help="Path to the MP4 file (defaults to the first .mp4 found in the workspace root folder).",
        )
        parser.add_argument(
            "--platform",
            type=str,
            choices=["both", "facebook", "instagram"],
            default="both",
            help="Target platform(s) to publish to (default: both).",
        )
        parser.add_argument(
            "--topic",
            type=str,
            default="Legal Awareness & Citizens' Statutory Rights",
            help="Legal topic used for caption generation.",
        )

    def handle(self, *args, **options):
        project_root = Path(settings.BASE_DIR).parent
        if options["file"]:
            video_path = Path(options["file"]).expanduser().resolve()
        else:
            mp4_files = sorted(project_root.glob("*.mp4"))
            if not mp4_files:
                raise CommandError(f"No .mp4 file found in project root: {project_root}")
            video_path = mp4_files[0]

        if not video_path.is_file():
            raise CommandError(f"Video file does not exist: {video_path}")

        self.stdout.write(f"Using video file: {video_path} ({video_path.stat().st_size} bytes)")
        video_bytes = video_path.read_bytes()

        # Step 1: Upload through StorageService (Supabase or local /media/ fallback)
        media_url = StorageService.upload_file(
            video_bytes,
            video_path.name.replace(" ", "_"),
            content_type="video/mp4",
        )
        self.stdout.write(f"StorageService media_url: {media_url}")

        # Step 2: Generate caption & hashtags (Gemini or local Bar Council fallback)
        topic = options["topic"]
        legal_data = GeminiService.generate_legal_content(
            topic=topic,
            statute="Constitution of Pakistan & Family Courts Act 1964",
            format_choice="reel",
        )

        # Step 3: Create SocialJob record
        job = SocialJob.objects.create(
            transcript=f"Root video test publish: {video_path.name}",
            detected_topic=topic,
            avatar_reply="Test publishing root video to Facebook and Instagram.",
            platform=options["platform"],
            format="reel",
            schedule="now",
            status="completed",
            progress=100,
            active_agent="publisher",
            status_message="Ready for Meta test publish.",
            caption=legal_data.get("caption", ""),
            hashtags=legal_data.get("hashtags", []),
            statute_reference=legal_data.get("statute_reference", ""),
            media_type="video",
            media_url=media_url,
        )
        self.stdout.write(f"Created SocialJob: {job.job_code} (id={job.id})")

        # Step 4: Publish to Facebook & Instagram
        result = MetaService.publish_job(job)
        job.refresh_from_db()

        summary = {
            "job_code": job.job_code,
            "job_status": job.status,
            "post_url": job.post_url,
            "error_message": job.error_message,
            "result": result,
        }
        self.stdout.write(json.dumps(summary, indent=2, default=str))

        if not result.get("success"):
            raise CommandError("One or more platforms failed to publish. See output above.")
