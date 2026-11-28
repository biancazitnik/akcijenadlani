"""Vljuden HTTP odjemalec: upošteva robots.txt, Crawl-delay in Visit-time ter se predstavi z lastnim User-Agentom.

Ne obhaja prijav, žetonov ali zaščite pred roboti. Če vir zahteva kaj od tega, se zajem konča z napako,
ki jo administrator vidi v pregledu.
"""
import re
import time
from datetime import datetime, timezone
from urllib import robotparser
from urllib.parse import urlparse

import requests

from . import config


class NotAllowed(Exception):
    pass


class PoliteSession:
    def __init__(self):
        self.s = requests.Session()
        self.s.headers["User-Agent"] = config.USER_AGENT
        self.s.headers["Accept-Language"] = "sl-SI,sl;q=0.9"
        self._robots: dict[str, tuple[robotparser.RobotFileParser, str]] = {}
        self._last: dict[str, float] = {}

    def _robots_for(self, url: str):
        host = urlparse(url).netloc
        if host not in self._robots:
            rp = robotparser.RobotFileParser()
            raw = ""
            try:
                r = self.s.get(f"https://{host}/robots.txt", timeout=20)
                raw = r.text if r.ok and "html" not in r.headers.get("content-type", "") else ""
            except requests.RequestException:
                pass
            rp.parse(raw.splitlines())
            self._robots[host] = (rp, raw)
        return self._robots[host]

    def check(self, url: str):
        rp, raw = self._robots_for(url)
        if not rp.can_fetch(config.USER_AGENT, url):
            raise NotAllowed(f"robots.txt ne dovoljuje dostopa: {url}")
        m = re.search(r"Visit-time:\s*(\d{4})-(\d{4})", raw)
        if m:
            now = datetime.now(timezone.utc).strftime("%H%M")
            if not (m.group(1) <= now <= m.group(2)):
                raise NotAllowed(f"robots.txt dovoljuje obisk le med {m.group(1)} in {m.group(2)} UTC")
        delay = rp.crawl_delay(config.USER_AGENT) or 1.0
        host = urlparse(url).netloc
        wait = self._last.get(host, 0) + float(delay) - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        self._last[host] = time.monotonic()

    def get(self, url: str, **kw) -> requests.Response:
        self.check(url)
        r = self.s.get(url, timeout=kw.pop("timeout", 60), **kw)
        r.raise_for_status()
        return r
