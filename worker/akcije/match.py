"""Prepoznavanje enakih (exact) in primerljivih (similar) izdelkov med trgovci."""
import re
import unicodedata


def clean(s: str | None) -> str:
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


def base_qty(quantity, unit):
    if not quantity or not unit:
        return None
    f = {"g": (0.001, "kg"), "kg": (1, "kg"), "ml": (0.001, "l"), "l": (1, "l"), "kos": (1, "kos")}.get(unit)
    return None if not f else (round(float(quantity) * f[0], 4), f[1])


def norm_key(brand, name, quantity, unit) -> str:
    b = base_qty(quantity, unit)
    q = "" if not b else f"{b[0]:g}{b[1]}"
    return "|".join([clean(brand), clean(name), q])


def resolve_product(conn, p: dict, category_id: int | None) -> tuple[int, str]:
    """Poišče ali ustvari izdelek in skupino primerljivih izdelkov. Vrne (product_id, match)."""
    group_id = _group(conn, p, category_id)
    if p.get("ean"):
        row = conn.execute("select id from products where ean = %s", (p["ean"],)).fetchone()
        if row:
            return row["id"], "exact"
    key = norm_key(p.get("brand"), p["name"], p.get("quantity"), p.get("unit"))
    row = conn.execute(
        """insert into products (ean, brand, name, norm_key, quantity, unit, category_id, group_id, private_label)
           values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
           on conflict (norm_key) do update set ean = coalesce(products.ean, excluded.ean),
             group_id = coalesce(products.group_id, excluded.group_id)
           returning id""",
        (p.get("ean"), p.get("brand"), p["name"], key, p.get("quantity"), p.get("unit"), category_id, group_id, bool(p.get("private_label"))),
    ).fetchone()
    # Brez znamke (sveže meso, sadje) je »enak izdelek« le, če se ujemata naziv in količina, kar norm_key zagotavlja.
    return row["id"], "exact"


def _group(conn, p: dict, category_id):
    g = clean(p.get("generic_name"))
    if not g:
        return None
    b = base_qty(p.get("quantity"), p.get("unit"))
    unit = b[1] if b else None
    row = conn.execute(
        "select id from product_groups where lower(name) = %s and unit is not distinct from %s", (g, unit)
    ).fetchone() or conn.execute(
        """select id from product_groups where unit is not distinct from %s and similarity(name, %s) > 0.6
           order by similarity(name, %s) desc limit 1""", (unit, g, g)
    ).fetchone()
    if row:
        return row["id"]
    return conn.execute("insert into product_groups (name, category_id, unit) values (%s, %s, %s) returning id", (g, category_id, unit)).fetchone()["id"]


def is_private_label(brand, retailer_name: str, known: list[str] | None, ai_flag: bool = False) -> bool:
    """Lastna blagovna znamka: znamka z imenom trgovca, znamka s seznama trgovca ali oznaka modela."""
    b = clean(brand)
    if not b:
        return bool(ai_flag)
    r = clean(retailer_name)
    if r and (b == r or b.startswith(r + " ")):
        return True
    if any(b == clean(k) or b.startswith(clean(k) + " ") for k in (known or [])):
        return True
    return bool(ai_flag)
