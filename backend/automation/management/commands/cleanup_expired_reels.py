from django.core.management.base import BaseCommand
from automation.services.meta_service import MetaService


class Command(BaseCommand):
    help = "Syncs engagement and deletes published reel videos from Supabase after 3 days while preserving history."

    def add_arguments(self, parser):
        parser.add_argument('--days', type=int, default=3, help='Retention days before deleting video (default: 3)')

    def handle(self, *args, **options):
        days = options['days']
        cleaned = MetaService.cleanup_expired_published_reels(retention_days=days)
        self.stdout.write(self.style.SUCCESS(f"Cleaned up {cleaned} expired reel video(s) older than {days} days."))
