"""Branje ponudb s strani letaka s pravili, brez AI.

Vhod je postavitev strani (vrstice besedila s položaji in velikostjo pisave ter okvirji slik), ki jo pages.py
prebere iz besedilne plasti PDF-ja ali z OCR. Postopek:
  1. Velike cene na strani so sidra ponudb (akcijska cena je v letakih skoraj vedno najbolj izpostavljeno besedilo).
  2. Vsaka druga vrstica pripade najbližjemu sidru.
  3. Iz vrstic posamezne ponudbe pravila preberejo naziv, količino, redno ceno, popust, akcijo 2 + 1,
     pogoj kartice zvestobe, vikend, EAN, znamko in kategorijo.
  4. Ocena zaupanja je odvisna od tega, koliko podatkov je bilo prebranih nedvoumno. Ponudbe pod pragom gredo v pregled.

Izhod ima isto obliko kot extract.SCHEMA, zato ga pipeline obdela enako kot odgovor modela.
"""
from __future__ import annotations

import re
import unicodedata

PRICE = re.compile(r"(?<![\d,.])(\d{1,3})\s?[,.]\s?(\d{2})(?![\d])\s*(?:€|eur)?", re.I)
QTY = re.compile(r"(?<![\d,])(\d+(?:[,.]\d+)?)\s?(kg|g|dag|ml|cl|dl|l|kos|kom)\b\.?", re.I)
PACK = re.compile(r"(\d+)\s?[x×]\s?(\d+(?:[,.]\d+)?)\s?(kg|g|ml|l)\b", re.I)
PCT = re.compile(r"[-–−]\s?(\d{1,2})\s?%")
MULTI = re.compile(r"\b([1-9])\s?\+\s?([1-9])\b")
MULTI_ZA = re.compile(r"\b([2-9])\s?za\s?([1-9])\b", re.I)
EAN = re.compile(r"\b(\d{13}|\d{8})\b")
UNIT_PRICE_HINT = re.compile(r"(/\s?(kg|l|kos))|(\b1\s?(kg|l)\s?=)|(cena za)|(=\s?\d)", re.I)
REGULAR_HINT = re.compile(r"redna|prej|prejšnja|namesto|običajn|\bpc\b|\brc\b", re.I)
LOYALTY = re.compile(r"kartic|lidl plus|spar plus|\bpika\b|moja tuš|tuš klub|jager klub|hofer plus|s kodo|z aplikacij", re.I)
WEEKEND = re.compile(r"vikend|sobota|nedelja|petek in sobota", re.I)
LIMITED = re.compile(r"(največ|max\.?|do)\s?(\d+)\s?(kos|kom|izdel)", re.I)
VALID_HINT = re.compile(r"velja|ponudba|akcija traja|od \d{1,2}\.", re.I)

# Ključne besede za kategorije (preverjene po vrsti; prva ujemajoča določi kategorijo).
CATEGORY_WORDS: list[tuple[str, tuple[str, ...]]] = [
    ("neprehrambeno", ("detergent", "pralni", "mehčal", "šampon", "gel za tuš", "toaletni papir", "papirnate brisače", "plenic", "zobna pasta",
                       "baterij", "čistil", "vrečke za smeti", "krema za", "dezodorant", "brivn", "hrana za pse", "hrana za mačke", "posod")),
    ("veganski", ("vegan", "rastlinsk", "tofu", "sojin napitek", "ovseni napitek", "mandljev napitek", "rižev napitek", "seitan", "tempeh")),
    ("ribe", ("riba", "ribe", "ribji", "tuna", "tunin", "losos", "postrv", "skuša", "sardel", "oslič", "brancin", "orada", "kozic", "lignj", "školj", "hobotnic", "polenovk", "file aljaškega")),
    ("zamrznjena", ("zamrznjen", "smrznjen", "sladoled", "pomfri", "pica ", "pizza")),
    ("kava-caj", ("kava", "kavne", "espresso", "cappuccino", "čaj", "kakav")),
    ("pijace", ("voda", "sok", "nektar", "pivo", "vino", "cola", "kola", "limonad", "ledeni čaj", "energijsk", "napitek", "radenska", "žgan", "penin", "sirup")),
    ("mleko", ("mleko", "mlečn", "jogurt", "sir", "skuta", "smetan", "maslo", "kefir", "puding", "jajc", "namaz", "mocarel", "mozzarel", "gauda", "edamec", "parmez")),
    ("meso", ("meso", "piščan", "pišč", "svinj", "goved", "teleč", "puran", "pureti", "mlet", "salam", "šunk", "pršut", "klobas", "hrenovk", "slanin", "zrezek", "zrezki",
              "bedra", "krače", "kotlet", "čevapčič", "pleskavic", "pašteta", "jagnj")),
    ("sadje-zelenjava", ("jabolk", "banan", "pomaranč", "mandarin", "limon", "grozdj", "jagod", "hrušk", "kivi", "ananas", "krompir", "paradižnik", "kumar", "solat",
                         "paprik", "čebul", "česen", "korenj", "zelje", "brokoli", "cvetač", "bučk", "gob", "avokad", "melon", "lubenic", "breskv", "slive")),
    ("pekovski", ("kruh", "žemlj", "bageta", "rogljič", "toast", "pecivo", "kajzer", "štruc", "burek", "krof")),
    ("sladkarije", ("čokolad", "bonbon", "piškot", "keks", "napolitank", "čips", "smoki", "flips", "bombon", "praline", "gumijast", "sladoled", "nugat", "kreker", "oreščki", "arašid")),
    ("osnovna", ("moka", "sladkor", "sol", "olje", "kis", "riž", "testenin", "špaget", "makaron", "zdrob", "polent", "kosmiči", "müsli", "musli", "konzerv", "fižol", "omaka",
                 "ketchup", "majonez", "gorčic", "začimb", "juha", "kvas", "med ", "marmelad", "džem", "pašteta")),
]


def _norm(s: str) -> str:
    return unicodedata.normalize("NFC", s or "").lower()


def category_for(text: str) -> str:
    t = " " + _norm(text) + " "
    for cat, words in CATEGORY_WORDS:
        if any(w in t for w in words):
            return cat
    return "ostalo"


def _price(text: str) -> float | None:
    m = PRICE.search(text)
    return float(f"{m.group(1)}.{m.group(2)}") if m else None


def _is_price_line(l: dict) -> bool:
    t = l["t"]
    if UNIT_PRICE_HINT.search(t) or QTY.search(t) and not re.search(r"€|eur", t, re.I):
        return False
    m = PRICE.search(t)
    if not m:
        return False
    rest = PRICE.sub("", t, count=1)
    return len(re.sub(r"[\s€*.,:-]|eur", "", rest, flags=re.I)) <= 3  # vrstica je skoraj samo cena


def _center(l: dict) -> tuple[float, float]:
    return ((l["x0"] + l["x1"]) / 2, (l["y0"] + l["y1"]) / 2)


def _dist(a: dict, b: dict) -> float:
    """Razdalja med okvirjema (0, če se prekrivata). Navpična razdalja šteje nekoliko manj, ker so nazivi nad ceno."""
    dx = max(0.0, max(a["x0"], b["x0"]) - min(a["x1"], b["x1"]))
    dy = max(0.0, max(a["y0"], b["y0"]) - min(a["y1"], b["y1"]))
    return (dx * dx + (0.8 * dy) ** 2) ** 0.5


def _union(ls: list[dict]) -> dict:
    return {"x0": min(l["x0"] for l in ls), "y0": min(l["y0"] for l in ls), "x1": max(l["x1"] for l in ls), "y1": max(l["y1"] for l in ls)}


def _box(r: dict) -> dict:
    return {"x": round(r["x0"], 4), "y": round(r["y0"], 4), "w": round(r["x1"] - r["x0"], 4), "h": round(r["y1"] - r["y0"], 4)}


def _qty(text: str) -> tuple[float | None, str | None, int]:
    m = PACK.search(text)
    if m:
        return float(m.group(2).replace(",", ".")), m.group(3).lower(), int(m.group(1))
    m = QTY.search(text)
    if m:
        u = m.group(2).lower()
        return float(m.group(1).replace(",", ".")), ("kos" if u == "kom" else u), 1
    return None, None, 1


def _fix_unit(q: float | None, u: str | None) -> tuple[float | None, str | None]:
    if u == "dag":
        return q * 10, "g"
    if u == "cl":
        return q * 10, "ml"
    if u == "dl":
        return q * 100, "ml"
    return q, u


def _brand(name: str, known: list[str]) -> str | None:
    n = _norm(name)
    for b in sorted(known, key=len, reverse=True):
        if re.search(r"(^|\W)" + re.escape(_norm(b)) + r"(\W|$)", n):
            return b
    return None


def _generic(name: str, brand: str | None) -> str:
    g = name
    if brand:
        g = re.sub(re.escape(brand), "", g, flags=re.I)
    g = QTY.sub("", PACK.sub("", g))
    g = re.sub(r"\s+", " ", re.sub(r"[®™*]", "", g)).strip(" ,-–")
    return _norm(g) or _norm(name)


def extract_page(layout: dict | None, retailer: str, known_brands: list[str] | None = None) -> dict:
    lines = [l for l in (layout or {}).get("lines", []) if l.get("t", "").strip()]
    images = (layout or {}).get("images", [])
    known = list(known_brands or []) + [retailer]
    prices = [l for l in lines if _is_price_line(l) and (_price(l["t"]) or 0) > 0]
    if not prices:
        return {"page_is_food_offers": False, "products": []}
    biggest = max(l["s"] for l in prices)
    anchors = [l for l in prices if l["s"] >= 0.6 * biggest]

    # vsaka vrstica pripade najbližjemu sidru, če je dovolj blizu
    groups: dict[int, list[dict]] = {i: [a] for i, a in enumerate(anchors)}
    for l in lines:
        if any(l is a for a in anchors):
            continue
        d, i = min((_dist(l, a), i) for i, a in enumerate(anchors))
        if d < 0.18:
            groups[i].append(l)

    products = []
    for i, a in enumerate(anchors):
        g = groups[i]
        text = "\n".join(l["t"] for l in sorted(g, key=lambda l: (l["y0"], l["x0"])))
        promo = _price(a["t"])
        others = [l for l in g if l is not a and _is_price_line(l)]
        regular, explicit = None, False
        higher = [(_price(l["t"]), l) for l in others if (_price(l["t"]) or 0) > promo]
        if higher:
            regular, rl = min(higher, key=lambda x: _dist(x[1], a))
            near = [l for l in g if _dist(l, rl) < 0.03]
            explicit = any(REGULAR_HINT.search(l["t"]) for l in near) or bool(REGULAR_HINT.search(rl["t"]))
        hinted = [(_price(l["t"]), l) for l in g if l is not a and REGULAR_HINT.search(l["t"]) and (_price(l["t"]) or 0) > promo]
        if hinted:  # npr. »redna cena 1,19 €« ali »prej 2,49«
            regular, explicit = min(hinted, key=lambda x: _dist(x[1], a))[0], True
        pct_m = PCT.search(text)
        pct = float(pct_m.group(1)) if pct_m else None
        if regular and pct and abs(round((1 - promo / regular) * 100) - pct) <= 2:
            explicit = True  # natisnjeni popust se ujema z razmerjem cen, torej je to res redna cena

        meta = [l for l in g if l is not a and not _is_price_line(l)]
        q, u, pack = _qty(text)
        q, u = _fix_unit(q, u)
        name_lines = [l for l in meta if re.search(r"[A-Za-zČŠŽčšž]{3}", l["t"]) and not QTY.fullmatch(l["t"].strip())
                      and not PCT.search(l["t"]) and not UNIT_PRICE_HINT.search(l["t"]) and not REGULAR_HINT.search(l["t"])
                      and not LOYALTY.search(l["t"]) and not VALID_HINT.search(l["t"]) and len(l["t"]) <= 80]
        # naziv: največje besedilo blizu cene, nato vrstica pod njim, če je podobne velikosti
        name_lines.sort(key=lambda l: (-l["s"], _dist(l, a)))
        name = ""
        if name_lines:
            first = name_lines[0]
            parts = [first]
            for l in name_lines[1:]:
                if abs(l["s"] - first["s"]) < 0.25 * first["s"] and 0 <= l["y0"] - first["y1"] < 0.02 and len(parts) < 2:
                    parts.append(l)
            name = " ".join(QTY.sub("", PACK.sub("", l["t"])).strip(" ,-") for l in parts).strip()
        brand = _brand(name or text, known)
        mm = MULTI.search(text)
        mz = MULTI_ZA.search(text)
        pay = get = None
        if mm and int(mm.group(1)) >= 1:
            pay, get = int(mm.group(1)), int(mm.group(1)) + int(mm.group(2))
        elif mz and int(mz.group(1)) > int(mz.group(2)):
            pay, get = int(mz.group(2)), int(mz.group(1))
        lim = LIMITED.search(text)
        ean = EAN.search(text)
        cat = category_for(f"{name} {text}")

        region = _union(g)
        img = None
        cands = [im for im in images if _dist(im, a) < 0.12 and (im["x1"] - im["x0"]) < 0.7]
        if cands:
            img = min(cands, key=lambda im: _dist(im, a))
            region = _union([region, img])

        conf = 0.45
        notes = []
        if name: conf += 0.15
        else: notes.append("naziv ni prebran")
        if q: conf += 0.1
        else: notes.append("količina ni prebrana")
        if cat != "ostalo": conf += 0.1
        if img: conf += 0.1
        if explicit or pct: conf += 0.05
        if len(anchors) > 40: conf -= 0.1; notes.append("zelo gosta stran")
        if (layout or {}).get("source") == "ocr": conf -= 0.1; notes.append("prebrano z OCR")

        products.append({
            "name": name or (text.splitlines()[0] if text else "Neznan izdelek"), "brand": brand, "private_label": False,
            "generic_name": _generic(name or text, brand), "category": cat,
            "quantity": q, "unit": u, "pack_count": pack, "promo_price": promo,
            "regular_price": regular, "regular_price_explicit": explicit, "published_discount_pct": pct,
            "multi_buy_pay": pay, "multi_buy_get": get, "loyalty_card": bool(LOYALTY.search(text)), "weekend_only": bool(WEEKEND.search(text)),
            "limited_qty": lim.group(0) if lim else None, "conditions_text": None, "valid_from": None, "valid_to": None,
            "ean": ean.group(1) if ean else None, "offer_box": _box(region), "image_box": _box(img) if img else None,
            "confidence": round(max(0.0, min(0.9, conf)), 2), "notes": "; ".join(notes) or None,
        })
    return {"page_is_food_offers": bool(products), "products": products, "method": "pravila"}
