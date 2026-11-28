import { OfferBrowser, type SP } from "@/components/OfferBrowser";
import { SearchHero } from "@/components/SearchHero";
import { logSearch, popularSearches } from "@/lib/queries";
export const dynamic = "force-dynamic";
export const metadata = { title: "Iskanje izdelkov" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";
  if (q) await logSearch(q);
  return (
    <div className="wrap py-6 flex flex-col gap-5">
      <SearchHero popular={await popularSearches()} defaultValue={q} />
      {q ? <>
        <h1 className="text-2xl font-extrabold">Rezultati za »{q}«</h1>
        <OfferBrowser base="/iskanje" sp={{ razvrsti: "cena-enota", ...sp }} filter={{ q }} showCheapest />
      </> : <p className="text-muted">Vpišite izdelek, znamko ali kategorijo.</p>}
    </div>
  );
}
