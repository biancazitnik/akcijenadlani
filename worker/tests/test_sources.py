from bs4 import BeautifulSoup

from akcije.sources.hofer import _pdf_url


def test_hofer_pdf_iz_nastavitve_publitas():
    html = '<script>{"downloadPdfUrl":"https://view.publitas.com/96384/3544198/pdfs/ef64.pdf?response-content-disposition=attachment"}</script>'
    assert _pdf_url(html, BeautifulSoup(html, "html.parser")) == "https://view.publitas.com/96384/3544198/pdfs/ef64.pdf?response-content-disposition=attachment"


def test_hofer_pdf_iz_povezave():
    html = '<a href="https://letaki.hofer.si/96384/3544198/pdfs/ef64.pdf?x=1">PDF</a>'
    assert _pdf_url(html, BeautifulSoup(html, "html.parser")) == "https://letaki.hofer.si/96384/3544198/pdfs/ef64.pdf?x=1"


def test_hofer_brez_pdf():
    assert _pdf_url("<html></html>", BeautifulSoup("<html></html>", "html.parser")) is None
