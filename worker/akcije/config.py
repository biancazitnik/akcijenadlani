import os
from pathlib import Path

DATABASE_URL = os.environ.get("DATABASE_URL", "postgres://akcije:akcije@localhost:5432/akcije")
STORAGE_DIR = Path(os.environ.get("STORAGE_DIR", Path(__file__).resolve().parents[2] / "storage"))
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_BUCKET = os.environ.get("SUPABASE_BUCKET", "letaki")
AI_MODEL = os.environ.get("AI_MODEL", "claude-opus-5-5")
AI_EFFORT = os.environ.get("AI_EFFORT", "medium")
# Ponudbe z oceno zaupanja pod pragom gredo v administratorski pregled.
CONFIDENCE_THRESHOLD = float(os.environ.get("CONFIDENCE_THRESHOLD", "0.85"))
USER_AGENT = os.environ.get("CRAWLER_USER_AGENT", "AkcijeNaDlaniBot/1.0 (zajem javnih letakov; enkrat dnevno)")
PAGE_DPI = int(os.environ.get("PAGE_DPI", "150"))
