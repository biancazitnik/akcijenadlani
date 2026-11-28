"""Branje ponudb s pravili (brez AI) na sintetični strani letaka z značilno postavitvijo."""
import io

import fitz
from PIL import Image

from akcije import pages, rules

F = dict(fontname="dv", fontfile="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


def _png(color):
    buf = io.BytesIO()
    Image.new("RGB", (200, 140), color).save(buf, "PNG")
    return buf.getvalue()


def offer(page, x, y, lines, price, img_color=(200, 160, 120)):
    page.insert_image(fitz.Rect(x, y, x + 160, y + 110), stream=_png(img_color))
    yy = y + 128
    for text, size in lines:
        page.insert_text((x, yy), text, fontsize=size, **F)
        yy += size + 5
    page.insert_text((x, yy + 26), price, fontsize=34, **F)


def make_page():
    doc = fitz.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((30, 40), "Akcija velja od 1. 12. do 7. 12. 2026", fontsize=10, **F)
    offer(p, 30, 60, [("Alpsko mleko 3,5 % m.m.", 13), ("Ljubljanske mlekarne, 1 l", 9), ("redna cena 1,19 €", 9), ("-25 %", 14)], "0,89 €")
    offer(p, 310, 60, [("Piščančja bedra", 13), ("pakirano, 1 kg", 9), ("1 kg = 3,49 €", 8)], "3,49 €", (230, 150, 140))
    offer(p, 30, 430, [("Mineralna voda Radenska", 13), ("6 x 1,5 l", 9), ("2 + 1 gratis", 12)], "4,99 €", (150, 200, 230))
    offer(p, 310, 430, [("Pilos maslo", 13), ("250 g", 9), ("s kartico Lidl Plus", 9)], "1,99 €", (240, 230, 160))
    return doc.tobytes()


def test_rules_reads_offers():
    with fitz.open(stream=make_page(), filetype="pdf") as doc:
        layout = pages.pdf_layout(doc[0])
    assert len(layout["images"]) == 4
    res = rules.extract_page(layout, "Lidl", ["Pilos"])
    by = {round(p["promo_price"], 2): p for p in res["products"]}
    assert set(by) == {0.89, 3.49, 4.99, 1.99}, [p["promo_price"] for p in res["products"]]

    mleko = by[0.89]
    assert "mleko" in mleko["name"].lower()
    assert (mleko["quantity"], mleko["unit"]) == (1.0, "l")
    assert mleko["regular_price"] == 1.19 and mleko["regular_price_explicit"]
    assert mleko["published_discount_pct"] == 25
    assert mleko["category"] == "mleko"
    assert mleko["image_box"] is not None
    assert mleko["confidence"] >= 0.85  # vse prebrano nedvoumno: objavi se brez pregleda

    meso = by[3.49]
    assert meso["category"] == "meso" and (meso["quantity"], meso["unit"]) == (1.0, "kg")
    assert meso["regular_price"] is None  # »1 kg = 3,49 €« je cena na enoto, ne redna cena

    voda = by[4.99]
    assert (voda["multi_buy_pay"], voda["multi_buy_get"]) == (2, 3)
    assert (voda["pack_count"], voda["quantity"], voda["unit"]) == (6, 1.5, "l")
    assert voda["category"] == "pijace"

    maslo = by[1.99]
    assert maslo["loyalty_card"] and maslo["brand"] == "Pilos"
    assert maslo["confidence"] >= 0.85  # redna cena ni obvezna


def test_uncertain_goes_to_review():
    # samo cena in kratko besedilo brez količine in slike: ponudba gre v pregled
    layout = {"lines": [{"t": "Akcija", "x0": .1, "y0": .1, "x1": .3, "y1": .12, "s": 14}, {"t": "2,99 €", "x0": .1, "y0": .14, "x1": .3, "y1": .19, "s": 40}],
              "images": [], "source": "ocr"}
    p = rules.extract_page(layout, "Tuš")["products"][0]
    assert p["promo_price"] == 2.99 and p["confidence"] < 0.85


def test_category_words():
    assert rules.category_for("Atlantski losos file") == "ribe"
    assert rules.category_for("Ovseni napitek Vemondo") == "veganski"
    assert rules.category_for("Pralni prašek Persil") == "neprehrambeno"
    assert rules.category_for("Jabolka zlati delišes") == "sadje-zelenjava"


def test_empty_page():
    assert rules.extract_page({"lines": [], "images": []}, "Spar") == {"page_is_food_offers": False, "products": []}
