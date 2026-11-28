// Moj seznam: shranjen samo v brskalniku (brez osebnih podatkov na strežniku).
export interface ListItem { id: number; name: string; retailer: string; price: number; qty: string; validTo: string | null; image: string | null; }
const KEY = "akcije-seznam-v1";

export function readList(): ListItem[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "[]") as (ListItem & { done?: boolean })[];
    const today = new Date().toISOString().slice(0, 10);
    return all.filter((x) => !x.validTo || x.validTo >= today);
  } catch { return []; }
}
export function writeList(items: (ListItem & { done?: boolean })[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* zasebni način */ }
}
export function toggleItem(item: ListItem): boolean {
  const list = readList();
  const exists = list.some((x) => x.id === item.id);
  writeList(exists ? list.filter((x) => x.id !== item.id) : [...list, item]);
  return !exists;
}
