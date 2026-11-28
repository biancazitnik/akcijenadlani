/** Enako kot worker/akcije/izvoz.py calc(): cena na enoto, popust in prihranek. */
export type CalcIn = {
  promo_price: number; regular_price?: number | null; regular_price_reliable?: boolean | null; published_discount_pct?: number | null;
  multi_buy_pay?: number | null; multi_buy_get?: number | null; quantity?: number | null; unit?: string | null; pack_count?: number | null;
};
const r2 = (x: number) => Math.round(x * 100) / 100;
const BASE: Record<string, [number, string]> = { g: [0.001, "kg"], kg: [1, "kg"], ml: [0.001, "l"], l: [1, "l"], kos: [1, "kos"] };

export function calc(o: CalcIn) {
  const pay = o.multi_buy_pay ?? 0, get = o.multi_buy_get ?? 0, multi = pay > 0 && get > pay;
  const eff = multi ? (o.promo_price * pay) / get : o.promo_price;
  const b = o.quantity && o.unit ? BASE[o.unit] : undefined;
  const amount = b ? o.quantity! * Math.max(1, o.pack_count ?? 1) * b[0] : 0;
  let pct: number | null = null, sav: number | null = null;
  if (o.regular_price_reliable && o.regular_price && o.regular_price > eff) { pct = Math.round((1 - eff / o.regular_price) * 100); sav = r2(o.regular_price - eff); }
  else if (multi) { pct = Math.round((1 - pay / get) * 100); sav = r2(o.promo_price * (get - pay)); }
  else if (o.published_discount_pct) pct = Math.round(o.published_discount_pct);
  return { effectivePrice: r2(eff), unitPrice: amount ? r2(eff / amount) : null, unitLabel: b?.[1] ?? null, discountPct: pct, savings: sav };
}
