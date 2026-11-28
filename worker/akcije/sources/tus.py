"""Tuš: seznam »Katalogi in revije« s povezavami »Odpri PDF«; veljavnost je v imenu datoteke."""
import re

from bs4 import BeautifulSoup

from ..dates import parse_range
from .base import FlyerCandidate, Source


class Tus(Source):
    slug = "tus"

    def find_flyers(self):
        match = re.compile(self.settings.get("catalog_match", "akcija"), re.I)
        soup = BeautifulSoup(self.http.get(self.source_url).text, "html.parser")
        out = []
        for a in soup.select("a[href$='.pdf']"):
            url = a["href"]
            name = url.rsplit("/", 1)[-1]
            if not match.search(name) or "odprodaja" in name.lower():
                continue
            vf, vt = parse_range(name)
            if not vf:
                continue
            out.append(FlyerCandidate(external_id=name, title="Akcijski katalog " + (re.search(r"_A(\d+)_(\d+)", name).group(0)[1:] if re.search(r"_A(\d+)_(\d+)", name) else ""),
                                      source_url=self.source_url, format="pdf", pdf_url=url, valid_from=vf, valid_to=vt))
        return out
