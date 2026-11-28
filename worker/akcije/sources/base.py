from dataclasses import dataclass, field
from datetime import date

from ..http import PoliteSession


@dataclass
class FlyerCandidate:
    """En digitalni letak, kot ga najde modul trgovca."""
    external_id: str
    title: str
    source_url: str                     # stran letaka (za sledljivost)
    format: str                         # pdf | viewer | images | dynamic
    pdf_url: str | None = None          # uradni PDF za prenos
    page_image_urls: list[str] = field(default_factory=list)  # če PDF ni na voljo
    valid_from: date | None = None
    valid_to: date | None = None
    store_scope: str | None = None


class Source:
    slug: str = ""

    def __init__(self, http: PoliteSession, settings: dict, source_url: str):
        self.http = http
        self.settings = settings or {}
        self.source_url = source_url

    def find_flyers(self) -> list[FlyerCandidate]:
        raise NotImplementedError

    def fetch_pages(self, c: FlyerCandidate) -> list[bytes]:
        """Za vire brez PDF-ja: prenese slike strani."""
        return [self.http.get(u).content for u in c.page_image_urls]
