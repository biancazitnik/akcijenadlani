// Izračuni za ponudbe. Vse funkcije so čiste in testirane (calc.test.ts).

export type Unit = "g" | "kg" | "ml" | "l" | "kos";

export interface OfferCalcInput {
  promo_price: number;
  regular_price: number | null;
  regular_price_reliable: boolean;
  published_discount_pct: number | null;
  quantity: number | null;
  unit: string | null;
  pack_count: number;
  multi_buy_pay: number | null;
  multi_buy_get: number | null;
}

export interface OfferCalc {
  /** Cena za en kos/pakiranje ob upoštevanju akcije N + M. */
  effectivePrice: number;
  /** Cena na kg, l ali kos. */
  unitPrice: number | null;
  unitLabel: "kg" | "l" | "kos" | null;
  /** Odstotek popusta ali null, če ga ne moremo zanesljivo določiti. */
  discountPct: number | null;
  discountSource: "regular" | "multibuy" | "published" | null;
  /** Prihranek v evrih za eno pakiranje (pri N + M: za celoten nakup). */
  savings: number | null;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function baseQuantity(quantity: number | null, unit: string | null, packCount = 1):
  { qty: number; label: "kg" | "l" | "kos" } | null {
  if (!quantity || quantity <= 0 || !unit) return null;
  const n = quantity * Math.max(1, packCount);
  switch (unit.toLowerCase()) {
    case "g": return { qty: n / 1000, label: "kg" };
    case "dag": return { qty: n / 100, label: "kg" };
    case "kg": return { qty: n, label: "kg" };
    case "ml": return { qty: n / 1000, label: "l" };
    case "cl": return { qty: n / 100, label: "l" };
    case "dl": return { qty: n / 10, label: "l" };
    case "l": return { qty: n, label: "l" };
    case "kos": case "kom": return { qty: n, label: "kos" };
    default: return null;
  }
}

export function calcOffer(o: OfferCalcInput): OfferCalc {
  const pay = o.multi_buy_pay ?? 0;
  const get = o.multi_buy_get ?? 0;
  const isMulti = pay > 0 && get > pay;
  const effectivePrice = isMulti ? (o.promo_price * pay) / get : o.promo_price;

  const base = baseQuantity(o.quantity, o.unit, o.pack_count);
  const unitPrice = base ? round2(effectivePrice / base.qty) : null;

  let discountPct: number | null = null;
  let discountSource: OfferCalc["discountSource"] = null;
  let savings: number | null = null;

  if (o.regular_price_reliable && o.regular_price && o.regular_price > effectivePrice) {
    discountPct = Math.round((1 - effectivePrice / o.regular_price) * 100);
    discountSource = "regular";
    savings = round2(o.regular_price - effectivePrice);
  } else if (isMulti) {
    // Pri N + M je objavljena cena redna cena enega kosa.
    discountPct = Math.round((1 - pay / get) * 100);
    discountSource = "multibuy";
    savings = round2(o.promo_price * (get - pay));
  } else if (o.published_discount_pct && o.published_discount_pct > 0) {
    discountPct = Math.round(o.published_discount_pct);
    discountSource = "published";
  }

  return { effectivePrice: round2(effectivePrice), unitPrice, unitLabel: base?.label ?? null, discountPct, discountSource, savings };
}

export const eur = (x: number | null | undefined) =>
  x == null ? "" : new Intl.NumberFormat("sl-SI", { style: "currency", currency: "EUR" }).format(x);

export function formatQty(quantity: number | null, unit: string | null, packCount = 1) {
  if (!quantity || !unit) return "";
  const q = new Intl.NumberFormat("sl-SI", { maximumFractionDigits: 3 }).format(quantity);
  return packCount > 1 ? `${packCount} × ${q} ${unit}` : `${q} ${unit}`;
}

export function formatDate(d: string | Date | null) {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getDate()}. ${x.getMonth() + 1}.`;
}

/** Normaliziran ključ za prepoznavanje enakih izdelkov. */
export function normKey(brand: string | null, name: string, quantity: number | null, unit: string | null) {
  const clean = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const base = baseQuantity(quantity, unit);
  return [clean(brand ?? ""), clean(name), base ? `${base.qty}${base.label}` : ""].join("|");
}

/** Slovenska množina: plural(n, ["ponudba","ponudbi","ponudbe","ponudb"]). */
export function plural(n: number, forms: [string, string, string, string]) {
  const m = Math.abs(n) % 100;
  const f = m === 1 ? forms[0] : m === 2 ? forms[1] : m === 3 || m === 4 ? forms[2] : forms[3];
  return `${n} ${f}`;
}
export const PONUDB: [string, string, string, string] = ["ponudba", "ponudbi", "ponudbe", "ponudb"];
export const TRGOVIN: [string, string, string, string] = ["trgovina", "trgovini", "trgovine", "trgovin"];

/** Prikazno ime: znamka pred nazivom, razen če naziv znamko že vsebuje. */
export function displayName(brand: string | null | undefined, name: string) {
  if (!brand || name.toLowerCase().includes(brand.toLowerCase())) return name;
  return `${brand} ${name}`;
}
