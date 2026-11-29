"""Hofer: seznam na hofer.si, letaki v pregledovalniku Publitas (letaki.hofer.si) z gumbom »Prenesi PDF«."""
import re

from bs4 import BeautifulSoup

from ..dates import parse_range
from .base import FlyerCandidate, Source


class Hofer(Source):
    slug = "hofer"

    def find_flyers(self):
        soup = BeautifulSoup(self.http.get(self.source_url).text, "html.parser")
        out, seen = [], set()
        for a in soup.select("a[href*='letaki.hofer.si/letak_']"):
            url = a["href"].split("/page/")[0].rstrip("/")
            if url in seen:
                continue
            seen.add(url)
            viewer = self.http.get(url).text
            vs = BeautifulSoup(viewer, "html.parser")
            title = (vs.title.get_text() if vs.title else url).split(" - Stran")[0]
            pdf = _pdf_url(viewer, vs)
            vf, vt = parse_range(title + " " + url)
            out.append(FlyerCandidate(external_id=url.rsplit("/", 1)[-1], title=title.replace("HOFER | ", ""), source_url=url,
                                      format="viewer", pdf_url=pdf, valid_from=vf, valid_to=vt))
        return [c for c in out if c.pdf_url]


def _pdf_url(viewer: str, vs: BeautifulSoup) -> str | None:
    """Uradni PDF iz pregledovalnika Publitas: nastavitev downloadPdfUrl ali povezava na /pdfs/ (letaki.hofer.si ali view.publitas.com)."""
    m = re.search(r'"downloadPdfUrl"\s*:\s*"([^"]+)"', viewer)
    if m:
        return m.group(1).replace("\\u0026", "&").replace("\\/", "/")
    a = next((x["href"] for x in vs.select("a[href*='/pdfs/']") if x["href"].startswith("http")), None)
    if a:
        return a
    m = re.search(r'https?://(?:letaki\.hofer\.si|view\.publitas\.com)/[^"\'\s]+?/pdfs/[^"\'\s]+?\.pdf[^"\'\s]*', viewer)
    return m.group(0) if m else None
