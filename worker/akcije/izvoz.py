"""Izvoz objavljenih ponudb v statično spletno stran (Cloudflare Workers).

python -m akcije izvoz <mapa>
Zapiše <mapa>/podatki/akcije.json in slike izdelkov ter strani letakov v <mapa>/slike/. Stran (splet/) jih prebere v brskalniku.
"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from . import storage

COLS = """o.id, o.flyer_id, o.page_id, o.product_id, o.name, o.brand, o.private_label, o.quantity, o.unit, o.pack_count, o.promo_price,
  o.regular_price, o.regular_price_reliable, o.published_discount_pct, o.multi_buy_pay, o.multi_buy_get, o.loyalty_card, o.weekend_only,
  o.limited_qty, o.conditions_text, o.valid_from, o.valid_to, o.image_path, o.bbox, o.raw->>'generic_name' as generic,
  r.slug as retailer_slug, r.name as retailer_name, c.slug as category_slug, f.title as flyer_title, f.source_url as flyer_url,
  p.page_no, p.image_path as page_image, pr.group_id, pr.ean, g.name as group_name"""
FROM = """from offers o join retailers r on r.id = o.retailer_id join flyers f on f.id = o.flyer_id join flyer_pages p on p.id = o.page_id
  left join categories c on c.id = o.category_id left join products pr on pr.id = o.product_id left join product_groups g on g.id = pr.group_id"""


def _base(q, unit, pack):
    if not q or not unit:
        return None
    n = float(q) * max(1, pack or 1)
    return {"g": (n / 1000, "kg"), "kg": (n, "kg"), "ml": (n / 1000, "l"), "l": (n, "l"), "kos": (n, "kos")}.get(unit)


def calc(o: dict) -> dict:
    """Enako kot src/lib/calc.ts (cena na enoto, popust, prihranek)."""
    pay, get = o.get("multi_buy_pay") or 0, o.get("multi_buy_get") or 0
    multi = pay > 0 and get > pay
    eff = o["promo_price"] * pay / get if multi else o["promo_price"]
    b = _base(o.get("quantity"), o.get("unit"), o.get("pack_count"))
    unit_price = round(eff / b[0], 2) if b and b[0] else None
    pct = src = sav = None
    if o.get("regular_price_reliable") and o.get("regular_price") and o["regular_price"] > eff:
        pct, src, sav = round((1 - eff / o["regular_price"]) * 100), "regular", round(o["regular_price"] - eff, 2)
    elif multi:
        pct, src, sav = round((1 - pay / get) * 100), "multibuy", round(o["promo_price"] * (get - pay), 2)
    elif o.get("published_discount_pct"):
        pct, src = round(o["published_discount_pct"]), "published"
    return {"effectivePrice": round(eff, 2), "unitPrice": unit_price, "unitLabel": b[1] if b else None,
            "discountPct": pct, "discountSource": src, "savings": sav}


def _json(v):
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()[:10]
    raise TypeError(type(v))


def export(conn, out: Path, demo: bool = False) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    (out / "podatki").mkdir(exist_ok=True)
    rows = conn.execute(f"""select {COLS} {FROM} where o.status='published' and f.status <> 'archived'
                             and coalesce(o.valid_to, current_date) >= current_date order by o.promo_price""").fetchall()
    offers = []
    files: set[str] = set()
    for r in rows:
        o = {k: (float(v) if isinstance(v, Decimal) else v) for k, v in r.items()}
        o["calc"] = calc(o)
        for k_src, k_dst in (("image_path", "image"), ("page_image", "page")):
            o[k_dst] = f"/slike/{o[k_src]}" if o[k_src] else None
            if o[k_src]:
                files.add(o[k_src])
            del o[k_src]
        offers.append(o)

    # gibanje cen: najnižja cena na enoto po tednih in trgovcih za izdelke, ki so na voljo zdaj (zadnjih 8 tednov)
    ids = sorted({o["product_id"] for o in offers if o["product_id"]})
    hist: dict[int, dict[str, dict[str, float]]] = {}
    if ids:
        for h in conn.execute(f"""select {COLS} {FROM} where o.status='published' and o.product_id = any(%s)
                                   and o.valid_from >= current_date - 56""", (ids,)).fetchall():
            h = {k: (float(v) if isinstance(v, Decimal) else v) for k, v in h.items()}
            up = calc(h)["unitPrice"]
            if up is None or not h["valid_from"]:
                continue
            wk = (h["valid_from"] - timedelta(days=h["valid_from"].weekday())).isoformat()
            m = hist.setdefault(h["product_id"], {}).setdefault(wk, {})
            m[h["retailer_name"]] = min(m.get(h["retailer_name"], 1e9), up)
    history = {pid: [{"week": w, "prices": p} for w, p in sorted(weeks.items())] for pid, weeks in hist.items()}

    data = {
        "generated": datetime.now().isoformat(timespec="minutes"), "demo": demo,
        "offers": offers, "history": history,
        "cats": conn.execute("select slug, name, sort from categories order by sort").fetchall(),
        "retailers": conn.execute("select slug, name, source_url from retailers where enabled order by name").fetchall(),
    }
    (out / "podatki" / "akcije.json").write_text(json.dumps(data, default=_json, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    missing = 0
    for path in files:
        dst = out / "slike" / path
        if not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            try:
                dst.write_bytes(storage.load(path))
            except FileNotFoundError:
                missing += 1  # slika je bila po izteku letaka že izbrisana; stran prikaže nadomestek
    return {"ponudb": len(offers), "slik": len(files) - missing, "manjka": missing}
