import { sql } from "./db";
import { calcOffer, displayName, type OfferCalc } from "./calc";
import type { Category, OfferRow, Retailer } from "./types";

export type Offer = OfferRow & { calc: OfferCalc };
export type Validity = "zdaj" | "tudi-prihodnji" | "prihodnji";
export type BrandKind = "vse" | "znamke" | "lastne";
export type SortKey = "popust" | "prihranek" | "cena-enota";

const withCalc = (rows: OfferRow[]): Offer[] => rows.map((r) => ({ ...r, calc: calcOffer(r) }));

export async function getRetailers(): Promise<Retailer[]> {
  return sql<Retailer[]>`select * from retailers order by name`;
}

export async function getCategories(): Promise<(Category & { count: number })[]> {
  return sql`
    select c.*, count(o.id)::int as count from categories c
    left join offers o on o.category_id = c.id and o.status = 'published'
      and coalesce(o.valid_to, current_date) >= current_date
    group by c.id order by c.sort`;
}

export interface OfferFilter {
  retailer?: string;
  category?: string;
  q?: string;
  validity?: Validity;
}

export async function getOffers(f: OfferFilter = {}): Promise<Offer[]> {
  const validity = f.validity ?? "tudi-prihodnji";
  const rows = await sql<OfferRow[]>`
    select * from v_offers
    where status = 'published' and flyer_status <> 'archived'
      and coalesce(valid_to, current_date) >= current_date
      ${validity === "zdaj" ? sql`and coalesce(valid_from, current_date) <= current_date` : sql``}
      ${validity === "prihodnji" ? sql`and valid_from > current_date` : sql``}
      ${f.retailer ? sql`and retailer_slug = ${f.retailer}` : sql``}
      ${f.category ? sql`and category_slug = ${f.category}` : sql``}
      ${f.q ? sql`and (name ilike ${"%" + f.q + "%"} or brand ilike ${"%" + f.q + "%"} or similarity(name, ${f.q}) > 0.3)` : sql``}
    order by promo_price
    limit 2000`;
  return withCalc(rows);
}

/** Splošen naziv skupine primerljivih izdelkov, kot ga je zapisal model (npr. »mleko 3,5 %«), z veliko začetnico. */
export const groupTitle = (o: Offer) => {
  const t = o.raw?.generic_name ?? o.group_name ?? o.name;
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const byBrand = (offers: Offer[], kind: BrandKind) =>
  kind === "vse" ? offers : offers.filter((o) => (kind === "lastne") === !!o.private_label);

export interface BrandVsPrivate { key: string; title: string; unitLabel: string; brand: Offer; own: Offer; diffPct: number }
/** Skupine primerljivih izdelkov, kjer sta v akciji vsaj ena blagovna in vsaj ena lastna znamka: najcenejša vsake po ceni na enoto. */
export function brandVsPrivate(offers: Offer[]): BrandVsPrivate[] {
  const groups = new Map<number, Offer[]>();
  for (const o of offers) if (o.group_id && o.calc.unitPrice != null) groups.set(o.group_id, [...(groups.get(o.group_id) ?? []), o]);
  const min = (l: Offer[]) => l.reduce((m, o) => (o.calc.unitPrice! < m.calc.unitPrice! ? o : m));
  const rows: BrandVsPrivate[] = [];
  for (const [g, list] of groups) {
    const own = list.filter((o) => o.private_label), brand = list.filter((o) => !o.private_label && o.brand);
    if (!own.length || !brand.length) continue;
    const b = min(brand), p = min(own);
    rows.push({ key: `g${g}`, title: groupTitle(p), unitLabel: p.calc.unitLabel ?? "", brand: b, own: p,
      diffPct: Math.round((1 - p.calc.unitPrice! / b.calc.unitPrice!) * 100) });
  }
  return rows.sort((a, b) => b.diffPct - a.diffPct);
}

export function sortOffers(offers: Offer[], sort: SortKey): Offer[] {
  const s = [...offers];
  if (sort === "popust") s.sort((a, b) => (b.calc.discountPct ?? -1) - (a.calc.discountPct ?? -1));
  else if (sort === "prihranek") s.sort((a, b) => (b.calc.savings ?? -1) - (a.calc.savings ?? -1));
  else s.sort((a, b) => (a.calc.unitPrice ?? 1e9) - (b.calc.unitPrice ?? 1e9));
  return s;
}

export function top20(offers: Offer[], sort: SortKey) {
  const eligible = offers.filter((o) =>
    sort === "popust" ? o.calc.discountPct != null : sort === "prihranek" ? o.calc.savings != null : o.calc.unitPrice != null && o.calc.unitLabel !== "kos");
  return sortOffers(eligible, sort).slice(0, 20);
}

/** Najnižja cena na enoto pri vsakem trgovcu v naboru ponudb. */
export function cheapestPerRetailer(offers: Offer[]) {
  const best = new Map<string, Offer>();
  for (const o of offers) {
    if (o.calc.unitPrice == null || o.calc.unitLabel === "kos") continue;
    const cur = best.get(o.retailer_slug);
    if (!cur || o.calc.unitPrice < (cur.calc.unitPrice ?? Infinity)) best.set(o.retailer_slug, o);
  }
  return [...best.values()].sort((a, b) => a.calc.unitPrice! - b.calc.unitPrice!);
}

export interface CompareRow {
  key: string;
  match: "exact" | "similar";
  title: string;
  image: string | null;
  productId: number | null;
  unitLabel: string | null;
  byRetailer: Record<string, Offer | undefined>;
  best: Offer;
}

/** Združi ponudbe istega izdelka (exact) pri vsaj dveh trgovcih; preostale združi v skupine primerljivih izdelkov (similar). */
export function compareRows(offers: Offer[], minRetailers = 2): CompareRow[] {
  const unitVal = (o: Offer) => o.calc.unitPrice ?? o.calc.effectivePrice;
  const bucket = (list: Offer[], key: (o: Offer) => string | null) => {
    const m = new Map<string, Offer[]>();
    for (const o of list) { const k = key(o); if (k) m.set(k, [...(m.get(k) ?? []), o]); }
    return m;
  };
  const retailersIn = (list: Offer[]) => new Set(list.map((o) => o.retailer_slug)).size;
  const rows: CompareRow[] = [];
  const used = new Set<number>();
  const push = (key: string, match: "exact" | "similar", list: Offer[]) => {
    const byRetailer: Record<string, Offer> = {};
    for (const o of list) { const cur = byRetailer[o.retailer_slug]; if (!cur || unitVal(o) < unitVal(cur)) byRetailer[o.retailer_slug] = o; }
    const best = Object.values(byRetailer).sort((a, b) => unitVal(a) - unitVal(b))[0];
    rows.push({ key, match, title: match === "exact" ? displayName(best.brand, best.name) : groupTitle(best), image: best.image_path,
      productId: best.product_id, unitLabel: best.calc.unitLabel, byRetailer, best });
    list.forEach((o) => used.add(o.id));
  };
  for (const [k, list] of bucket(offers, (o) => (o.product_id ? `p${o.product_id}` : null)))
    if (retailersIn(list) >= minRetailers) push(k, "exact", list);
  for (const [k, list] of bucket(offers.filter((o) => !used.has(o.id)), (o) => (o.group_id ? `g${o.group_id}` : null)))
    if (retailersIn(list) >= minRetailers) push(k, "similar", list);
  return rows.sort((a, b) => Object.keys(b.byRetailer).length - Object.keys(a.byRetailer).length || a.title.localeCompare(b.title, "sl"));
}

export async function getProduct(id: number) {
  const [product] = await sql`select p.*, c.name as category_name, c.slug as category_slug from products p left join categories c on c.id = p.category_id where p.id = ${id}`;
  if (!product) return null;
  const history = withCalc(await sql<OfferRow[]>`
    select * from v_offers where status = 'published'
      and (product_id = ${id} ${product.group_id ? sql`or group_id = ${product.group_id}` : sql``})
    order by valid_from desc nulls last limit 500`);
  return { product, history };
}

/** Najnižja cena na enoto po tednih in trgovcih (za graf gibanja cene). */
export function weeklyMin(offers: Offer[]) {
  const weeks = new Map<string, Map<string, number>>();
  for (const o of offers) {
    if (!o.valid_from || o.calc.unitPrice == null) continue;
    const d = new Date(o.valid_from);
    const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const wk = monday.toISOString().slice(0, 10);
    const m = weeks.get(wk) ?? new Map();
    m.set(o.retailer_name, Math.min(m.get(o.retailer_name) ?? Infinity, o.calc.unitPrice));
    weeks.set(wk, m);
  }
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, m]) => ({ week, prices: Object.fromEntries(m) }));
}

/** Ali je ponudba najcenejša za ta izdelek v zadnjih 4 tednih (po ceni na enoto). */
export async function lowestIn4Weeks(offers: Offer[]): Promise<Set<number>> {
  const ids = [...new Set(offers.map((o) => o.product_id).filter(Boolean))] as number[];
  if (!ids.length) return new Set();
  const hist = withCalc(await sql<OfferRow[]>`
    select * from v_offers where product_id = any(${ids}) and status = 'published'
      and valid_from >= current_date - interval '28 days'`);
  const min = new Map<number, number>();
  const count = new Map<number, number>();
  for (const h of hist) {
    if (h.calc.unitPrice == null || !h.product_id) continue;
    min.set(h.product_id, Math.min(min.get(h.product_id) ?? Infinity, h.calc.unitPrice));
    count.set(h.product_id, (count.get(h.product_id) ?? 0) + 1);
  }
  return new Set(offers.filter((o) => o.product_id && (count.get(o.product_id) ?? 0) > 1 && o.calc.unitPrice != null && o.calc.unitPrice <= (min.get(o.product_id) ?? 0)).map((o) => o.id));
}

/** Gibanje cen: kolikokrat je trgovina najcenejša pri izdelkih, ki so isti teden v akciji v vsaj dveh trgovinah. */
export async function storeIndex(weeksBack = 8) {
  const rows = withCalc(await sql<OfferRow[]>`
    select * from v_offers where status = 'published' and product_id is not null
      and valid_from >= current_date - (${weeksBack * 7} * interval '1 day')`);
  const byWeekProduct = new Map<string, Offer[]>();
  for (const o of rows) {
    if (o.calc.unitPrice == null || !o.valid_from) continue;
    const d = new Date(o.valid_from); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = `${d.toISOString().slice(0, 10)}|${o.product_id}`;
    byWeekProduct.set(k, [...(byWeekProduct.get(k) ?? []), o]);
  }
  const stats = new Map<string, { wins: number; total: number; ratioSum: number }>();
  for (const list of byWeekProduct.values()) {
    const per = new Map<string, number>();
    for (const o of list) per.set(o.retailer_name, Math.min(per.get(o.retailer_name) ?? Infinity, o.calc.unitPrice!));
    if (per.size < 2) continue;
    const min = Math.min(...per.values());
    for (const [r, p] of per) {
      const s = stats.get(r) ?? { wins: 0, total: 0, ratioSum: 0 };
      s.total++; s.ratioSum += p / min; if (p === min) s.wins++;
      stats.set(r, s);
    }
  }
  return [...stats.entries()].map(([retailer, s]) => ({ retailer, ...s, index: s.ratioSum / s.total }))
    .sort((a, b) => a.index - b.index);
}

export async function popularSearches(limit = 7): Promise<string[]> {
  const rows = await sql<{ q: string }[]>`
    select lower(q) as q from search_log where at > now() - interval '30 days'
    group by lower(q) order by count(*) desc limit ${limit}`;
  return rows.length ? rows.map((r) => r.q) : ["mleko", "kava", "piščanec", "maslo", "jajca", "olje", "moka"];
}
export async function logSearch(q: string) {
  const clean = q.trim().slice(0, 60);
  if (clean.length >= 2) await sql`insert into search_log (q) values (${clean})`;
}
