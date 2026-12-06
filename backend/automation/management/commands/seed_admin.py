import os
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from automation.models import GlobalRateLimitConfig, SocialJob


class Command(BaseCommand):
    help = "Seeds default superuser, GlobalRateLimitConfig, and initial advocate records"

    def handle(self, *args, **options):
        User = get_user_model()
        username = os.getenv('ADMIN_USERNAME', 'admin')
        password = os.getenv('ADMIN_PASSWORD', 'admin1234')
        email = os.getenv('ADMIN_EMAIL', 'advocate@chambers.pk')

        if not User.objects.filter(username=username).exists():
            User.objects.create_superuser(username=username, email=email, password=password)
            self.stdout.write(self.style.SUCCESS(f"Superuser '{username}' created successfully! (password: {password})"))
        else:
            self.stdout.write(self.style.NOTICE(f"Superuser '{username}' already exists."))

        # Initialize rate limit config singleton
        config = GlobalRateLimitConfig.get_config()
        self.stdout.write(self.style.SUCCESS(
            f"GlobalRateLimitConfig active: Video limit={config.daily_video_limit}/day, Post limit={config.daily_post_limit}/day"
        ))

