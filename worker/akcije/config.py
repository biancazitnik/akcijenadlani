import os
from pathlib import Path

DATABASE_URL = os.environ.get("DATABASE_URL", "postgres://akcije:akcije@localhost:5432/akcije")
STORAGE_DIR = Path(os.environ.get("STORAGE_DIR", Path(__file__).resolve().parents[2] / "storage"))
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_BUCKET = os.environ.get("SUPABASE_BUCKET", "letaki")
# Način branja letakov: "pravila" (privzeto, brez AI) ali "claude" (zahteva ANTHROPIC_API_KEY).
EXTRACTOR = os.environ.get("EXTRACTOR", "pravila")
AI_MODEL = os.environ.get("AI_MODEL", "claude-opus-5-5")
AI_EFFORT = os.environ.get("AI_EFFORT", "medium")
# Ponudbe z oceno zaupanja pod pragom gredo v administratorski pregled.
CONFIDENCE_THRESHOLD = float(os.environ.get("CONFIDENCE_THRESHOLD", "0.85"))
USER_AGENT = os.environ.get("CRAWLER_USER_AGENT", "AkcijeNaDlaniBot/1.0 (zajem javnih letakov; enkrat dnevno)")
PAGE_DPI = int(os.environ.get("PAGE_DPI", "150"))
OCR_DPI = int(os.environ.get("OCR_DPI", "300"))  # ločljivost za OCR strani brez besedilne plasti
# Po koliko dneh po izteku letaka izbrišemo original PDF in slike strani (izrezi izdelkov, podatki in povezava
# na izvirni letak ostanejo). Tako ostanemo v brezplačni kvoti shrambe (Supabase Free: 1 GB).
KEEP_PAGES_DAYS = int(os.environ.get("KEEP_PAGES_DAYS", "14"))
# Kje so slike: "local" (mapa STORAGE_DIR), "supabase" ali "db" (tabela files; za brezplačno postavitev na Cloudflare)
STORAGE = os.environ.get("STORAGE", "supabase" if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY else "local")
