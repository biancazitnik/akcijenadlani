import Link from "next/link";
import { getOffers, top20, lowestIn4Weeks } from "@/lib/queries";
import { OfferGrid } from "@/components/OfferCard";
import { parseView, SORTS, type SP } from "@/components/OfferBrowser";
export const dynamic = "force-dynamic";
export const metadata = { title: "TOP 20 akcij" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const p = parseView(await searchParams);
  const top = top20(await getOffers({ validity: "zdaj" }), p.sort);
  const lowest = await lowestIn4Weeks(top);
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-1">TOP 20 akcij</h1>
      <p className="text-muted mb-4">Ponudbe, ki veljajo danes. Cena na enoto upošteva akcije tipa 2 + 1 in večkosovna pakiranja.</p>
      <div className="flex gap-2 flex-wrap mb-4">
        {SORTS.map(([k, label]) => <Link key={k} href={`/top-20?razvrsti=${k}`} className={`chip ${p.sort === k ? "on" : ""}`}>{label}</Link>)}
      </div>
      <OfferGrid offers={top} lowest={lowest} />
    </div>
  );
}
