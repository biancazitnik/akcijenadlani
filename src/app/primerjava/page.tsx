import Link from "next/link";
import { OfferBrowser, parseView, type SP } from "@/components/OfferBrowser";
import { brandVsPrivate, getOffers, type BrandVsPrivate } from "@/lib/queries";
import { displayName, eur } from "@/lib/calc";
import type { Offer } from "@/lib/queries";
export const dynamic = "force-dynamic";
export const metadata = { title: "Primerjava cen" };

function Cell({ o }: { o: Offer }) {
  return (
    <td>
      <Link href={`/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`} className="font-semibold hover:underline">{displayName(o.brand, o.name)}</Link>
      <span className="block text-xs text-muted">{o.retailer_name} · {eur(o.promo_price)}</span>
      <span className="block num font-bold">{eur(o.calc.unitPrice)}/{o.calc.unitLabel}</span>
    </td>
  );
}

function BrandTable({ rows }: { rows: BrandVsPrivate[] }) {
  if (!rows.length) return <p className="text-muted text-sm">Ta teden ni izdelkov, pri katerih bi bili v akciji hkrati blagovna in lastna znamka.</p>;
  return (
    <div className="overflow-x-auto card">
      <table className="tbl">
        <thead><tr><th>Izdelek</th><th>Najcenejša blagovna znamka</th><th>Najcenejša lastna znamka</th><th>Razlika na enoto</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="font-semibold">{r.title}</td>
              <Cell o={r.brand} />
              <Cell o={r.own} />
              <td className="num font-bold">
                {r.diffPct > 0 ? <span className="text-accent">lastna {r.diffPct} % cenejša</span>
                  : r.diffPct < 0 ? <span className="text-brand">blagovna {-r.diffPct} % cenejša</span> : "enaka cena"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = { pogled: "primerjalnik", ...(await searchParams) };
  const p = parseView(sp);
  const offers = await getOffers({ validity: p.validity });
  return (
    <div className="wrap py-6 flex flex-col gap-10">
      <section>
        <h1 className="text-3xl font-extrabold mb-1">Primerjava cen</h1>
        <p className="text-muted mb-4">
          Izdelki, ki so v akciji v vsaj dveh trgovinah. »Enak izdelek« pomeni isto kodo EAN ali isto znamko, naziv in količino.
          »Podobni izdelki« so primerljivi izdelki različnih znamk, tudi lastnih blagovnih znamk trgovcev, zato jih primerjamo po ceni na kilogram ali liter.
        </p>
        <OfferBrowser base="/primerjava" sp={sp} />
      </section>
      <section>
        <h2 className="text-2xl font-extrabold mb-1">Blagovna ali lastna znamka</h2>
        <p className="text-muted mb-4">Za vsak primerljiv izdelek najcenejša blagovna znamka in najcenejša lastna znamka trgovca v akciji, po ceni na enoto.</p>
        <BrandTable rows={brandVsPrivate(offers)} />
      </section>
    </div>
  );
}
