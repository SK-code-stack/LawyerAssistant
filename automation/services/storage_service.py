import os
import uuid
from pathlib import Path
from django.conf import settings
from supabase import create_client, Client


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

    @classmethod
    def upload_file(cls, file_bytes: bytes, file_name: str, content_type: str = 'application/octet-stream') -> str:
        """
        Uploads file to Supabase Storage bucket.
        Falls back to Django local MEDIA_ROOT if Supabase credentials are not configured.
        Returns the public URL of the uploaded asset.
        """
        bucket_name = getattr(settings, 'SUPABASE_BUCKET_NAME', 'lawyer-media')
        supabase = cls.get_supabase_client()

        # Generate unique path
        unique_name = f"{uuid.uuid4().hex[:8]}_{file_name}"

        if supabase:
            try:
                # Ensure bucket exists or upload directly
                res = supabase.storage.from_(bucket_name).upload(
                    path=unique_name,
                    file=file_bytes,
                    file_options={"content-type": content_type, "upsert": "true"}
                )
                public_url = supabase.storage.from_(bucket_name).get_public_url(unique_name)
                return public_url
            except Exception as e:
                print(f"Supabase upload failed, falling back to local storage: {e}")

        # Local fallback to MEDIA_ROOT
        media_root = Path(settings.MEDIA_ROOT)
        media_root.mkdir(parents=True, exist_ok=True)
        dest_path = media_root / unique_name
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

