import logging
import os
import uuid
from pathlib import Path
from django.conf import settings
from supabase import create_client, Client

logger = logging.getLogger(__name__)


class StorageService:
    _client = None

    @classmethod
    def get_supabase_client(cls) -> Client | None:
        if cls._client is None:
            url = getattr(settings, 'SUPABASE_URL', '')
            key = getattr(settings, 'SUPABASE_KEY', '')
            if url and key:
                try:
                    cls._client = create_client(url, key)
                except Exception as e:
                    print(f"Error initializing Supabase client: {e}")
                    return None
        return cls._client

    @staticmethod
    def _is_vercel() -> bool:
        return bool(os.getenv('VERCEL') or os.getenv('VERCEL_ENV'))

    @classmethod
    def upload_file(
        cls,
        file_bytes: bytes,
        file_name: str,
        content_type: str = 'application/octet-stream',
        preserve_path: bool = False,
    ) -> str:
        """
        Uploads file to Supabase Storage bucket.
        When `preserve_path=True`, writes to `file_name` directly (upsert) so reusable
        assets such as the advocate watermark do not create duplicate objects.
        Falls back to Django local MEDIA_ROOT in local development when Supabase is
        unconfigured or unavailable; on Vercel, raises RuntimeError instead of writing
        to the read-only deployment filesystem.
        """
        bucket_name = getattr(settings, 'SUPABASE_BUCKET_NAME', 'lawyer-media')
        supabase = cls.get_supabase_client()
        unique_name = file_name if preserve_path else f"{uuid.uuid4().hex[:8]}_{file_name}"
        on_vercel = cls._is_vercel()

        if supabase:
            logger.info("Supabase upload started: object=%s bucket=%s bytes=%d", unique_name, bucket_name, len(file_bytes))
            try:
                file_options = {"content-type": content_type, "upsert": "true"}
                if preserve_path:
                    file_options["cacheControl"] = "0"
                supabase.storage.from_(bucket_name).upload(
                    path=unique_name,
                    file=file_bytes,
                    file_options=file_options
                )
                public_url = supabase.storage.from_(bucket_name).get_public_url(unique_name)
                if not public_url:
                    raise RuntimeError("Supabase returned an empty public URL.")
                logger.info("Supabase upload completed: object=%s", unique_name)
                return public_url
            except Exception as e:
                logger.error("Supabase upload failed for %s: %s", unique_name, e)
                if on_vercel:
                    raise RuntimeError(f"Supabase upload failed: {e}") from e
        elif on_vercel:
            raise RuntimeError("Supabase Storage is not configured in Vercel environment.")

        # Local fallback to MEDIA_ROOT (local development only)
        media_root = Path(settings.MEDIA_ROOT)
        dest_path = media_root / unique_name
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        with open(dest_path, 'wb') as f:
            f.write(file_bytes)

        return f"/media/{unique_name}"

    @classmethod
    def delete_file(cls, file_url: str | None) -> bool:
        """
        Deletes a file from Supabase Storage (or local MEDIA_ROOT if /media/...).
        Returns True if deleted (or already absent), False on error.
        """
        if not file_url:
            return False

        bucket_name = getattr(settings, 'SUPABASE_BUCKET_NAME', 'lawyer-media')
        media_prefix = getattr(settings, 'MEDIA_URL', '/media/') or '/media/'

        # Local MEDIA_ROOT file
        if file_url.startswith(media_prefix):
            rel_path = file_url[len(media_prefix):].lstrip('/')
            target = Path(settings.MEDIA_ROOT) / rel_path
            try:
                if target.is_file():
                    target.unlink()
                return True
            except Exception as e:
                print(f"Local media delete failed for {target}: {e}")
                return False

        # Supabase public URL: .../storage/v1/object/public/<bucket>/<object_path>
        supabase = cls.get_supabase_client()
        if supabase:
            try:
                marker = f"/object/public/{bucket_name}/"
                if marker in file_url:
                    object_path = file_url.split(marker, 1)[1].split('?', 1)[0]
                else:
                    object_path = file_url.rsplit('/', 1)[-1].split('?', 1)[0]
                if object_path:
                    supabase.storage.from_(bucket_name).remove([object_path])
                return True
            except Exception as e:
                print(f"Supabase delete failed for {file_url}: {e}")
                return False

        return False

