# Akcije na dlani

Spletna aplikacija za pregled in primerjavo tedenskih akcij živil v Sloveniji. Vsi podatki o akcijah se pridobivajo izključno iz digitalnih letakov trgovcev (Lidl, Spar, Hofer, Eurospin, Mercator, Jager, Tuš) in so sledljivi do izvirne strani letaka.

## Kako deluje

1. **Delavec** (`worker/`, Python) vsak dan ob 6.00 po slovenskem času (GitHub Actions, `.github/workflows/zajem.yml`) za vsakega trgovca preveri uradno stran s katalogi, prenese nov ali spremenjen letak, shrani izvirnik, ga razreže na strani, prebere besedilo s položaji (iz PDF-ja, pri letakih brez besedila z odprtokodnim OCR Tesseract) in s pravili (`worker/akcije/rules.py`) prepozna ponudbe: ceno, redno ceno, popust, količino, akcije 2 + 1, kartico zvestobe, kategorijo in znamko. Brez plačljive umetne inteligence. Upošteva `robots.txt`, zamik med zahtevami in dovoljene ure obiska. Opis vsakega vira je v [docs/viri.md](docs/viri.md).
2. Vsaka ponudba dobi kategorijo (12 kategorij, med njimi Ribe in morski izdelki ter Veganski izdelki) in oznako, ali gre za lastno blagovno znamko trgovca. Seznam znanih lastnih znamk posameznega trgovca se ureja v administraciji pod *Viri* (nastavitev `private_labels`); znamka z imenom trgovca se prepozna samodejno.
3. Ponudbe z zaupanjem pod 0,85 gredo v **pregled** v administraciji, druge se objavijo. Izdelki se povezujejo po EAN, znamki, imenu in količini (enak izdelek) ter po podobnosti (podoben izdelek).
4. **Javna stran** (`splet/`) je statična spletna stran na Cloudflare Workers, enako kot studiobv. Po vsakem zajemu GitHub Actions izvozi objavljene ponudbe in slike (`python -m akcije izvoz`) v mapo `javno/` in jo objavi z `wrangler deploy`. Stran prikazuje akcije, TOP 20, primerjavo cen (tudi blagovnih in lastnih znamk), kategorije, iskanje, nakupovalni seznam in gibanje cen. Vsaka ponudba ima povezavo na stran letaka, kjer je bila najdena.
5. **Administracija** (`/admin/`, `splet/admin/`) je majhen dodatek v istem Workerju (`streznik/index.ts`), ki do baze dostopa prek Cloudflare Hyperdrive: viri, ročni zajem, stanje letakov, prebrano besedilo, urejanje in potrjevanje ponudb, ponovna obdelava strani, kategorije, zgodovina sprememb, napake in izvoz v CSV za Excel. Opravila in spremembe iz administracije GitHub Actions pobere v naslednji uri in stran znova objavi.

## Lokalni zagon

Potrebujete Node 22, Python 3.12, PostgreSQL 16 (z razširitvama `pg_trgm` in `unaccent`) in po želji `tesseract-ocr` s slovenskim jezikom.

```bash
npm install
npm run db:migrate                # izvede db/migrations/*.sql (DATABASE_URL, privzeto lokalna baza akcije)
ADMIN_PASSWORD='vsaj-12-znakov' node --experimental-strip-types scripts/create-admin.mjs vi@domena.si admin

cd worker
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt && python -m playwright install chromium
python -m akcije check lidl       # preveri en vir
python -m akcije daily            # celoten dnevni zagon
python -m akcije ingest-pdf tus letak.pdf --od 2026-11-25 --do 2026-12-08 --url https://www.tus.si/...
cd ..

PYTHON=worker/.venv/bin/python npm run gradnja   # zgradi javno/ iz baze
npm run dev                       # http://localhost:8787, administracija na /admin/ (lokalna baza iz wrangler.jsonc)
```

Preizkusi: `npm test` (prijava, izračuni) in `cd worker && pytest` (pravila, datumi, povezovanje izdelkov, izvoz; integracijski preizkus z `TEST_DATABASE=1`).

## Brezplačna postavitev

Celotna rešitev deluje na brezplačnih paketih in odprtokodnih orodjih:

| Del | Storitev | Omejitve brezplačnega paketa |
|---|---|---|
| Javna stran | Cloudflare Workers (statične datoteke) | obisk statičnih strani je brezplačen in neomejen; dovoljena tudi komercialna raba |
| Administracija | Cloudflare Worker + Hyperdrive | 100.000 zahtev na dan, 10 ms procesorja na zahtevo; za administracijo več kot dovolj |
| Baza | Supabase Free (PostgreSQL) | 500 MB; slike strani se shranijo pomanjšane (okoli 200 kB), original PDF se ne hrani, slike strani se 14 dni po izteku letaka izbrišejo (`KEEP_PAGES_DAYS`); projekt se zaustavi po 7 dneh brez dostopa, kar dnevni zajem prepreči |
| Zajem in objava | GitHub Actions | za javne repozitorije brez omejitve minut |
| Branje letakov | PyMuPDF, Tesseract, pravila | brez stroškov; negotove ponudbe gredo v pregled v administraciji |

Neobvezno je mogoče pozneje vklopiti branje z multimodalnim modelom (`EXTRACTOR=claude` in `pip install -r requirements-claude.txt`), ki je plačljivo.

## Postavitev

V repozitoriju na GitHubu pod *Settings → Secrets and variables → Actions* dodajte:

| Secret | Vrednost |
|---|---|
| `DATABASE_URL` | Supabase: *Connect → Session pooler* (`postgresql://postgres.xxxx:GESLO@aws-...pooler.supabase.com:5432/postgres`) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare: *My Profile → API Tokens → Create Token*, predloga *Edit Cloudflare Workers* in dodatno *Account → Hyperdrive → Edit* |
| `ADMIN_PASSWORD` | geslo za administracijo, vsaj 12 znakov |
| `HYPERDRIVE_DATABASE_URL` (neobvezno) | Supabase *Direct connection*, če želite, da Hyperdrive ne gre prek poolerja |

Če ima Cloudflare ključ dostop do več računov, dodajte še spremenljivko (*Variables*) `CLOUDFLARE_ACCOUNT_ID`.

Nato v *Actions → Zajem in objava → Run workflow*:
1. `naloga = admin` in svoj e-naslov: ustvari tabele v bazi in račun za administracijo.
2. `naloga = daily`: prvi zajem letakov in objava strani na `https://akcije-na-dlani.<vaš-račun>.workers.dev`.

Pozneje vse teče samo: vsak dan ob 6.00 zajem in objava, vsako uro kratko preverjanje, ali v administraciji čaka opravilo ali objava. Varnostne kopije baze ureja Supabase (dnevne kopije v nastavitvah projekta).

## Zasebnost in varnost

Javna stran ne zbira osebnih podatkov obiskovalcev in nima piškotkov; nakupovalni seznam ostane v brskalniku. Administratorji se prijavijo z geslom (PBKDF2-SHA256), seja je podpisan piškotek (HttpOnly, Secure, SameSite=Strict), po petih napačnih poskusih se prijava za 15 minut zaklene, vse spremembe se beležijo v zgodovino.
