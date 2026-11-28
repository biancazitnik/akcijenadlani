"""Integracijski preizkus poteka na testnem PDF-ju (ustvarjenem v testu) z nadomestnim AI odgovorom.

Potrebuje PostgreSQL z izvedenimi migracijami (DATABASE_URL). Brez baze se preskoči.
Ne kliče spletnih strani trgovcev in ne kliče AI.
"""
import os
from datetime import date, timedelta

import fitz
import pytest

from akcije import extract, pipeline
from akcije.db import connect
from akcije.http import PoliteSession
from akcije.sources.base import FlyerCandidate, Source

pytestmark = pytest.mark.skipif(not os.environ.get("TEST_DATABASE"), reason="nastavite TEST_DATABASE=1 in DATABASE_URL")

TODAY = date.today()


def make_pdf(items):
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    for i, (name, price, _) in enumerate(items):
        x, y = 40 + (i % 2) * 270, 60 + (i // 2) * 250
        page.draw_rect(fitz.Rect(x, y, x + 250, y + 230), color=(0.06, 0.3, 0.2), fill=(0.95, 0.97, 0.95))
        page.draw_rect(fitz.Rect(x + 20, y + 20, x + 230, y + 140), fill=(0.85, 0.6, 0.4))
        page.insert_text((x + 20, y + 170), name, fontsize=14)
        page.insert_text((x + 20, y + 205), f"{price:.2f} EUR".replace(".", ","), fontsize=22)
    return doc.tobytes()


def fake_ai(items):
    def _extract(jpg, ocr_text, retailer, valid, **kw):
        out = []
        for i, (name, price, extra) in enumerate(items):
            x, y = (40 + (i % 2) * 270) / 595, (60 + (i // 2) * 250) / 842
            out.append({
                "name": name, "brand": extra.get("brand"), "generic_name": extra["generic"], "category": extra["cat"],
                "quantity": extra["q"], "unit": extra["u"], "pack_count": extra.get("pack", 1), "promo_price": price,
                "regular_price": extra.get("reg"), "regular_price_explicit": bool(extra.get("reg")), "published_discount_pct": None,
                "multi_buy_pay": extra.get("pay"), "multi_buy_get": extra.get("get"), "loyalty_card": False, "weekend_only": False,
                "limited_qty": None, "conditions_text": None, "valid_from": None, "valid_to": None, "ean": extra.get("ean"),
                "offer_box": {"x": x, "y": y, "w": 250 / 595, "h": 230 / 842},
                "image_box": {"x": x + 20 / 595, "y": y + 20 / 842, "w": 210 / 595, "h": 120 / 842},
                "confidence": extra.get("conf", 0.95), "notes": None,
            })
        return {"page_is_food_offers": True, "products": out}
    return _extract


LIDL = [
    ("Mleko 3,5 % m.m.", 0.89, {"brand": "Pilos", "generic": "mleko 3,5 %", "cat": "mleko", "q": 1, "u": "l", "reg": 1.19, "ean": "4056489000001"}),
    ("Piščančja bedra", 3.99, {"generic": "piščančja bedra", "cat": "meso", "q": 1.4, "u": "kg"}),
    ("Mleta kava Barcaffe", 4.49, {"brand": "Barcaffe", "generic": "mleta kava", "cat": "kava-caj", "q": 400, "u": "g", "reg": 5.99, "ean": "3830000000017"}),
    ("Mineralna voda", 1.50, {"brand": "Radenska", "generic": "mineralna voda", "cat": "pijace", "q": 1.5, "u": "l", "pay": 2, "get": 3}),
]
HOFER = [
    ("Alpsko mleko 3,5 %", 0.95, {"brand": "Ljubljanske mlekarne", "generic": "mleko 3,5 %", "cat": "mleko", "q": 1000, "u": "ml"}),
    ("Mleta kava Barcaffe", 4.79, {"brand": "Barcaffe", "generic": "mleta kava", "cat": "kava-caj", "q": 400, "u": "g", "ean": "3830000000017"}),
    ("Jogurt navadni", 1.80, {"generic": "jogurt", "cat": "mleko", "q": 150, "u": "g", "pack": 4, "conf": 0.55}),
]


def test_pipeline(monkeypatch):
    http = PoliteSession()
    with connect() as conn:
        for slug, items in (("lidl", LIDL), ("hofer", HOFER)):
            r = conn.execute("select * from retailers where slug=%s", (slug,)).fetchone()
            monkeypatch.setattr(extract, "extract_page", fake_ai(items))
            cand = FlyerCandidate(external_id=f"test-{slug}-{TODAY}", title="Testni letak", source_url=r["source_url"], format="pdf",
                                  valid_from=TODAY - timedelta(days=1), valid_to=TODAY + timedelta(days=5))
            pdf = make_pdf(items)
            assert pipeline.ingest(conn, r, Source(http, {}, r["source_url"]), cand, pdf_bytes=pdf) is True
            # isti dokument še enkrat: ne sme nastati dvojnik
            assert pipeline.ingest(conn, r, Source(http, {}, r["source_url"]), cand, pdf_bytes=pdf) is False

        kava = conn.execute("select count(distinct product_id) as n, count(*) as c from offers where name like 'Mleta kava%%'").fetchone()
        assert kava["n"] == 1 and kava["c"] >= 2  # enak izdelek (EAN) pri dveh trgovcih
        mleko = conn.execute("select count(distinct p.group_id) as g, count(distinct p.id) as p from offers o join products p on p.id=o.product_id where o.name ilike '%%mleko%%'").fetchone()
        assert mleko["g"] == 1 and mleko["p"] == 2  # različni znamki, ista skupina primerljivih izdelkov
        jog = conn.execute("select status from offers where name='Jogurt navadni' order by id desc limit 1").fetchone()
        assert jog["status"] == "pending_review"  # nizko zaupanje → pregled
        assert conn.execute("select count(*) as n from offers where image_path is not null").fetchone()["n"] > 0
        pl = conn.execute("select private_label from offers where name like 'Mleko 3,5%%' order by id desc limit 1").fetchone()
        assert pl["private_label"] is True  # Pilos je Lidlova lastna znamka (seznam v nastavitvah vira)


def test_pipeline_rules_without_ai():
    """Celoten potek s pravili (brez AI in brez nadomestkov): PDF z besedilno plastjo → objavljene ponudbe."""
    from tests.test_rules import make_page
    http = PoliteSession()
    with connect() as conn:
        r = conn.execute("select * from retailers where slug='lidl'").fetchone()
        cand = FlyerCandidate(external_id=f"test-pravila-{TODAY}", title="Testni letak (pravila)", source_url=r["source_url"], format="pdf",
                              valid_from=TODAY - timedelta(days=1), valid_to=TODAY + timedelta(days=5))
        assert pipeline.ingest(conn, r, Source(http, {}, r["source_url"]), cand, pdf_bytes=make_page()) is True
        rows = conn.execute("""select o.name, o.promo_price, o.status, o.private_label, o.image_path from offers o join flyers f on f.id=o.flyer_id
                               where f.external_id=%s order by o.promo_price""", (cand.external_id,)).fetchall()
        assert [float(x["promo_price"]) for x in rows] == [0.89, 1.99, 3.49, 4.99]
        assert all(x["image_path"] for x in rows)
        assert any(x["private_label"] for x in rows)  # Pilos
