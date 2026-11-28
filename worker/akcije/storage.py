"""Shranjevanje originalov, strani in izrezov: lokalno ali v Supabase Storage."""
import mimetypes

import requests

from . import config


def save(path: str, data: bytes) -> str:
    """Shrani datoteko pod relativno potjo in vrne to pot (shranjeno v bazi)."""
    if config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY:
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        r = requests.post(
            f"{config.SUPABASE_URL}/storage/v1/object/{config.SUPABASE_BUCKET}/{path}",
            data=data,
            headers={"authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}", "content-type": ctype, "x-upsert": "true"},
            timeout=120,
        )
        r.raise_for_status()
        return path
    full = config.STORAGE_DIR / path
    full.parent.mkdir(parents=True, exist_ok=True)
    full.write_bytes(data)
    return path


def load(path: str) -> bytes:
    if config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY:
        r = requests.get(
            f"{config.SUPABASE_URL}/storage/v1/object/{config.SUPABASE_BUCKET}/{path}",
            headers={"authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}"}, timeout=120,
        )
        r.raise_for_status()
        return r.content
    return (config.STORAGE_DIR / path).read_bytes()
