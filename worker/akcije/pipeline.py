"""Potek zajema: preveri vir → prenesi → preveri veljavnost → shrani → razdeli → OCR → AI → strukturiraj →
odstrani podvojene → nezanesljive v pregled → objavi potrjene."""
import hashlib
import traceback
from datetime import date

from . import config, extract, pages, storage
from .db import J, connect, log_error
from .http import NotAllowed, PoliteSession
from .match import is_private_label, norm_key, resolve_product
from .sources import MODULES
from .sources.base import FlyerCandidate


def check_retailer(conn, retailer: dict, http: PoliteSession, trigger: str = "cron") -> int:
    run = conn.execute("insert into crawl_runs (retailer_id, trigger) values (%s, %s) returning id", (retailer["id"], trigger)).fetchone()["id"]
    found = new = 0
    try:
        src = MODULES[retailer["module"]](http, retailer["settings"], retailer["source_url"])
        candidates = src.find_flyers()
        found = len(candidates)
        if not candidates:
            raise RuntimeError("Na strani vira ni bilo najdenega letaka (sprememba strani ali letak še ni objavljen)")
        for c in candidates:
            try:
                if ingest(conn, retailer, src, c):
                    new += 1
            except Exception as e:  # napaka enega letaka ne ustavi ostalih
                log_error(conn, f"zajem:{retailer['slug']}", c.source_url, str(e), {"trace": traceback.format_exc()[-4000:]})
        conn.execute("update crawl_runs set status='done', finished_at=now(), flyers_found=%s, flyers_new=%s where id=%s", (found, new, run))
    except NotAllowed as e:
        conn.execute("update crawl_runs set status='failed', finished_at=now(), message=%s where id=%s", (str(e), run))
        log_error(conn, f"zajem:{retailer['slug']}", retailer["source_url"], str(e))
    except Exception as e:
        conn.execute("update crawl_runs set status='failed', finished_at=now(), flyers_found=%s, message=%s where id=%s", (found, str(e)[:500], run))
        log_error(conn, f"zajem:{retailer['slug']}", retailer["source_url"], str(e), {"trace": traceback.format_exc()[-4000:]})
    return new


def ingest(conn, retailer: dict, src, c: FlyerCandidate, pdf_bytes: bytes | None = None) -> bool:
    """Vrne True, če je bil letak nov (ali spremenjen) in je bil obdelan. pdf_bytes: ročno naložen uradni PDF."""
    if c.valid_to and c.valid_to < date.today():
        return False  # letak je že potekel
    prev = conn.execute(
        "select id, content_hash, etag, content_length from flyers where retailer_id=%s and external_id=%s and status <> 'failed' order by id desc limit 1",
        (retailer["id"], c.external_id),
    ).fetchone()
    etag = length = None
    if prev and c.pdf_url and pdf_bytes is None:
        # Sprememba kataloga brez ponovnega prenosa: primerjamo ETag/velikost.
        try:
            src.http.check(c.pdf_url)
            h = src.http.s.head(c.pdf_url, timeout=30, allow_redirects=True)
            etag, length = h.headers.get("etag"), int(h.headers.get("content-length") or 0) or None
            if (etag and etag == prev["etag"]) or (length and length == prev["content_length"] and not etag):
                return False
        except Exception:
            pass
    elif prev:
        return False

    if pdf_bytes is not None:
        original, ext = pdf_bytes, "pdf"
        split = pages.split_pdf(original)
    elif c.pdf_url:
        r = src.http.get(c.pdf_url, timeout=300)
        original, ext = r.content, "pdf"
        etag = etag or r.headers.get("etag")
        length = length or len(original)
        if not original.startswith(b"%PDF"):
            raise RuntimeError(f"Prenesena datoteka ni PDF ({r.headers.get('content-type')})")
        split = pages.split_pdf(original)
    else:
        imgs = src.fetch_pages(c)
        if not imgs:
            raise RuntimeError("Pregledovalnik ni vrnil nobene strani")
        original, ext = b"".join(hashlib.sha256(i).digest() for i in imgs), "images"
        split = pages.from_images(imgs)

    digest = hashlib.sha256(original).hexdigest()
    if conn.execute("select 1 from flyers where retailer_id=%s and content_hash=%s", (retailer["id"], digest)).fetchone():
        return False  # isti dokument že imamo (npr. pod drugim URL)

    valid_from, valid_to = c.valid_from, c.valid_to
    flyer = conn.execute(
        """insert into flyers (retailer_id, source_url, external_id, title, format, valid_from, valid_to, store_scope, content_hash, etag, content_length, page_count, status)
           values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'downloaded') returning id""",
        (retailer["id"], c.source_url, c.external_id, c.title, c.format, valid_from, valid_to, c.store_scope, digest, etag, length, len(split)),
    ).fetchone()["id"]
    base = f"{retailer['slug']}/{flyer}"
    if ext == "pdf":
        conn.execute("update flyers set original_path=%s where id=%s", (storage.save(f"{base}/original.pdf", original), flyer))
    for i, (jpg, text, w, h, layout) in enumerate(split, start=1):
        path = storage.save(f"{base}/stran-{i:03d}.jpg", jpg)
        conn.execute("insert into flyer_pages (flyer_id, page_no, image_path, width, height, ocr_text, layout, status) values (%s,%s,%s,%s,%s,%s,%s,'ocr_done')",
                     (flyer, i, path, w, h, text, J(layout)))
    conn.execute("update flyers set status='split' where id=%s", (flyer,))
    if prev:  # nova različica istega kataloga zamenja staro
        conn.execute("update flyers set status='archived' where id=%s", (prev["id"],))
    process_flyer(conn, flyer)
    return True


def process_flyer(conn, flyer_id: int, only_page: int | None = None):
    f = conn.execute("select f.*, r.name as retailer_name, r.slug as retailer_slug, r.settings as retailer_settings from flyers f join retailers r on r.id=f.retailer_id where f.id=%s", (flyer_id,)).fetchone()
    conn.execute("update flyers set status='processing', error=null where id=%s", (flyer_id,))
    q = "select * from flyer_pages where flyer_id=%s" + (" and id=%s" if only_page else "") + " order by page_no"
    page_rows = conn.execute(q, (flyer_id, only_page) if only_page else (flyer_id,)).fetchall()
    cats = {r["slug"]: r["id"] for r in conn.execute("select id, slug from categories").fetchall()}
    valid = f"{f['valid_from'] or '?'} do {f['valid_to'] or '?'}"
    failed = 0
    for p in page_rows:
        try:
            jpg = storage.load(p["image_path"])
            data = extract.extract_page(jpg, p["ocr_text"] or "", f["retailer_name"], valid, layout=p.get("layout"),
                                        known_brands=(f.get("retailer_settings") or {}).get("private_labels"))
            conn.execute("update flyer_pages set ai_raw=%s where id=%s", (J(data), p["id"]))
            if only_page:  # ponovna obdelava: zamenjamo še neobjavljene ponudbe te strani
                conn.execute("delete from offers where page_id=%s and status in ('pending_review','approved')", (p["id"],))
            for prod in data.get("products", []):
                if prod["category"] == "neprehrambeno":
                    continue
                save_offer(conn, f, p, jpg, prod, cats)
            conn.execute("update flyer_pages set status='extracted', processed_at=now(), error=null where id=%s", (p["id"],))
        except Exception as e:
            failed += 1
            conn.execute("update flyer_pages set status='failed', error=%s where id=%s", (str(e)[:500], p["id"]))
            log_error(conn, "ai", f"letak {flyer_id} stran {p['page_no']}", str(e), {"trace": traceback.format_exc()[-4000:]})
    pending = conn.execute("select count(*) as n from offers where flyer_id=%s and status='pending_review'", (flyer_id,)).fetchone()["n"]
    status = "failed" if failed == len(page_rows) and page_rows else "review" if pending or failed else "published"
    conn.execute("update flyers set status=%s, processed_at=now(), error=%s where id=%s",
                 (status, f"{failed} strani ni bilo mogoče obdelati" if failed else None, flyer_id))


def _validate(prod: dict) -> list[str]:
    issues = []
    if prod["promo_price"] <= 0 or prod["promo_price"] > 500:
        issues.append("nenavadna akcijska cena")
    if prod.get("regular_price") is not None and prod["regular_price"] <= prod["promo_price"]:
        issues.append("redna cena ni višja od akcijske")
    if prod.get("published_discount_pct") and not (0 < prod["published_discount_pct"] < 95):
        issues.append("nenavaden odstotek popusta")
    if not prod.get("offer_box"):
        issues.append("manjka položaj na strani")
    if prod.get("quantity") is None:
        issues.append("manjka količina")
    return issues


def save_offer(conn, f: dict, p: dict, page_jpg: bytes, prod: dict, cats: dict):
    issues = _validate(prod)
    confidence = max(0.0, min(1.0, float(prod.get("confidence") or 0)))
    if issues:
        confidence = min(confidence, 0.6)
    cat_id = cats.get(prod["category"]) or cats.get("ostalo")
    prod["private_label"] = is_private_label(prod.get("brand"), f["retailer_name"], (f.get("retailer_settings") or {}).get("private_labels"),
                                             prod.get("private_label", False))
    product_id, match = resolve_product(conn, prod, cat_id)
    vf = prod.get("valid_from") or f["valid_from"]
    vt = prod.get("valid_to") or f["valid_to"]
    key = hashlib.sha256("|".join(map(str, [f["retailer_id"], vf, vt, norm_key(prod.get("brand"), prod["name"], prod.get("quantity"), prod.get("unit")),
                                             prod["promo_price"], prod.get("loyalty_card")])).encode()).hexdigest()
    image_path = None
    box = prod.get("image_box") or prod.get("offer_box")
    if box:
        c = pages.crop(page_jpg, box)
        if c:
            image_path = storage.save(f"{f['retailer_slug']}/{f['id']}/izrezi/{p['page_no']:03d}-{key[:12]}.jpg", c)
    status = "published" if confidence >= config.CONFIDENCE_THRESHOLD else "pending_review"
    raw = {**prod, "validation": issues}
    conn.execute(
        """insert into offers (flyer_id, page_id, retailer_id, product_id, match, name, brand, category_id, quantity, unit, pack_count,
             promo_price, regular_price, regular_price_reliable, published_discount_pct, multi_buy_pay, multi_buy_get, loyalty_card,
             weekend_only, limited_qty, conditions_text, valid_from, valid_to, image_path, bbox, confidence, status, dedupe_key, raw, private_label)
           values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
           on conflict (dedupe_key) do nothing""",
        (f["id"], p["id"], f["retailer_id"], product_id, match, prod["name"], prod.get("brand"), cat_id, prod.get("quantity"), prod.get("unit"),
         max(1, prod.get("pack_count") or 1), prod["promo_price"], prod.get("regular_price"),
         bool(prod.get("regular_price_explicit") and prod.get("regular_price") and prod["regular_price"] > prod["promo_price"]),
         prod.get("published_discount_pct"), prod.get("multi_buy_pay"), prod.get("multi_buy_get"), prod.get("loyalty_card", False),
         prod.get("weekend_only", False), prod.get("limited_qty"), prod.get("conditions_text"), vf, vt, image_path,
         J(prod["offer_box"]) if prod.get("offer_box") else None, confidence, status, key, J(raw), prod["private_label"]),
    )


def run_jobs(conn, http: PoliteSession):
    while True:
        job = conn.execute(
            """update jobs set status='running', started_at=now(), attempts=attempts+1
               where id = (select id from jobs where status='pending' order by created_at limit 1 for update skip locked) returning *"""
        ).fetchone()
        if not job:
            return
        try:
            pl = job["payload"]
            if job["kind"] == "check_retailer":
                rows = conn.execute("select * from retailers where enabled" + ("" if pl.get("retailer") in (None, "all") else " and slug=%s"),
                                    () if pl.get("retailer") in (None, "all") else (pl["retailer"],)).fetchall()
                for r in rows:
                    check_retailer(conn, r, http, trigger="admin")
            elif job["kind"] == "process_flyer":
                conn.execute("delete from offers where flyer_id=%s and status in ('pending_review','approved')", (pl["flyer_id"],))
                process_flyer(conn, pl["flyer_id"])
            elif job["kind"] == "reprocess_page":
                process_flyer(conn, pl["flyer_id"], only_page=pl["page_id"])
            conn.execute("update jobs set status='done', finished_at=now() where id=%s", (job["id"],))
        except Exception as e:
            conn.execute("update jobs set status='failed', finished_at=now(), error=%s where id=%s", (str(e)[:1000], job["id"]))
            log_error(conn, "opravilo", str(job["id"]), str(e), {"trace": traceback.format_exc()[-4000:]})


def daily():
    """Dnevni zagon (cron ob 6.00): preveri vse vklopljene vire, nato obdela čakajoča opravila."""
    http = PoliteSession()
    with connect() as conn:
        for r in conn.execute("select * from retailers where enabled order by id").fetchall():
            check_retailer(conn, r, http)
        run_jobs(conn, http)
        conn.execute("update flyers set status='archived' where valid_to < current_date - 60 and status='published'")
        conn.execute("delete from search_log where at < now() - interval '90 days'")
        cleanup_storage(conn)


def cleanup_storage(conn):
    """Izbriše original in slike strani letakov, ki so potekli pred več kot KEEP_PAGES_DAYS dnevi."""
    old = conn.execute("""select id, original_path from flyers where valid_to < current_date - %s::int
                          and (original_path is not null or exists (select 1 from flyer_pages p where p.flyer_id = flyers.id and p.image_path is not null)
                               or exists (select 1 from offers o where o.flyer_id = flyers.id and o.image_path is not null))""",
                       (config.KEEP_PAGES_DAYS,)).fetchall()
    for f in old:
        paths = [f["original_path"]] + [r["image_path"] for r in conn.execute("select image_path from flyer_pages where flyer_id=%s", (f["id"],)).fetchall()]
        paths += [r["image_path"] for r in conn.execute("select image_path from offers where flyer_id=%s and image_path is not null", (f["id"],)).fetchall()]
        try:
            storage.delete(paths)
            conn.execute("update flyer_pages set image_path=null where flyer_id=%s", (f["id"],))
            conn.execute("update offers set image_path=null where flyer_id=%s", (f["id"],))
            conn.execute("update flyers set original_path=null where id=%s", (f["id"],))
        except Exception as e:
            log_error(conn, "shramba", f"letak {f['id']}", str(e), {})
