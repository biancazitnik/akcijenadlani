"""Razpoznavanje obdobja veljavnosti iz slovenskih zapisov v naslovih letakov."""
import re
from datetime import date, timedelta

MONTHS = {"januar": 1, "februar": 2, "marec": 3, "marc": 3, "april": 4, "maj": 5, "junij": 6, "julij": 7,
          "avgust": 8, "september": 9, "septemb": 9, "oktober": 10, "oktob": 10, "november": 11, "novemb": 11, "december": 12, "decemb": 12}


def _month(word: str) -> int | None:
    w = word.lower()
    for k, v in MONTHS.items():
        if w.startswith(k[:4]):
            return v
    return None


def parse_range(text: str, today: date | None = None) -> tuple[date | None, date | None]:
    today = today or date.today()
    t = text.replace(" ", " ")
    # 26. 11. do 2. 12. 2026 | 25.11.-1.12.2026 | 26.11 - 2.12.
    m = re.search(r"(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{4})?\.?\s*(?:-|–|do|in)\s*(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{4})?", t)
    if m:
        d1, m1, y1, d2, m2, y2 = m.groups()
        y2 = int(y2) if y2 else int(y1) if y1 else today.year
        y1 = int(y1) if y1 else (y2 - 1 if int(m1) > int(m2) else y2)
        return date(y1, int(m1), int(d1)), date(y2, int(m2), int(d2))
    # od 26. novembra do 2. decembra 2026
    m = re.search(r"(\d{1,2})\.\s*([a-zčšž]+)\s*(\d{4})?\s*(?:-|–|do)\s*(\d{1,2})\.\s*([a-zčšž]+)\s*(\d{4})?", t, re.I)
    if m and _month(m.group(2)) and _month(m.group(5)):
        y2 = int(m.group(6) or m.group(3) or today.year)
        mo1, mo2 = _month(m.group(2)), _month(m.group(5))
        y1 = int(m.group(3)) if m.group(3) else (y2 - 1 if mo1 > mo2 else y2)
        return date(y1, mo1, int(m.group(1))), date(y2, mo2, int(m.group(4)))
    # KT48 2026 / kw48_2026 -> ponedeljek do nedelja tega tedna
    m = re.search(r"(?:kt|kw)\s?(\d{1,2})[\s_-]*(\d{4})", t, re.I)
    if m:
        start = date.fromisocalendar(int(m.group(2)), int(m.group(1)), 1)
        return start, start + timedelta(days=6)
    return None, None
