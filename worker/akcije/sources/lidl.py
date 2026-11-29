"""Lidl: seznam katalogov na lidl.si, metapodatki in uradni PDF iz pregledovalnika Schwarz Leaflets (enableDownload)."""
import re
from datetime import date
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from .base import FlyerCandidate, Source

API = "https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier={id}&region_id=0&region_code=0"
SKIP = re.compile(r"igra|božič|bozic|tekstil|vrt|parkside|silvercrest", re.I)


class Lidl(Source):
    slug = "lidl"

    def find_flyers(self):
        html = self.http.get(self.source_url).text
        soup = BeautifulSoup(html, "html.parser")
        ids = []
        for a in soup.select("a[href*='/l/sl/katalog/']"):
            m = re.search(r"/katalog/([^/]+)/", a["href"])
            if m and m.group(1) not in ids and not SKIP.search(m.group(1)):
                ids.append(m.group(1))
        out = []
        for fid in ids:
            meta = self.http.s.get(API.format(id=fid), timeout=30).json().get("flyer", {})
            pdf = meta.get("hiResPdfUrl") or meta.get("pdfUrl")  # Lidlov PDF nima besedilne plasti, zato je za OCR boljša večja ločljivost
            if not meta.get("enableDownload") or not pdf:
                continue
            out.append(FlyerCandidate(
                external_id=meta.get("id", fid), title=f"{meta.get('name', 'Lidlov katalog')} {meta.get('title', '')}".strip(),
                source_url=urljoin(self.source_url, f"/l/sl/katalog/{fid}/ar/0"), format="viewer", pdf_url=pdf,
                valid_from=_d(meta.get("offerStartDate") or meta.get("startDate")), valid_to=_d(meta.get("offerEndDate") or meta.get("endDate")),
            ))
        return out


def _d(s):
    return date.fromisoformat(s[:10]) if s else None
