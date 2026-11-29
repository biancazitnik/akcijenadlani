"""Razdelitev letaka na strani (slike JPEG), branje besedilne plasti PDF-ja s položaji in OCR za strani brez besedila.

Postavitev strani (layout) je seznam vrstic {t, x0, y0, x1, y1, s} v deležih strani (0..1) in velikost pisave s
v tisočinkah višine strani, ter seznam okvirjev slik izdelkov. Iz nje pravila v rules.py preberejo ponudbe."""
import io
import shutil
import subprocess

import fitz  # PyMuPDF
from PIL import Image

from . import config


def split_pdf(pdf: bytes) -> list[tuple[bytes, str, int, int, dict]]:
    """Vrne seznam (jpeg, besedilo, širina, višina, postavitev) za vsako stran."""
    out = []
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for page in doc:
            pix = page.get_pixmap(dpi=config.PAGE_DPI)
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            jpg = _jpeg(img)
            layout = pdf_layout(page)
            text = "\n".join(l["t"] for l in layout["lines"])
            if len(text.strip()) < 20:  # skeniran letak brez besedilne plasti: OCR na sliki večje ločljivosti brez izgub
                hi = page.get_pixmap(dpi=int(max(config.PAGE_DPI, min(config.OCR_DPI, 3300 * 72 / page.rect.height))))  # do ~3300 px po višini
                ocr_layout = ocr_lines(hi.tobytes("png"))
                if ocr_layout["lines"]:
                    layout = {"lines": ocr_layout["lines"], "images": layout["images"], "source": "ocr"}
                    text = "\n".join(l["t"] for l in layout["lines"])
            out.append((jpg, text, img.width, img.height, layout))
    return out


def pdf_layout(page) -> dict:
    W, H = page.rect.width, page.rect.height
    lines, images = [], []
    for b in page.get_text("dict")["blocks"]:
        if b.get("type") == 1:
            x0, y0, x1, y1 = b["bbox"]
            if (x1 - x0) * (y1 - y0) > 0.004 * W * H:
                images.append({"x0": x0 / W, "y0": y0 / H, "x1": x1 / W, "y1": y1 / H})
            continue
        for ln in b.get("lines", []):
            spans = [sp for sp in ln["spans"] if sp["text"].strip()]
            if not spans:
                continue
            # vrstico razdelimo, kjer se velikost pisave močno spremeni (npr. velika cena ob drobnem besedilu)
            groups = [[spans[0]]]
            for sp in spans[1:]:
                prev = groups[-1][-1]
                if abs(sp["size"] - prev["size"]) > 0.35 * max(sp["size"], prev["size"]) or sp["bbox"][0] - prev["bbox"][2] > 2 * sp["size"]:
                    groups.append([sp])
                else:
                    groups[-1].append(sp)
            for g in groups:
                x0 = min(sp["bbox"][0] for sp in g); y0 = min(sp["bbox"][1] for sp in g)
                x1 = max(sp["bbox"][2] for sp in g); y1 = max(sp["bbox"][3] for sp in g)
                lines.append({"t": " ".join(sp["text"].strip() for sp in g), "x0": x0 / W, "y0": y0 / H, "x1": x1 / W, "y1": y1 / H,
                              "s": round(max(sp["size"] for sp in g) / H * 1000, 2)})
    for info in page.get_image_info():  # slike, ki niso v besedilnih blokih
        x0, y0, x1, y1 = info["bbox"]
        if (x1 - x0) * (y1 - y0) > 0.004 * W * H:
            r = {"x0": x0 / W, "y0": y0 / H, "x1": x1 / W, "y1": y1 / H}
            if r not in images and (x1 - x0) * (y1 - y0) < 0.6 * W * H:  # brez slike ozadja čez celo stran
                images.append(r)
    return {"lines": lines, "images": images, "source": "pdf"}


def from_images(images: list[bytes]) -> list[tuple[bytes, str, int, int, dict]]:
    out = []
    for raw in images:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        jpg = _jpeg(img)
        layout = ocr_lines(_for_ocr(img))
        out.append((jpg, "\n".join(l["t"] for l in layout["lines"]), img.width, img.height, layout))
    return out


def _for_ocr(img: Image.Image) -> bytes:
    """Majhne slike strani (npr. iz pregledovalnika) povečamo, da je drobno besedilo za Tesseract dovolj veliko."""
    if img.height < 2800:
        f = 2800 / img.height
        img = img.resize((round(img.width * f), 2800), Image.LANCZOS)
    b = io.BytesIO()
    img.save(b, "PNG")
    return b.getvalue()


def ocr(jpg: bytes) -> str:
    return "\n".join(l["t"] for l in ocr_lines(jpg)["lines"])


def ocr_lines(jpg: bytes) -> dict:  # sprejme JPEG ali PNG
    """OCR s Tesseractom (slovenščina): vrstice z okvirji. Brez Tesseracta vrne prazno postavitev."""
    empty = {"lines": [], "images": [], "source": "ocr"}
    if not shutil.which("tesseract"):
        return empty
    r = subprocess.run(["tesseract", "-", "-", "-l", "slv+eng", "--psm", "11", "tsv"], input=jpg, capture_output=True, timeout=180)
    if r.returncode != 0:
        return empty
    W, H = Image.open(io.BytesIO(jpg)).size
    rows = [x.split("\t") for x in r.stdout.decode("utf-8", "ignore").splitlines()[1:]]
    groups: dict[tuple, list] = {}
    for c in rows:
        if len(c) < 12 or not c[11].strip() or float(c[10]) < 30:
            continue
        groups.setdefault((c[1], c[2], c[3], c[4]), []).append(c)
    lines = []
    for words in groups.values():
        x0 = min(int(w[6]) for w in words); y0 = min(int(w[7]) for w in words)
        x1 = max(int(w[6]) + int(w[8]) for w in words); y1 = max(int(w[7]) + int(w[9]) for w in words)
        lines.append({"t": " ".join(w[11] for w in words), "x0": x0 / W, "y0": y0 / H, "x1": x1 / W, "y1": y1 / H,
                      "s": round((y1 - y0) / H * 1000 * 0.8, 2)})
    return {"lines": lines, "images": [], "source": "ocr"}


def crop(jpg: bytes, box: dict, pad: float = 0.01) -> bytes | None:
    try:
        img = Image.open(io.BytesIO(jpg))
        W, H = img.size
        x0 = max(0, (box["x"] - pad) * W); y0 = max(0, (box["y"] - pad) * H)
        x1 = min(W, (box["x"] + box["w"] + pad) * W); y1 = min(H, (box["y"] + box["h"] + pad) * H)
        if x1 - x0 < 20 or y1 - y0 < 20:
            return None
        return _jpeg(img.crop((int(x0), int(y0), int(x1), int(y1))), max_side=600)
    except (KeyError, TypeError, ValueError):
        return None


def _jpeg(img: Image.Image, max_side: int = 2000) -> bytes:
    if max(img.size) > max_side:
        img = img.copy(); img.thumbnail((max_side, max_side))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85, optimize=True)
    return buf.getvalue()
