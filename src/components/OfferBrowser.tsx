import Link from "next/link";
import { byBrand, compareRows, getOffers, getRetailers, lowestIn4Weeks, sortOffers, cheapestPerRetailer, type BrandKind, type OfferFilter, type SortKey, type Validity } from "@/lib/queries";
import { eur } from "@/lib/calc";
import { OfferGrid } from "./OfferCard";
import { CompareTable } from "./CompareTable";

export type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export const SORTS: [SortKey, string][] = [["popust", "Najvišji popust"], ["prihranek", "Največji prihranek €"], ["cena-enota", "Najnižja cena/kg ali l"]];
export const BRANDS: [BrandKind, string][] = [["vse", "Vse znamke"], ["znamke", "Blagovne znamke"], ["lastne", "Lastne blagovne znamke"]];
const VALID: [Validity, string][] = [["zdaj", "Veljajo zdaj"], ["tudi-prihodnji", "Tudi prihodnji"], ["prihodnji", "Samo prihodnji"]];

export function parseView(sp: SP) {
  const view = one(sp.pogled) === "primerjalnik" ? "primerjalnik" : "trznica";
  const sortRaw = one(sp.razvrsti) as SortKey | undefined;
  const sort: SortKey = SORTS.some(([k]) => k === sortRaw) ? sortRaw! : "popust";
  const validity = (VALID.some(([k]) => k === one(sp.veljavnost)) ? one(sp.veljavnost) : "tudi-prihodnji") as Validity;
  const brand = (BRANDS.some(([k]) => k === one(sp.znamka)) ? one(sp.znamka) : "vse") as BrandKind;
  return { view, sort, validity, brand, retailer: one(sp.trgovina), q: one(sp.q) };
}

function href(base: string, sp: SP, patch: Record<string, string | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) { const x = one(v); if (x) u.set(k, x); }
  for (const [k, v] of Object.entries(patch)) { if (v) u.set(k, v); else u.delete(k); }
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}

export function ViewSwitch({ base, sp, view }: { base: string; sp: SP; view: string }) {
  return (
    <div className="inline-flex border border-line rounded-lg overflow-hidden text-sm font-semibold" role="group" aria-label="Pogled">
      <Link href={href(base, sp, { pogled: undefined })} aria-current={view === "trznica"} className={`px-3 py-2 ${view === "trznica" ? "bg-brand-soft text-brand" : ""}`}>Tržnica</Link>
      <Link href={href(base, sp, { pogled: "primerjalnik" })} aria-current={view === "primerjalnik"} className={`px-3 py-2 ${view === "primerjalnik" ? "bg-brand-soft text-brand" : ""}`}>Primerjalnik</Link>
    </div>
  );
}

export async function OfferBrowser({ base, sp, filter = {}, showRetailerFilter = true, showCheapest = false }:
  { base: string; sp: SP; filter?: OfferFilter; showRetailerFilter?: boolean; showCheapest?: boolean }) {
  const p = parseView(sp);
  const [all, retailers] = await Promise.all([getOffers({ ...filter, validity: p.validity, q: filter.q ?? p.q }), getRetailers()]);
  const counts = new Map<string, number>();
  for (const o of all) counts.set(o.retailer_slug, (counts.get(o.retailer_slug) ?? 0) + 1);
  const offers = byBrand(p.retailer && showRetailerFilter ? all.filter((o) => o.retailer_slug === p.retailer) : all, p.brand);
  const sorted = sortOffers(offers, p.sort);
  const lowest = await lowestIn4Weeks(sorted.slice(0, 200));
  const cheapest = showCheapest ? cheapestPerRetailer(all) : [];

  return (
    <div className="flex flex-col gap-4">
      {cheapest.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <div className="text-sm text-muted self-center pr-2 whitespace-nowrap">Najceneje po trgovinah</div>
          {cheapest.map((o) => (
            <Link key={o.retailer_slug} href={`/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`} className="card px-3 py-2 min-w-[150px]">
              <div className="text-xs font-bold uppercase">{o.retailer_name}</div>
              <div className="text-lg font-extrabold text-brand num">{eur(o.calc.unitPrice)}/{o.calc.unitLabel}</div>
              <div className="text-xs text-muted truncate">{o.name}</div>
            </Link>
          ))}
        </div>
      )}
      {showRetailerFilter && (
        <div className="flex gap-2 flex-wrap">
          <Link href={href(base, sp, { trgovina: undefined })} className={`chip ${!p.retailer ? "on" : ""}`}>Vse trgovine <span className="opacity-70">{all.length}</span></Link>
          {retailers.map((r) => (
            <Link key={r.slug} href={href(base, sp, { trgovina: r.slug })} className={`chip ${p.retailer === r.slug ? "on" : ""}`}>
              {r.name} <span className="opacity-70">{counts.get(r.slug) ?? 0}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="flex gap-3 flex-wrap items-center justify-between">
        <div className="flex gap-2 flex-wrap">
          {SORTS.map(([k, label]) => <Link key={k} href={href(base, sp, { razvrsti: k })} className={`chip ${p.sort === k ? "on" : ""}`}>{label}</Link>)}
        </div>
        <div className="flex gap-1 text-sm" role="group" aria-label="Znamka">
          {BRANDS.map(([k, label]) => <Link key={k} href={href(base, sp, { znamka: k === "vse" ? undefined : k })} className={`px-2 py-1 rounded ${p.brand === k ? "bg-mist font-semibold" : "text-muted"}`}>{label}</Link>)}
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex gap-1 text-sm">
            {VALID.map(([k, label]) => <Link key={k} href={href(base, sp, { veljavnost: k })} className={`px-2 py-1 rounded ${p.validity === k ? "bg-mist font-semibold" : "text-muted"}`}>{label}</Link>)}
          </div>
          <ViewSwitch base={base} sp={sp} view={p.view} />
        </div>
      </div>
      {p.view === "primerjalnik"
        ? <CompareTable rows={compareRows(offers)} retailers={retailers} />
        : <OfferGrid offers={sorted} lowest={lowest} />}
    </div>
  );
}
