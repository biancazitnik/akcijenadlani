# Preverjanje virov letakov (28. 11. 2026)

Preverjeno ročno v brskalniku. Uporabljamo samo javno objavljene letake in uradne gumbe za prenos PDF; ne obidemo prijav, žetonov ali zaščite pred roboti.

| Trgovec | Format | Kako zaznamo nov letak | Original | Veljavnost | robots.txt |
|---|---|---|---|---|---|
| Lidl | digitalni pregledovalnik (Schwarz Leaflets) + PDF | seznam na `lidl.si/c/spletni-katalog/s10019133`, povezave `/l/sl/katalog/<id>/ar/0` | JSON `endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=<id>` vrne `pdfUrl` (prenos dovoljen: `enableDownload: true`), slike strani, `offerStartDate`/`offerEndDate` | iz JSON | dovoljeno (blokirane le poti `/1*`…`/9*`, iskanje) |
| Spar | seznam katalogov + PDF | `spar.si/letak`, kartice z besedilom »Veljavnost: od … do …« | uradna povezava »PRENESI DATOTEKO PDF« `letak.spar.si/<slug>/getPdf.ashx` | iz besedila kartice | dovoljeno; **Crawl-delay 10 s, obisk 04:00–08:45 UTC**; Cloudflare zaščita |
| Hofer | pregledovalnik Publitas + PDF | `hofer.si/aktualni-letaki-in-brosure`, povezave `letaki.hofer.si/<slug>` | gumb »Prenesi PDF« v pregledovalniku; slike strani `…/pages/<uuid>-at1200.jpg` | iz naslova (»KT48«) in prve strani | dovoljeno na hofer.si (izrecno dovoljuje tudi ClaudeBot); letaki.hofer.si nima robots.txt |
| Eurospin | dinamični pregledovalnik (SMT) + PDF | `eurospin.si/nazionale/` → `smt-digitalflyer/store?code=<trgovina>` | PDF na `digitalflyer.eurospin.it/files/<uuid>/<ime>.pdf` (gumb za prenos v pregledovalniku) | iz naslova letaka (»od 26. novembra do 2. decembra«) | dovoljeno; API pregledovalnika zahteva avtorizacijo, zato ga **ne uporabljamo** |
| Mercator | pregledovalnik iPaper (brez PDF) | `mercator.si/katalogi/`, povezave »Redni katalog od … do …« | slike strani iz pregledovalnika `katalogi.mercator.si/mercator/mercator-si/redni-katalog/<slug>/` (zajem z brskalnikom) | iz naslova kataloga | mercator.si dovoljeno; katalogi.mercator.si dovoljuje strani (blokira le .js/.xml/.ashx); **onlinekatalogi.mercator.si prepoveduje vse, zato ga ne uporabljamo** |
| Jager | lasten FlippingBook + PDF | `trgovinejager.com/katalogi/`, »Katalog živila 25.11.-1.12.2026« | povezava za prenos `/<slug>/<stran>/?download`; slike strani `/f/pics/<slug>/<n>_7_o.jpg` | iz naslova kataloga | dovoljeno |
| Tuš | neposredni PDF | `tus.si/aktualno/katalogi-in-revije/`, »AKCIJSKI KATALOG« z gumbom »Odpri PDF« | `tus.si/app/uploads/catalogues/<datum>_47_akcija_25.11.-8.12.2026_A47_26.pdf` | iz imena datoteke | dovoljeno |

## Opombe
- Mercator, Jager in Tuš dodani na željo 28. 11. 2026. Pri Mercatorju zajemamo samo »Redni katalog«, pri Jagru samo »Katalog živila«, pri Tušu »Akcijski katalog«; tematske/neprehrambne preskočimo.
- Spar ima hkrati več katalogov (tedenski, INTERSPAR, DESPAR Koper, tematski). Tedenski katalog velja dva tedna in se prekriva s prejšnjim.
- Lidl in Hofer imata tudi neprehrambne/tematske kataloge (igrače, božič): modul jih označi in preskoči ali obdela samo prehrambne strani.
- Eurospin: izbira prodajnega mesta prek parametra `code`; trenutno vse trgovine kažejo nacionalni letak »eurospin-slovenija«.
- Pogoji uporabe spletnih strani trgovcev in avtorske pravice za slike iz letakov: še potrebna pravna preverba pred javno objavo.
- Oblačno okolje razvoja do teh domen nima dostopa; zajem teče v produkciji (GitHub Actions / strežnik).
