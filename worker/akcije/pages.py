"""Razdelitev letaka na strani (slike JPEG) in branje besedilne plasti PDF-ja kot OCR."""
import io
import shutil
import subprocess

import fitz  # PyMuPDF
from PIL import Image

from . import config


def split_pdf(pdf: bytes) -> list[tuple[bytes, str, int, int]]:
    """Vrne seznam (jpeg, besedilo, širina, višina) za vsako stran."""
    out = []
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for page in doc:
            pix = page.get_pixmap(dpi=config.PAGE_DPI)
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            text = page.get_text("text")
            jpg = _jpeg(img)
            if len(text.strip()) < 20:
                text = ocr(jpg) or text
            out.append((jpg, text, img.width, img.height))
    return out


def from_images(images: list[bytes]) -> list[tuple[bytes, str, int, int]]:
    out = []
    for raw in images:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        jpg = _jpeg(img)
        out.append((jpg, ocr(jpg), img.width, img.height))
    return out


def ocr(jpg: bytes) -> str:
    """OCR s Tesseractom (slovenščina), če je nameščen. Sicer prazno; multimodalni AI bere sliko neposredno."""
    if not shutil.which("tesseract"):
        return ""
    r = subprocess.run(["tesseract", "-", "-", "-l", "slv+eng", "--psm", "11"], input=jpg, capture_output=True, timeout=120)
    return r.stdout.decode("utf-8", "ignore")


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
