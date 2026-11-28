export const metadata = { title: "Kako primerjamo" };
export default function Page() {
  return (
    <div className="wrap py-6 max-w-3xl prose-sm flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">Kako primerjamo</h1>
      <p><b>Vir podatkov.</b> Vse cene preberemo izključno iz digitalnih letakov trgovcev (Lidl, Spar, Hofer, Eurospin, Mercator, Jager, Tuš). Cen ne jemljemo iz spletnih trgovin ali drugih primerjalnikov. Vsaka ponudba ima povezavo na stran letaka, s katere je prebrana.</p>
      <p><b>Prepoznavanje.</b> Besedilo letaka preberemo neposredno iz PDF-ja trgovca, pri letakih brez besedila pa z odprtokodnim OCR (Tesseract). Program iz besedila in položaja na strani prepozna ceno, redno ceno, popust, količino, akcije 2 + 1 in pogoje ter vsaki ponudbi pripiše oceno zaupanja. Ponudbe z nizko oceno pred objavo pregleda administrator.</p>
      <p><b>Popust.</b> Odstotek popusta izračunamo samo, kadar je v letaku navedena redna ali prejšnja cena. Če je v letaku naveden le odstotek, prikažemo navedenega. Pri akcijah 2 + 1 je popust razmerje med plačanimi in prejetimi kosi.</p>
      <p><b>Cena na kilogram ali liter</b> upošteva večkosovna pakiranja (npr. 4 × 150 g) in akcije tipa 2 + 1.</p>
      <p><b>Enaki in podobni izdelki.</b> Enak izdelek prepoznamo po kodi EAN ali po isti znamki, nazivu in količini. Izdelke različnih znamk prikažemo ločeno kot podobne in jih primerjamo samo po ceni na enoto.</p>
      <p><b>Blagovne in lastne znamke.</b> Lastna blagovna znamka je znamka, ki jo trgovec prodaja samo pri sebi (npr. z imenom trgovca). Primerjamo obe: v primerjavi cen lahko izberete samo blagovne ali samo lastne znamke, posebna preglednica pa za vsak izdelek pokaže najcenejšo blagovno in najcenejšo lastno znamko ter razliko v ceni na enoto.</p>
    </div>
  );
}
