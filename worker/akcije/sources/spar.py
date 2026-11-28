"""Spar: kartice na spar.si/letak z veljavnostjo in uradno povezavo »Prenesi datoteko PDF« (letak.spar.si/<slug>/getPdf.ashx).

robots.txt: Crawl-delay 10 s in Visit-time 04:00–08:45 UTC; oboje upošteva PoliteSession.
"""
import re

from bs4 import BeautifulSoup

from ..dates import parse_range
from .base import FlyerCandidate, Source

KEEP = re.compile(r"^katalog-\d{4}$|^katalog-interspar-\d+$")  # tedenski in INTERSPAR katalog


class Spar(Source):
    slug = "spar"

    def find_flyers(self):
        soup = BeautifulSoup(self.http.get(self.source_url).text, "html.parser")
        found: dict[str, dict] = {}
        for a in soup.select("a[href*='/letak/']"):
            m = re.search(r"/letak/([a-z0-9-]+)$", a["href"].rstrip("/"))
            if not m:
                continue
            slug = m.group(1)
            if not re.match(self.settings.get("include", KEEP.pattern), slug):
                continue
            text = " ".join(a.get_text(" ").split())
            d = found.setdefault(slug, {"title": None, "range": (None, None)})
            if "Veljavnost" in text:
                d["range"] = parse_range(text)
                d["title"] = text.split("Veljavnost")[0].strip()
            d["title"] = d["title"] or text or slug
        return [FlyerCandidate(external_id=slug, title=v["title"], source_url=f"https://www.spar.si/letak/{slug}", format="pdf",
                               pdf_url=f"https://letak.spar.si/{slug}/getPdf.ashx", valid_from=v["range"][0], valid_to=v["range"][1])
                for slug, v in found.items()]
