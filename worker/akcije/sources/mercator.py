"""Mercator: seznam na mercator.si/katalogi, katalog v pregledovalniku iPaper (katalogi.mercator.si).

PDF ni na voljo, zato strani zajamemo kot slike, ki jih prikaže pregledovalnik. Poddomene onlinekatalogi.mercator.si ne
uporabljamo, ker jo robots.txt v celoti prepoveduje.
"""
import re

from bs4 import BeautifulSoup

from ..dates import parse_range
from .base import FlyerCandidate, Source


class Mercator(Source):
    slug = "mercator"

    def find_flyers(self):
        prefix = self.settings.get("catalog_prefix", "redni-katalog")
        soup = BeautifulSoup(self.http.get(self.source_url).text, "html.parser")
        out, seen = [], set()
        for a in soup.select(f"a[href*='/katalogi/{prefix}']"):
            slug = a["href"].rstrip("/").rsplit("/", 1)[-1]
            title = " ".join(a.get_text(" ").split())
            if slug in seen or not title:
                continue
            seen.add(slug)
            vf, vt = parse_range(title)
            out.append(FlyerCandidate(external_id=slug, title=title, format="viewer",
                                      source_url=f"https://katalogi.mercator.si/mercator/mercator-si/redni-katalog/{slug}/",
                                      valid_from=vf, valid_to=vt))
        return out

    def fetch_pages(self, c: FlyerCandidate) -> list[bytes]:
        from playwright.sync_api import sync_playwright

        self.http.check(c.source_url)
        pages: dict[int, bytes] = {}
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(user_agent=self.http.s.headers["User-Agent"], viewport={"width": 1600, "height": 1100})
            page = ctx.new_page()

            def on_response(r):
                m = re.search(r"/Pages/(\d+)/Zoom\.jpg", r.url)
                if m and r.ok:
                    pages[int(m.group(1))] = r.body()

            page.on("response", on_response)
            page.goto(c.source_url, wait_until="networkidle", timeout=90_000)
            last = -1
            while len(pages) != last:  # listamo naprej, dokler se pojavljajo nove strani
                last = len(pages)
                page.keyboard.press("ArrowRight")
                page.wait_for_timeout(1500)
            b.close()
        return [pages[k] for k in sorted(pages)]
