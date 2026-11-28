from datetime import date
from akcije.dates import parse_range

T = date(2026, 11, 28)

def test_numeric():
    assert parse_range("Redni katalog od 26. 11. do 2. 12. 2026", T) == (date(2026, 11, 26), date(2026, 12, 2))
    assert parse_range("Katalog živila 25.11.-1.12.2026", T) == (date(2026, 11, 25), date(2026, 12, 1))
    assert parse_range("20261118131155_47_akcija_25.11.-8.12.2026_A47_26.pdf", T) == (date(2026, 11, 25), date(2026, 12, 8))

def test_words():
    assert parse_range("Prazniki se začnejo doma od 26. novembra do 2. decembra", T) == (date(2026, 11, 26), date(2026, 12, 2))

def test_year_wrap():
    assert parse_range("od 29. 12. do 4. 1. 2027", T) == (date(2026, 12, 29), date(2027, 1, 4))

def test_week():
    assert parse_range("Letak KT48 2026", T) == (date(2026, 11, 23), date(2026, 11, 29))
