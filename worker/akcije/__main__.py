"""Ukazna vrstica delavca.

  python -m akcije daily                       # dnevni zagon: vsi viri + čakajoča opravila
  python -m akcije jobs                        # samo čakajoča opravila (ročni zajem, ponovna obdelava)
  python -m akcije check lidl                  # preveri en vir
  python -m akcije ingest-pdf tus letak.pdf --od 2026-11-25 --do 2026-12-08 --url https://...  # ročni uvoz uradnega PDF
"""
import argparse
from datetime import date
from pathlib import Path

from . import pipeline
from .db import connect
from .http import PoliteSession
from .sources.base import FlyerCandidate, Source


def main():
    ap = argparse.ArgumentParser(prog="akcije")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("daily")
    sub.add_parser("jobs")
    c = sub.add_parser("check"); c.add_argument("retailer")
    i = sub.add_parser("ingest-pdf")
    i.add_argument("retailer"); i.add_argument("pdf", type=Path)
    i.add_argument("--od", required=True); i.add_argument("--do", required=True)
    i.add_argument("--url", required=True, help="URL, kjer je letak objavljen (za sledljivost)")
    i.add_argument("--naslov", default="Letak")
    a = ap.parse_args()

    http = PoliteSession()
    if a.cmd == "daily":
        pipeline.daily()
        return
    with connect() as conn:
        if a.cmd == "jobs":
            pipeline.run_jobs(conn, http)
        elif a.cmd == "check":
            r = conn.execute("select * from retailers where slug=%s", (a.retailer,)).fetchone()
            print("novih letakov:", pipeline.check_retailer(conn, r, http, trigger="admin"))
        elif a.cmd == "ingest-pdf":
            r = conn.execute("select * from retailers where slug=%s", (a.retailer,)).fetchone()
            cand = FlyerCandidate(external_id=f"rocno-{a.pdf.name}", title=a.naslov, source_url=a.url, format="pdf",
                                  valid_from=date.fromisoformat(a.od), valid_to=date.fromisoformat(a.do))
            src = Source(http, r["settings"], r["source_url"])
            print("obdelan:", pipeline.ingest(conn, r, src, cand, pdf_bytes=a.pdf.read_bytes()))


if __name__ == "__main__":
    main()
