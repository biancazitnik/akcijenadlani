"""Jager: seznam na trgovinejager.com/katalogi, »Katalog živila« z lastnim pregledovalnikom in povezavo ?download (PDF)."""
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from ..dates import parse_range
from .base import FlyerCandidate, Source


class Jager(Source):
    slug = "jager"

    def find_flyers(self):
        slug = self.settings.get("catalog_slug", "jager-katalog-zivila")
        soup = BeautifulSoup(self.http.get(self.source_url).text, "html.parser")
        title = next((" ".join(a.get_text(" ").split()) for a in soup.select(f"a[href$='/{slug}/']") if a.get_text(strip=True)), slug)
        viewer = self.http.get(f"https://www.trgovinejager.com/{slug}/")
        vs = BeautifulSoup(viewer.text, "html.parser")
        dl = next((a["href"] for a in vs.select("a[href*='?download']")), None)
        if not dl:
            return []
        dl = urljoin(viewer.url, dl)  # povezava je relativna (npr. »?download«), pregledovalnik pa preusmeri na /1-xxxx/
        vf, vt = parse_range(title)
        return [FlyerCandidate(external_id=f"{slug}-{vf}", title=title, source_url=viewer.url, format="viewer", pdf_url=dl, valid_from=vf, valid_to=vt)]
