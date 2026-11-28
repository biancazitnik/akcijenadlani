"""Prepoznavanje izdelkov na strani letaka. Vrne strukturiran JSON (oblika SCHEMA).

Privzeto (EXTRACTOR=pravila) ponudbe preberejo pravila v rules.py iz besedila in položajev na strani, brez AI in brez
plačljivih storitev. Za kasnejšo nadgradnjo je ohranjena možnost EXTRACTOR=claude (multimodalni model, zahteva ključ API).
"""
import base64
import json

from . import config, rules

CATEGORIES = ["meso", "ribe", "mleko", "sadje-zelenjava", "pekovski", "osnovna", "pijace", "zamrznjena", "kava-caj", "sladkarije", "veganski", "ostalo", "neprehrambeno"]

N = lambda t: {"type": [t, "null"]}  # noqa: E731
BOX = {"type": ["object", "null"], "properties": {k: {"type": "number"} for k in "xywh"}, "required": list("xywh"), "additionalProperties": False}

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["page_is_food_offers", "products"],
    "properties": {
        "page_is_food_offers": {"type": "boolean"},
        "products": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["name", "brand", "private_label", "generic_name", "category", "quantity", "unit", "pack_count", "promo_price", "regular_price",
                         "regular_price_explicit", "published_discount_pct", "multi_buy_pay", "multi_buy_get", "loyalty_card", "weekend_only",
                         "limited_qty", "conditions_text", "valid_from", "valid_to", "ean", "offer_box", "image_box", "confidence", "notes"],
            "properties": {
                "name": {"type": "string"}, "brand": N("string"), "private_label": {"type": "boolean"}, "generic_name": {"type": "string"},
                "category": {"type": "string", "enum": CATEGORIES},
                "quantity": N("number"), "unit": {"type": ["string", "null"], "enum": ["g", "kg", "ml", "l", "kos", None]},
                "pack_count": {"type": "integer"}, "promo_price": {"type": "number"}, "regular_price": N("number"),
                "regular_price_explicit": {"type": "boolean"}, "published_discount_pct": N("number"),
                "multi_buy_pay": N("integer"), "multi_buy_get": N("integer"), "loyalty_card": {"type": "boolean"},
                "weekend_only": {"type": "boolean"}, "limited_qty": N("string"), "conditions_text": N("string"),
                "valid_from": N("string"), "valid_to": N("string"), "ean": N("string"),
                "offer_box": BOX, "image_box": BOX, "confidence": {"type": "number"}, "notes": N("string"),
            },
        }},
    },
}

SYSTEM = """Si natančen bralec slovenskih trgovskih letakov. Iz slike strani preberi VSE ponudbe živil in pijač.
Pravila:
- Beri samo, kar je na strani. Ničesar ne ugibaj in ne dopolnjuj iz splošnega znanja.
- promo_price je cena, ki jo kupec plača za navedeno pakiranje v akciji. Pri ceni s kartico zvestobe vzemi ceno s kartico in nastavi loyalty_card.
- regular_price izpolni samo, če je na strani izpisana redna, prejšnja ali prečrtana cena; regular_price_explicit=true le, če je jasno označena kot redna/prejšnja cena tega izdelka.
- published_discount_pct je odstotek, kot je natisnjen (npr. -30 % → 30). Ne računaj ga sam.
- Akcija »2 + 1« pomeni multi_buy_pay=2, multi_buy_get=3; »3 za 2« pomeni pay=2, get=3.
- quantity in unit sta količina enega pakiranja (npr. 4 × 150 g → quantity=150, unit=g, pack_count=4). »cena za kg« → quantity=1, unit=kg.
- generic_name je kratek splošen opis brez znamke za primerjavo med trgovinami, npr. »mleko 3,5 % m.m.«, »piščančja bedra«, »mleta kava«.
- category: meso, ribe (sveže, zamrznjene in konzervirane ribe ter morski sadeži), mleko (tudi jajca), sadje-zelenjava, pekovski, osnovna (moka, olje, testenine, riž, konzerve, začimbe), pijace, zamrznjena, kava-caj, sladkarije (tudi prigrizki), veganski (izdelki, ki so na letaku izrecno označeni kot veganski ali rastlinski, in rastlinski nadomestki, npr. rastlinski napitki, tofu, rastlinski namazi in burgerji; navadno sadje in zelenjava ostaneta v sadje-zelenjava), ostalo; neživila označi z neprehrambeno.
- brand je znamka, kot je natisnjena. private_label=true, če je to lastna blagovna znamka trgovca (znamka z imenom trgovca ali znamka, ki jo trgovec prodaja samo pri sebi); če ne veš, false.
- valid_from/valid_to (YYYY-MM-DD) izpolni le, če ima ponudba na strani svoje obdobje (npr. vikend). weekend_only za vikend ponudbe.
- offer_box je okvir celotne ponudbe, image_box okvir fotografije izdelka; oba v deležih širine/višine strani (0..1), x,y je zgornji levi kot.
- confidence (0..1) je tvoja ocena, da so naziv, količina in cene prebrani pravilno. Pri slabo berljivem besedilu, prekrivanju ali dvomu jo znižaj in v notes napiši razlog.
- Če stran nima ponudb živil, vrni page_is_food_offers=false in prazen seznam."""


def extract_page(jpg: bytes, ocr_text: str, retailer: str, valid: str, layout: dict | None = None, known_brands: list | None = None) -> dict:
    if config.EXTRACTOR != "claude":
        return rules.extract_page(layout, retailer, known_brands)
    return _extract_claude(jpg, ocr_text, retailer, valid)


def _extract_claude(jpg: bytes, ocr_text: str, retailer: str, valid: str) -> dict:
    import anthropic  # samo, če je izbran EXTRACTOR=claude
    client = anthropic.Anthropic()
    content = [
        {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(jpg).decode()}},
        {"type": "text", "text": f"Trgovec: {retailer}. Veljavnost letaka: {valid}.\n"
                                 f"Besedilo strani (OCR, lahko nepopolno):\n<ocr>\n{ocr_text[:12000]}\n</ocr>\nVrni ponudbe kot JSON."},
    ]
    resp = client.beta.messages.create(
        model=config.AI_MODEL,
        max_tokens=32000,
        system=SYSTEM,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": config.AI_EFFORT, "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{"role": "user", "content": content}],
    )
    if resp.stop_reason == "refusal":
        raise RuntimeError(f"Model je zavrnil obdelavo strani ({getattr(resp.stop_details, 'category', None)})")
    if resp.stop_reason == "max_tokens":
        raise RuntimeError("Odgovor modela je bil prekinjen (max_tokens)")
    text = next(b.text for b in resp.content if b.type == "text")
    return json.loads(text)
