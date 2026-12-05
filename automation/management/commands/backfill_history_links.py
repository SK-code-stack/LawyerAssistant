from django.core.management.base import BaseCommand
from automation.services.meta_service import MetaService


class Command(BaseCommand):
    help = "Backfills exact Facebook & Instagram reel/post URLs onto older published history records."

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=50, help='Maximum recent publish logs to inspect')

    def handle(self, *args, **options):
        updated = MetaService.backfill_published_urls(limit=options['limit'])
        self.stdout.write(self.style.SUCCESS(f"Updated {updated} history record(s) with exact Meta reel/post URLs."))
