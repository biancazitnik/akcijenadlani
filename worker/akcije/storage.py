"""Shranjevanje originalov, strani in izrezov: v bazi (tabela files), lokalno ali v Supabase Storage."""
import io
import mimetypes

import requests

from . import config


def _db():
    from .db import connect
    return connect()


def _shrink(data: bytes, max_side: int = 1400, limit: int = 250_000) -> bytes:
    """Slike strani v bazi hranimo manjše (okoli 200 kB), da ostanemo v brezplačni kvoti baze (500 MB)."""
    if len(data) <= limit:
        return data
    from PIL import Image
    img = Image.open(io.BytesIO(data)).convert("RGB")
    img.thumbnail((max_side, max_side))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=75, optimize=True)
    return buf.getvalue() if buf.tell() < len(data) else data


def save(path: str, data: bytes) -> str | None:
    """Shrani datoteko pod relativno potjo in vrne to pot (shranjeno v bazi)."""
    if config.STORAGE == "db":
        if path.endswith(".pdf"):
            return None  # izvirnikov v bazi ne hranimo
        if path.endswith((".jpg", ".jpeg")):
            data = _shrink(data)
        with _db() as c:
            c.execute("""insert into files (path, data, content_type) values (%s, %s, %s)
                         on conflict (path) do update set data = excluded.data""", (path, data, mimetypes.guess_type(path)[0]))
        return path
    if config.STORAGE == "supabase":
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
    if config.STORAGE == "db":
        with _db() as c:
            row = c.execute("select data from files where path=%s", (path,)).fetchone()
        if not row:
            raise FileNotFoundError(path)
        return bytes(row["data"])
    if config.STORAGE == "supabase":
        r = requests.get(
            f"{config.SUPABASE_URL}/storage/v1/object/{config.SUPABASE_BUCKET}/{path}",
            headers={"authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}"}, timeout=120,
        )
        r.raise_for_status()
        return r.content
    return (config.STORAGE_DIR / path).read_bytes()


def delete(paths: list[str]) -> None:
    """Izbriše datoteke (za čiščenje starih letakov, da ostanemo v brezplačni kvoti shrambe)."""
    paths = [p for p in paths if p]
    if not paths:
        return
    if config.STORAGE == "db":
        with _db() as c:
            c.execute("delete from files where path = any(%s)", (paths,))
        return
    if config.STORAGE == "supabase":
        for i in range(0, len(paths), 100):
            requests.delete(f"{config.SUPABASE_URL}/storage/v1/object/{config.SUPABASE_BUCKET}",
                            json={"prefixes": paths[i:i + 100]},
                            headers={"authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}"}, timeout=120).raise_for_status()
        return
    for p in paths:
        (config.STORAGE_DIR / p).unlink(missing_ok=True)
