import { plural, PONUDB } from "@/lib/calc";
import Link from "next/link";
import { getCategories, getOffers, getRetailers, popularSearches, top20, compareRows, lowestIn4Weeks } from "@/lib/queries";
import { SearchHero } from "@/components/SearchHero";
import { CategoryTiles } from "@/components/CategoryTiles";
import { OfferGrid } from "@/components/OfferCard";
import { CompareTable } from "@/components/CompareTable";
import { parseView, SORTS, ViewSwitch, type SP } from "@/components/OfferBrowser";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const p = parseView(sp);
  const [offers, cats, popular, retailers] = await Promise.all([getOffers({ validity: "tudi-prihodnji" }), getCategories(), popularSearches(), getRetailers()]);
  const top = top20(offers, p.sort);
  const lowest = await lowestIn4Weeks(top);
  const today = new Intl.DateTimeFormat("sl-SI", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  return (
    <>
      <section className="bg-brand text-white">
        <div className="wrap py-10">
          <p className="text-sm opacity-80 first-letter:uppercase">{today} · {plural(retailers.length, ["trgovec", "trgovca", "trgovci", "trgovcev"])} · {plural(offers.length, PONUDB)}</p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-none mt-2 mb-6">Kje je ta teden najceneje?</h1>
          <SearchHero popular={popular} />
        </div>
      </section>
      <div className="wrap py-6 flex flex-col gap-8">
        <CategoryTiles cats={cats} />
        <section>
          <div className="flex flex-wrap gap-3 items-end justify-between mb-3">
            <div>
              <h2 className="text-2xl font-extrabold">TOP 20 akcij</h2>
              <p className="text-sm text-muted">Popust računamo samo, kadar je v letaku navedena redna ali prejšnja cena.</p>
            </div>
            <ViewSwitch base="/" sp={sp} view={p.view} />
          </div>
          <div className="flex gap-2 flex-wrap mb-4">
            {SORTS.map(([k, label]) => (
              <Link key={k} href={`/?razvrsti=${k}${p.view === "primerjalnik" ? "&pogled=primerjalnik" : ""}`} className={`chip ${p.sort === k ? "on" : ""}`}>{label}</Link>
            ))}
          </div>
          {p.view === "primerjalnik"
            ? <CompareTable rows={compareRows(offers).slice(0, 20)} retailers={retailers} />
            : <OfferGrid offers={top} lowest={lowest} />}
          <div className="mt-4"><Link href="/akcije" className="btn btn-ghost">Vse aktualne akcije</Link></div>
        </section>
      </div>
    </>
  );
}
