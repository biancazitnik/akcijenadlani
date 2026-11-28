# Akcije na dlani

Spletna aplikacija za pregled in primerjavo tedenskih akcij živil v Sloveniji. Vsi podatki o akcijah se pridobivajo izključno iz digitalnih letakov trgovcev (Lidl, Spar, Hofer, Eurospin, Mercator, Jager, Tuš) in so sledljivi do izvirne strani letaka.

## Kako deluje

1. **Delavec** (`worker/`, Python) vsak dan ob 6.00 po slovenskem času (GitHub Actions, `.github/workflows/zajem.yml`) za vsakega trgovca preveri uradno stran s katalogi, prenese nov ali spremenjen letak, shrani izvirnik, ga razreže na strani, prebere besedilo s položaji (iz PDF-ja, pri letakih brez besedila z odprtokodnim OCR Tesseract) in s pravili (`worker/akcije/rules.py`) prepozna ponudbe: ceno, redno ceno, popust, količino, akcije 2 + 1, kartico zvestobe, kategorijo in znamko. Brez plačljive umetne inteligence. Upošteva `robots.txt`, zamik med zahtevami in dovoljene ure obiska. Opis vsakega vira je v [docs/viri.md](docs/viri.md).
2. Vsaka ponudba dobi kategorijo (12 kategorij, med njimi Ribe in morski izdelki ter Veganski izdelki) in oznako, ali gre za lastno blagovno znamko trgovca. Seznam znanih lastnih znamk posameznega trgovca se ureja v administraciji pod *Viri* (nastavitev `private_labels`); znamka z imenom trgovca se prepozna samodejno.
3. Ponudbe z zaupanjem pod 0,85 gredo v **pregled** v administraciji, druge se objavijo. Izdelki se povezujejo po EAN, znamki, imenu in količini (enak izdelek) ter po podobnosti (podoben izdelek).
4. **Spletna aplikacija** (Next.js) prikazuje akcije, TOP 20, primerjavo cen (tudi blagovnih in lastnih znamk), kategorije, iskanje, nakupovalni seznam in gibanje cen. Vsaka ponudba ima povezavo na stran letaka, kjer je bila najdena.
5. **Administracija** (`/admin`): viri, ročni zajem, stanje letakov, rezultati OCR in AI, urejanje in potrjevanje ponudb, ponovna obdelava strani, kategorije, zgodovina sprememb, napake in izvoz v Excel.

## Lokalni zagon

Potrebujete Node 22, Python 3.12, PostgreSQL 16 (z razširitvama `pg_trgm` in `unaccent`) in po želji `tesseract-ocr` s slovenskim jezikom.

```bash
cp .env.example .env.local        # izpolnite vsaj DATABASE_URL in SESSION_SECRET
npm install
npm run db:migrate                # izvede db/migrations/*.sql
ADMIN_PASSWORD='vsaj-12-znakov' node scripts/create-admin.mjs vi@domena.si admin
npm run dev                       # http://localhost:3000, administracija na /admin

cd worker
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt && python -m playwright install chromium
python -m akcije check lidl       # preveri en vir
python -m akcije daily            # celoten dnevni zagon
python -m akcije ingest-pdf tus letak.pdf --od 2026-11-25 --do 2026-12-08 --url https://www.tus.si/...
```

Preizkusi: `npm test` (izračuni) in `cd worker && pytest` (datumi, povezovanje izdelkov; integracijski preizkus z `TEST_DATABASE=1`).

## Brezplačna postavitev

Celotna rešitev deluje na brezplačnih paketih in odprtokodnih orodjih:

| Del | Storitev | Omejitve brezplačnega paketa |
|---|---|---|
| Spletna stran | Vercel Hobby | samo za nekomercialno rabo; dovolj prometa za osebno ali manjšo javno stran |
| Baza | Supabase Free (PostgreSQL) | 500 MB baze; projekt se zaustavi po 7 dneh brez dostopa (dnevni zajem ga ohranja aktivnega) |
| Shramba letakov | Supabase Storage | 1 GB; zato se original PDF in slike strani 45 dni po izteku letaka izbrišejo (`KEEP_PAGES_DAYS`), izrezi izdelkov, cene in povezava na izvirni letak ostanejo |
| Dnevni zajem | GitHub Actions | za javne repozitorije brez omejitve minut; zasebni repozitorij ima 2000 minut na mesec |
| Branje letakov | PyMuPDF, Tesseract, pravila | brez stroškov; negotove ponudbe gredo v pregled v administraciji |

Neobvezno je mogoče pozneje vklopiti branje z multimodalnim modelom (`EXTRACTOR=claude` in `pip install -r requirements-claude.txt`), ki je plačljivo.

## Postavitev v produkcijo

**Supabase** (baza in shramba)
1. Ustvarite projekt in v SQL urejevalniku ali z `DATABASE_URL=... npm run db:migrate` izvedite migracije.
2. V Storage ustvarite javno vedro `letaki`.
3. Varnostne kopije: vklopite dnevne kopije oziroma Point-in-Time Recovery v nastavitvah projekta.

**Vercel** (spletna aplikacija): uvozite repozitorij in nastavite spremenljivke
`DATABASE_URL` (povezava prek poolerja), `SESSION_SECRET`, `NEXT_PUBLIC_STORAGE_URL` (javni URL vedra), po želji `GITHUB_DISPATCH_TOKEN` (fine-grained token z dovoljenjem *Actions: write* za ta repozitorij) in `GITHUB_REPO`.

**GitHub Actions** (delavec): v *Settings → Secrets and variables → Actions* dodajte skrivnosti
`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Zajem lahko zaženete tudi ročno pod *Actions → Zajem letakov → Run workflow*.

## Zasebnost in varnost

Aplikacija ne zbira osebnih podatkov obiskovalcev; nakupovalni seznam ostane v brskalniku, iskalni nizi se shranjujejo anonimno in se po 90 dneh izbrišejo. Administratorji se prijavijo z geslom (scrypt), po petih napačnih poskusih se prijava za 15 minut zaklene, vse spremembe se beležijo v zgodovino.
