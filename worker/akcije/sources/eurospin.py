"""Eurospin: pregledovalnik SMT na eurospin.si z izbiro prodajnega mesta (parameter code).

Notranji API pregledovalnika zahteva avtorizacijo, zato ga ne kličemo. Uporabimo stran pregledovalnika v brskalniku
(Playwright), ki prikaže naslov letaka in povezavo za prenos PDF, ki je javna.
"""
from ..dates import parse_range
from .base import FlyerCandidate, Source

VIEWER = "https://www.eurospin.si/smt-digitalflyer/store?code={code}&SHOPPING_LIST_VISIBLE=false&CLOSE_BUTTON_VISIBLE=false&PRE_OPEN_PANEL_STORE_SELECTOR=false"


class Eurospin(Source):
    slug = "eurospin"

    def find_flyers(self):
        from playwright.sync_api import sync_playwright

        code = self.settings.get("store_id") or "000002"
        url = VIEWER.format(code=code)
        self.http.check(url)
        pdfs: list[str] = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            page = b.new_page(user_agent=self.http.s.headers["User-Agent"])
            page.on("request", lambda r: pdfs.append(r.url) if r.url.lower().endswith(".pdf") else None)
            page.goto(url, wait_until="networkidle", timeout=90_000)
            page.wait_for_timeout(3000)
            text = page.inner_text("body")
            final_url = page.url
            b.close()
        if not pdfs:
            return []
        vf, vt = parse_range(text)
        title = next((line.strip() for line in text.splitlines() if " od " in line and len(line) < 120), "Eurospin letak")
        return [FlyerCandidate(external_id=final_url.rsplit("/", 1)[-1], title=title, source_url=final_url, format="dynamic",
                               pdf_url=pdfs[0], valid_from=vf, valid_to=vt, store_scope=f"prodajno mesto {code}")]
