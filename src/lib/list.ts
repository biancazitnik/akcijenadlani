// Seznam za nakup: shranjen samo v brskalniku (brez osebnih podatkov na strežniku).
import type { Offer } from "./queries";
import { displayName, formatQty } from "./calc";

export interface ListItem {
  id: number; name: string; retailer: string; price: number; qty: string; validTo: string | null; image: string | null;
  href?: string; saving?: number | null; note?: string | null; count?: number; done?: boolean;
}
const KEY = "akcije-seznam-v1";
const EVENT = "akcije-seznam";

export function toListItem(o: Offer): ListItem {
  const note = [o.multi_buy_pay && o.multi_buy_get ? `${o.multi_buy_pay} + ${o.multi_buy_get - o.multi_buy_pay}` : "",
    o.loyalty_card ? "s kartico zvestobe" : "", o.weekend_only ? "vikend akcija" : ""].filter(Boolean).join(", ");
  return {
    id: o.id, name: displayName(o.brand, o.name), retailer: o.retailer_name, price: o.promo_price,
    qty: formatQty(o.quantity, o.unit, o.pack_count), validTo: o.valid_to ? String(o.valid_to).slice(0, 10) : null, image: o.image_path,
    href: `/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`,
    saving: o.calc.discountSource === "regular" ? o.calc.savings : null, note: note || null,
  };
}

export function readList(): ListItem[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as ListItem[]; } catch { return []; }
}
export function writeList(items: ListItem[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* zasebni način */ }
  try { window.dispatchEvent(new Event(EVENT)); } catch { /* */ }
}
export function toggleItem(item: ListItem): boolean {
  const list = readList();
  const exists = list.some((x) => x.id === item.id);
  writeList(exists ? list.filter((x) => x.id !== item.id) : [...list, { ...item, count: 1, done: false }]);
  return !exists;
}
/** Klic ob vsaki spremembi seznama (tudi v drugem zavihku). Vrne funkcijo za odjavo. */
export function onListChange(fn: () => void) {
  const st = (e: StorageEvent) => { if (e.key === KEY) fn(); };
  window.addEventListener(EVENT, fn); window.addEventListener("storage", st);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener("storage", st); };
}
export const isExpired = (i: ListItem) => !!i.validTo && i.validTo < new Date().toISOString().slice(0, 10);
